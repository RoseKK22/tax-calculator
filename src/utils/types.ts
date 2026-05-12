export interface SocialSecurityRates {
  pension: number
  medical: number
  unemployment: number
  injury: number
  maternity: number
}

export interface Policy {
  city: string
  year: number
  socialSecurity: {
    pension: { personal: number; company: number }
    medical: { personal: number; company: number }
    unemployment: { personal: number; company: number }
    injury: { personal: number; company: number }
    maternity: { personal: number; company: number }
    baseMin: number
    baseMax: number
  }
  housingFund: {
    rateMin: number
    rateMax: number
    rateDefault: number
    baseMin: number
    baseMax: number
  }
  iit: {
    threshold: number
    annualThreshold: number
    specialDeductions: Record<string, number>
    brackets: IITBracket[]
    bonusBrackets: BonusBracket[]
  }
}

export interface IITBracket {
  max: number | null
  rate: number
  quickDeduction: number
}

export interface BonusBracket {
  max: number | null
  rate: number
  quickDeduction: number
}

export interface MonthlyInput {
  gross: number
  ssBase: number
  fundBase: number
  fundRate: number
  specialDeduction: number
}

export interface MonthlyResult {
  gross: number
  pension: number
  medical: number
  unemployment: number
  injury: number
  maternity: number
  housingFundPersonal: number
  housingFundCompany: number
  totalSocialSecurity: number
  totalHousingFund: number
  taxableIncome: number
  iit: number
  netPay: number
  companyTotalCost: number
}

export interface CumulativeContext {
  ytdGross: number
  ytdSocialSecurity: number
  ytdHousingFund: number
  ytdSpecialDeduction: number
  ytdTaxableIncome: number
  ytdTaxPaid: number
}

export interface AnnualBonusResult {
  bonus: number
  mergedTax: number
  mergedNet: number
  separateTax: number
  separateNet: number
  recommended: 'separate' | 'merged'
  trapWarning: TrapInfo | null
}

export interface TrapInfo {
  inTrap: boolean
  trapLowerBound: number
  trapUpperBound: number
  lossAmount: number
  message: string
}

export interface StrategyAdvice {
  currentTakeHome: number
  suggestedRate: number
  takeHomeDiff: number
  totalWealthGain: number
  message: string
}
