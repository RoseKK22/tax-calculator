import type {
  Policy,
  MonthlyInput,
  MonthlyResult,
  CumulativeContext,
  AnnualBonusResult,
  TrapInfo,
  StrategyAdvice,
  SocialSecurityRates,
} from './types'
import policyData from '../../policy/guangzhou-2026.json'

const policy = policyData as Policy

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function roundYuan(n: number): number {
  return Math.round(n * 100) / 100
}

export function getSocialSecurityRates(): SocialSecurityRates {
  const ss = policy.socialSecurity
  return {
    pension: ss.pension.personal,
    medical: ss.medical.personal,
    unemployment: ss.unemployment.personal,
    injury: ss.injury.personal,
    maternity: ss.maternity.personal,
  }
}

export function getPolicy(): Policy {
  return policy
}

function calcIIT(taxableIncome: number, brackets: typeof policy.iit.brackets): number {
  if (taxableIncome <= 0) return 0
  for (const b of brackets) {
    if (b.max === null || taxableIncome <= b.max) {
      return Math.max(0, taxableIncome * b.rate - b.quickDeduction)
    }
  }
  return taxableIncome * 0.45 - 181920
}

/** 年终奖单独计税：bonus/12 查月度税率表，再用 bonus * rate - QD */
function calcBonusIIT(bonus: number): number {
  if (bonus <= 0) return 0
  const monthlyAvg = bonus / 12
  const brackets = policy.iit.bonusBrackets
  for (const b of brackets) {
    if (b.max === null || monthlyAvg <= b.max) {
      return Math.max(0, bonus * b.rate - b.quickDeduction)
    }
  }
  return bonus * 0.45 - 15160
}

/**
 * 月度工资个税计算（单月，不含累计预扣）
 * 适用于简单场景：输入月薪返回各项扣除与到手
 */
export function calculateMonthly(input: MonthlyInput): MonthlyResult {
  const ss = policy.socialSecurity
  const fund = policy.housingFund

  const ssBase = clamp(input.ssBase, ss.baseMin, ss.baseMax)
  const fundBase = clamp(input.fundBase, fund.baseMin, fund.baseMax)
  const fundRate = clamp(input.fundRate, fund.rateMin, fund.rateMax)

  const pension = roundYuan(ssBase * ss.pension.personal)
  const medical = roundYuan(ssBase * ss.medical.personal)
  const unemployment = roundYuan(ssBase * ss.unemployment.personal)
  const injury = roundYuan(ssBase * ss.injury.personal)
  const maternity = roundYuan(ssBase * ss.maternity.personal)
  const housingFundPersonal = roundYuan(fundBase * fundRate)

  const totalSocialSecurity = roundYuan(pension + medical + unemployment + injury + maternity)
  const totalHousingFund = roundYuan(housingFundPersonal)

  // 应纳税所得额: 税前 - 五险一金 - 起征点(5000) - 专项扣除，最低为0
  const taxableIncome = roundYuan(Math.max(0,
    input.gross - totalSocialSecurity - housingFundPersonal - policy.iit.threshold - input.specialDeduction
  ))

  // 个税: 只有在应纳税所得额 >0 时才征收
  const iit = roundYuan(taxableIncome > 0 ? calcIIT(taxableIncome, policy.iit.brackets) : 0)

  // 税后到手: 不低于0（低收入时社保基数下限可能导致扣除>收入，实际中企业会补差）
  const netPay = roundYuan(Math.max(0, input.gross - totalSocialSecurity - housingFundPersonal - iit))

  const housingFundCompany = roundYuan(fundBase * fundRate)
  const companyTotalCost = roundYuan(
    input.gross
    + ssBase * (ss.pension.company + ss.medical.company + ss.unemployment.company + ss.injury.company + ss.maternity.company)
    + housingFundCompany
  )

  return {
    gross: input.gross,
    pension,
    medical,
    unemployment,
    injury,
    maternity,
    housingFundPersonal,
    housingFundCompany,
    totalSocialSecurity,
    totalHousingFund,
    taxableIncome,
    iit,
    netPay,
    companyTotalCost,
  }
}

/**
 * 累进预扣法：计算第 N 个月应缴个税
 * 税法要求使用年度累计预扣法，每月根据累计应纳税所得额和累计已缴税款来计算当月个税。
 */
export function calculateCumulativeMonth(
  input: MonthlyInput,
  month: number,
  prev: CumulativeContext
): MonthlyResult & { cumulative: CumulativeContext } {
  const result = calculateMonthly(input)

  // Overwrite IIT using cumulative method
  const ytdGross = prev.ytdGross + input.gross
  const ytdSocialSecurity = prev.ytdSocialSecurity + result.totalSocialSecurity
  const ytdHousingFund = prev.ytdHousingFund + result.totalHousingFund
  const ytdSpecialDeduction = prev.ytdSpecialDeduction + input.specialDeduction

  const ytdTaxableIncome =
    ytdGross - ytdSocialSecurity - ytdHousingFund - policy.iit.annualThreshold / 12 * month - ytdSpecialDeduction

  const ytdIIT = roundYuan(calcIIT(ytdTaxableIncome, policy.iit.brackets))
  const monthIIT = roundYuan(Math.max(0, ytdIIT - prev.ytdTaxPaid))

  const cumulative: CumulativeContext = {
    ytdGross,
    ytdSocialSecurity,
    ytdHousingFund,
    ytdSpecialDeduction,
    ytdTaxableIncome,
    ytdTaxPaid: ytdIIT,
  }

  return {
    ...result,
    iit: monthIIT,
    netPay: roundYuan(input.gross - result.totalSocialSecurity - result.totalHousingFund - monthIIT),
    cumulative,
  }
}

export function emptyCumulativeContext(): CumulativeContext {
  return {
    ytdGross: 0,
    ytdSocialSecurity: 0,
    ytdHousingFund: 0,
    ytdSpecialDeduction: 0,
    ytdTaxableIncome: 0,
    ytdTaxPaid: 0,
  }
}

/**
 * 年终奖两种计税方式对比
 * - separate: 年终奖÷12，查月度税率表，单独计算
 * - merged: 年终奖并入当年综合所得，统一计税
 */
export function calculateAnnualBonus(
  bonus: number,
  annualSalary: number,
  annualSocialSecurity: number,
  annualHousingFund: number,
  annualSpecialDeduction: number
): AnnualBonusResult {
  // Method 1: Separate calculation
  const separateTax = roundYuan(calcBonusIIT(bonus))
  const separateNet = roundYuan(bonus - separateTax)

  // Method 2: Merged with annual salary
  const salaryTaxable = annualSalary - annualSocialSecurity - annualHousingFund - policy.iit.annualThreshold - annualSpecialDeduction
  const salaryTax = calcIIT(salaryTaxable, policy.iit.brackets)

  const mergedTaxable = salaryTaxable + bonus
  const mergedTotalTax = calcIIT(mergedTaxable, policy.iit.brackets)
  const mergedTax = roundYuan(mergedTotalTax - salaryTax)
  const mergedNet = roundYuan(bonus - mergedTax)

  const recommended = separateTax <= mergedTax ? 'separate' : 'merged'

  const trap = findBonusTrap(bonus)

  return {
    bonus,
    mergedTax,
    mergedNet,
    separateTax,
    separateNet,
    recommended,
    trapWarning: trap,
  }
}

/**
 * 检测年终奖是否落入"陷阱区间"
 * 陷阱区间 = 税率跳档后，多发奖金导致个税增加超过奖金增加额的区间
 */
export function findBonusTrap(bonus: number): TrapInfo | null {
  const brackets = policy.iit.bonusBrackets

  for (let i = 0; i < brackets.length; i++) {
    const b = brackets[i]
    if (b.max !== null) {
      const threshold = b.max * 12
      const nextBracket = brackets[i + 1]
      if (!nextBracket) continue

      // Net at the threshold
      const netAtThreshold = threshold - (threshold * b.rate - b.quickDeduction)

      // Find where net equals netAtThreshold in the next bracket
      // net = bonus - (bonus * nextRate - nextQD)
      // net = bonus * (1 - nextRate) + nextQD
      // Set equal: bonus * (1 - nextRate) + nextQD = netAtThreshold
      // bonus = (netAtThreshold - nextQD) / (1 - nextRate)
      const upperBound =
        (netAtThreshold - nextBracket.quickDeduction) / (1 - nextBracket.rate)

      if (bonus > threshold && bonus <= upperBound) {
        const netCurrent = bonus - (bonus * nextBracket.rate - nextBracket.quickDeduction)
        const lossAmount = roundYuan(netAtThreshold - netCurrent)
        return {
          inTrap: true,
          trapLowerBound: threshold,
          trapUpperBound: roundYuan(upperBound),
          lossAmount: lossAmount > 0 ? lossAmount : 0,
          message: `年终奖落入"多发少得"陷阱！多发至${roundYuan(bonus - threshold)}元，到手反而减少约${lossAmount > 0 ? lossAmount : roundYuan(netCurrent - netAtThreshold)}元。建议将超出${threshold}元部分调整到月薪发放。`,
        }
      }
    }
  }

  return null
}

/**
 * 寻找所有年终奖陷阱区间
 */
export function findAllBonusTraps(): TrapInfo[] {
  const traps: TrapInfo[] = []
  const brackets = policy.iit.bonusBrackets

  for (let i = 0; i < brackets.length - 1; i++) {
    const lowerBracket = brackets[i]
    if (lowerBracket.max === null) continue

    const threshold = lowerBracket.max * 12
    const nextBracket = brackets[i + 1]

    const netAtThreshold = threshold - (threshold * lowerBracket.rate - lowerBracket.quickDeduction)
    const upperBound = (netAtThreshold - nextBracket.quickDeduction) / (1 - nextBracket.rate)

    traps.push({
      inTrap: true,
      trapLowerBound: threshold,
      trapUpperBound: roundYuan(upperBound),
      lossAmount: 0, // varies by exact bonus
      message: `陷阱区间: ${threshold.toLocaleString()} ~ ${roundYuan(upperBound).toLocaleString()} 元`,
    })
  }

  return traps
}

/**
 * 公积金策略建议
 * 对比不同公积金比例下的到手薪资与个人总财富
 */
export function getFundStrategy(
  gross: number,
  ssBase: number,
  fundBase: number,
  currentRate: number,
  specialDeduction: number
): StrategyAdvice[] {
  const advices: StrategyAdvice[] = []
  const optimalRate = policy.housingFund.rateMax

  // Calculate at current rate
  const current = calculateMonthly({
    gross,
    ssBase,
    fundBase,
    fundRate: currentRate,
    specialDeduction,
  })

  // Calculate at suggested (max) rate
  const suggested = calculateMonthly({
    gross,
    ssBase,
    fundBase,
    fundRate: optimalRate,
    specialDeduction,
  })

  // Total personal wealth = take-home + personal housing fund + company housing fund
  const currentWealth = current.netPay + current.housingFundPersonal + current.housingFundCompany
  const suggestedWealth = suggested.netPay + suggested.housingFundPersonal + suggested.housingFundCompany

  for (const rate of [0.05, 0.07, 0.08, 0.10, 0.12]) {
    if (rate === currentRate) continue
    const alt = calculateMonthly({
      gross,
      ssBase,
      fundBase,
      fundRate: rate,
      specialDeduction,
    })
    const altWealth = alt.netPay + alt.housingFundPersonal + alt.housingFundCompany

    advices.push({
      currentTakeHome: current.netPay,
      suggestedRate: rate,
      takeHomeDiff: roundYuan(alt.netPay - current.netPay),
      totalWealthGain: roundYuan(altWealth - currentWealth),
      message:
        rate > currentRate
          ? `提高公积金比例至${(rate * 100).toFixed(0)}%，到手减少${roundYuan(current.netPay - alt.netPay)}元/月，但个人总财富（含公积金账户）增加${roundYuan(altWealth - currentWealth)}元/月`
          : `降低公积金比例至${(rate * 100).toFixed(0)}%，到手增加${roundYuan(alt.netPay - current.netPay)}元/月，但总财富减少${roundYuan(currentWealth - altWealth)}元/月`,
    })
  }

  return advices
}

/**
 * 计算扣除五险一金和个人所得税后的实际到手金额。
 * 这是最常用的快捷计算函数。
 */
export function quickTakeHome(
  gross: number,
  fundRate?: number,
  specialDeduction?: number
): MonthlyResult {
  return calculateMonthly({
    gross,
    ssBase: gross,
    fundBase: gross,
    fundRate: fundRate ?? policy.housingFund.rateDefault,
    specialDeduction: specialDeduction ?? 0,
  })
}
