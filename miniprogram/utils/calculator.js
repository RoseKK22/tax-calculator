// 广州 2026 个税社保计算引擎

var POLICY = {
  socialSecurity: {
    pension: { personal: 0.08, company: 0.16 },
    medical: { personal: 0.02, company: 0.055 },
    unemployment: { personal: 0.002, company: 0.008 },
    injury: { personal: 0, company: 0.003 },
    maternity: { personal: 0, company: 0.0085 },
    baseMin: 5284,
    baseMax: 26421
  },
  housingFund: {
    rateMin: 0.05, rateMax: 0.12, rateDefault: 0.05,
    baseMin: 2300, baseMax: 39579
  },
  iit: {
    threshold: 5000, annualThreshold: 60000,
    brackets: [
      { max: 36000, rate: 0.03, quickDeduction: 0 },
      { max: 144000, rate: 0.10, quickDeduction: 2520 },
      { max: 300000, rate: 0.20, quickDeduction: 16920 },
      { max: 420000, rate: 0.25, quickDeduction: 31920 },
      { max: 660000, rate: 0.30, quickDeduction: 52920 },
      { max: 960000, rate: 0.35, quickDeduction: 85920 },
      { max: null, rate: 0.45, quickDeduction: 181920 }
    ],
    bonusBrackets: [
      { max: 3000, rate: 0.03, quickDeduction: 0 },
      { max: 12000, rate: 0.10, quickDeduction: 210 },
      { max: 25000, rate: 0.20, quickDeduction: 1410 },
      { max: 35000, rate: 0.25, quickDeduction: 2660 },
      { max: 55000, rate: 0.30, quickDeduction: 4410 },
      { max: 80000, rate: 0.35, quickDeduction: 7160 },
      { max: null, rate: 0.45, quickDeduction: 15160 }
    ]
  }
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

function round(n) {
  return Math.round(n * 100) / 100
}

function calcIIT(taxable, brackets) {
  if (taxable <= 0) return 0
  for (var i = 0; i < brackets.length; i++) {
    var b = brackets[i]
    if (b.max === null || taxable <= b.max) {
      return Math.max(0, taxable * b.rate - b.quickDeduction)
    }
  }
  return taxable * 0.45 - 181920
}

function calcBonusIIT(bonus) {
  if (bonus <= 0) return 0
  var monthlyAvg = bonus / 12
  var brackets = POLICY.iit.bonusBrackets
  for (var i = 0; i < brackets.length; i++) {
    var b = brackets[i]
    if (b.max === null || monthlyAvg <= b.max) {
      return Math.max(0, bonus * b.rate - b.quickDeduction)
    }
  }
  return bonus * 0.45 - 15160
}

/** 月薪到手计算 */
function calculateMonthly(gross, fundRate, specialDeduction) {
  specialDeduction = specialDeduction || 0
  fundRate = fundRate || POLICY.housingFund.rateDefault

  var ss = POLICY.socialSecurity
  var fund = POLICY.housingFund

  var ssBase = clamp(gross, ss.baseMin, ss.baseMax)
  var fundBase = clamp(gross, fund.baseMin, fund.baseMax)
  var rate = clamp(fundRate, fund.rateMin, fund.rateMax)

  var pension = round(ssBase * ss.pension.personal)
  var medical = round(ssBase * ss.medical.personal)
  var unemployment = round(ssBase * ss.unemployment.personal)
  var injury = round(ssBase * ss.injury.personal)
  var maternity = round(ssBase * ss.maternity.personal)
  var housingFundPersonal = round(fundBase * rate)

  var totalSS = round(pension + medical + unemployment + injury + maternity)
  var totalFund = round(housingFundPersonal)

  var taxableIncome = round(Math.max(0, gross - totalSS - totalFund - POLICY.iit.threshold - specialDeduction))
  var iit = round(taxableIncome > 0 ? calcIIT(taxableIncome, POLICY.iit.brackets) : 0)
  var netPay = round(Math.max(0, gross - totalSS - totalFund - iit))

  var housingFundCompany = round(fundBase * rate)
  var companySS = ssBase * (ss.pension.company + ss.medical.company + ss.unemployment.company + ss.injury.company + ss.maternity.company)
  var companyTotalCost = round(gross + companySS + housingFundCompany)

  return {
    gross: gross,
    pension: pension, medical: medical, unemployment: unemployment, injury: injury, maternity: maternity,
    housingFundPersonal: housingFundPersonal, housingFundCompany: housingFundCompany,
    totalSocialSecurity: totalSS, totalHousingFund: totalFund,
    taxableIncome: taxableIncome, iit: iit, netPay: netPay,
    companyTotalCost: companyTotalCost
  }
}

/** 年终奖两种计税方式对比 */
function calculateAnnualBonus(bonus, annualSalary, annualSS, annualFund, annualDeduction) {
  annualDeduction = annualDeduction || 0
  var separateTax = round(calcBonusIIT(bonus))
  var separateNet = round(bonus - separateTax)

  var salaryTaxable = annualSalary - annualSS - annualFund - POLICY.iit.annualThreshold - annualDeduction
  var salaryTax = calcIIT(salaryTaxable, POLICY.iit.brackets)
  var mergedTaxable = salaryTaxable + bonus
  var mergedTotalTax = calcIIT(mergedTaxable, POLICY.iit.brackets)
  var mergedTax = round(mergedTotalTax - salaryTax)
  var mergedNet = round(bonus - mergedTax)

  var recommended = separateTax <= mergedTax ? 'separate' : 'merged'
  var trap = findBonusTrap(bonus)

  return {
    bonus: bonus,
    mergedTax: mergedTax, mergedNet: mergedNet,
    separateTax: separateTax, separateNet: separateNet,
    recommended: recommended,
    trapWarning: trap
  }
}

/** 检测单个金额是否落入陷阱区间 */
function findBonusTrap(bonus) {
  var brackets = POLICY.iit.bonusBrackets
  for (var i = 0; i < brackets.length; i++) {
    var b = brackets[i]
    if (b.max !== null) {
      var threshold = b.max * 12
      var nextBracket = brackets[i + 1]
      if (!nextBracket) continue

      var netAtThreshold = threshold - (threshold * b.rate - b.quickDeduction)
      var upperBound = (netAtThreshold - nextBracket.quickDeduction) / (1 - nextBracket.rate)

      if (bonus > threshold && bonus <= upperBound) {
        var netCurrent = bonus - (bonus * nextBracket.rate - nextBracket.quickDeduction)
        var lossAmount = round(Math.max(0, netAtThreshold - netCurrent))
        return {
          inTrap: true,
          trapLowerBound: threshold,
          trapUpperBound: round(upperBound),
          lossAmount: lossAmount,
          message: '年终奖落入"多发少得"陷阱！建议将超出' + threshold.toLocaleString() + '元的部分调整到月薪发放。'
        }
      }
    }
  }
  return null
}

/** 所有陷阱区间 */
function findAllBonusTraps() {
  var traps = []
  var brackets = POLICY.iit.bonusBrackets
  for (var i = 0; i < brackets.length - 1; i++) {
    var lower = brackets[i]
    if (lower.max === null) continue
    var threshold = lower.max * 12
    var next = brackets[i + 1]
    var netAtThreshold = threshold - (threshold * lower.rate - lower.quickDeduction)
    var upperBound = round((netAtThreshold - next.quickDeduction) / (1 - next.rate))
    traps.push({
      inTrap: true,
      trapLowerBound: threshold,
      trapUpperBound: upperBound,
      lossAmount: 0,
      message: '陷阱区间: ' + threshold.toLocaleString() + ' ~ ' + upperBound.toLocaleString() + ' 元'
    })
  }
  return traps
}

/** 公积金策略对比 */
function getFundStrategy(gross) {
  var advices = []
  var current = calculateMonthly(gross, 0.05, 0)
  var currentWealth = current.netPay + current.housingFundPersonal + current.housingFundCompany

  var rates = [0.05, 0.07, 0.08, 0.10, 0.12]
  for (var i = 0; i < rates.length; i++) {
    if (rates[i] === 0.05) continue
    var alt = calculateMonthly(gross, rates[i], 0)
    var altWealth = alt.netPay + alt.housingFundPersonal + alt.housingFundCompany
    advices.push({
      currentTakeHome: current.netPay,
      suggestedRate: rates[i],
      takeHomeDiff: round(alt.netPay - current.netPay),
      totalWealthGain: round(altWealth - currentWealth)
    })
  }
  return advices
}

function getPolicy() { return POLICY }

module.exports = {
  calculateMonthly: calculateMonthly,
  calculateAnnualBonus: calculateAnnualBonus,
  findBonusTrap: findBonusTrap,
  findAllBonusTraps: findAllBonusTraps,
  getFundStrategy: getFundStrategy,
  getPolicy: getPolicy
}
