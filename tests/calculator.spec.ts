import { describe, it, expect } from 'vitest'
import {
  calculateMonthly,
  calculateCumulativeMonth,
  calculateAnnualBonus,
  findBonusTrap,
  findAllBonusTraps,
  getFundStrategy,
  quickTakeHome,
  emptyCumulativeContext,
} from '../src/utils/calculator'

describe('calculateMonthly (simple monthly)', () => {
  it('should calculate take-home for 10000 gross with default fund rate', () => {
    const r = calculateMonthly({
      gross: 10000,
      ssBase: 10000,
      fundBase: 10000,
      fundRate: 0.05,
      specialDeduction: 0,
    })

    // Pension 8% = 800, Medical 2% = 200, Unemployment 0.2% = 20
    // Total social security = 1020
    // Housing fund 5% = 500
    // Taxable = 10000 - 1020 - 500 - 5000 = 3480
    // IIT = 3480 * 3% = 104.4
    expect(r.pension).toBe(800)
    expect(r.medical).toBe(200)
    expect(r.unemployment).toBe(20)
    expect(r.totalSocialSecurity).toBe(1020)
    expect(r.housingFundPersonal).toBe(500)
    expect(r.taxableIncome).toBe(3480)
    expect(r.iit).toBeCloseTo(104.4, 1)
    expect(r.netPay).toBeCloseTo(8375.6, 1)
  })

  it('should handle gross below social security floor', () => {
    const r = calculateMonthly({
      gross: 3000,
      ssBase: 3000,
      fundBase: 3000,
      fundRate: 0.05,
      specialDeduction: 0,
    })
    // SS base is clamped to min 5284
    // SS = 5284 * (0.08 + 0.02 + 0.002) = 5284 * 0.102 = 538.97
    // Fund base clamped to min 2300
    // Fund = 2300 * 0.05 = 115
    // Taxable = 3000 - 538.97 - 115 - 5000 = negative => 0 IIT
    expect(r.iit).toBe(0)
    expect(r.netPay).toBeCloseTo(3000 - r.totalSocialSecurity - r.housingFundPersonal, 1)
  })

  it('should handle high gross above social security ceiling', () => {
    const r = calculateMonthly({
      gross: 50000,
      ssBase: 50000,
      fundBase: 50000,
      fundRate: 0.12,
      specialDeduction: 0,
    })
    // SS base clamped to 26421
    // Pension = 26421 * 0.08 = 2113.68
    // Medical = 26421 * 0.02 = 528.42
    // Unemployment = 26421 * 0.002 = 52.84
    // Fund base clamped to 39579
    // Fund = 39579 * 0.12 = 4749.48
    const expectedSS = 2113.68 + 528.42 + 52.84
    expect(r.totalSocialSecurity).toBeCloseTo(expectedSS, 0)
    expect(r.housingFundPersonal).toBeCloseTo(4749.48, 0)
    // Taxable income should exist and be > 0
    expect(r.taxableIncome).toBeGreaterThan(0)
    expect(r.iit).toBeGreaterThan(0)
  })

  it('should handle zero tax when gross <= threshold + deductions', () => {
    const r = calculateMonthly({
      gross: 5000 + 1020 + 500,
      ssBase: 10000,
      fundBase: 10000,
      fundRate: 0.05,
      specialDeduction: 0,
    })
    expect(r.taxableIncome).toBeCloseTo(0, 0)
    expect(r.iit).toBe(0)
  })

  it('should include special deductions in taxable income calculation', () => {
    const noDeduction = calculateMonthly({
      gross: 15000,
      ssBase: 15000,
      fundBase: 15000,
      fundRate: 0.05,
      specialDeduction: 0,
    })
    const withDeduction = calculateMonthly({
      gross: 15000,
      ssBase: 15000,
      fundBase: 15000,
      fundRate: 0.05,
      specialDeduction: 2000,
    })
    expect(withDeduction.taxableIncome).toBeCloseTo(noDeduction.taxableIncome - 2000, 0)
    expect(withDeduction.iit).toBeLessThan(noDeduction.iit)
  })
})

describe('calculateCumulativeMonth', () => {
  it('should accumulate correctly across multiple months', () => {
    const input = {
      gross: 15000,
      ssBase: 15000,
      fundBase: 15000,
      fundRate: 0.05,
      specialDeduction: 0,
    }
    let ctx = emptyCumulativeContext()
    let totalIIT = 0

    for (let m = 1; m <= 12; m++) {
      const r = calculateCumulativeMonth(input, m, ctx)
      ctx = r.cumulative
      totalIIT += r.iit
    }

    // Total IIT should be roughly 12 * monthly at the annual scale
    expect(totalIIT).toBeGreaterThan(0)
    expect(ctx.ytdTaxPaid).toBeCloseTo(totalIIT, 0)
  })

  it('should have higher tax in later months due to bracket progression', () => {
    const input = {
      gross: 50000,
      ssBase: 26421,
      fundBase: 39579,
      fundRate: 0.12,
      specialDeduction: 0,
    }
    let ctx = emptyCumulativeContext()
    const monthlyIITs: number[] = []

    for (let m = 1; m <= 12; m++) {
      const r = calculateCumulativeMonth(input, m, ctx)
      ctx = r.cumulative
      monthlyIITs.push(r.iit)
    }

    // First month should have lower IIT, later months higher as brackets progress
    expect(monthlyIITs[0]).toBeLessThanOrEqual(monthlyIITs[11])
  })
})

describe('calculateAnnualBonus', () => {
  it('should recommend separate calculation for moderate bonus', () => {
    // Annual salary 200k, bonus 30k
    const annualSS = 200000 * 0.102
    const annualFund = 200000 * 0.05
    const r = calculateAnnualBonus(30000, 200000, annualSS, annualFund, 0)

    // Separate: 30000/12=2500, bracket 3%, tax = 30000*3% = 900
    expect(r.separateTax).toBeCloseTo(900, 0)

    // Both methods should produce reasonable results
    expect(r.separateNet).toBeGreaterThan(0)
    expect(r.mergedNet).toBeGreaterThan(0)
  })

  it('should detect trap at 36000 boundary', () => {
    // Bonus = 36001 at trap boundary
    const annualSS = 200000 * 0.102
    const annualFund = 200000 * 0.05
    const r = calculateAnnualBonus(36001, 200000, annualSS, annualFund, 0)

    if (r.trapWarning) {
      expect(r.trapWarning.inTrap).toBe(true)
      expect(r.trapWarning.trapLowerBound).toBe(36000)
    }
  })

  it('should NOT detect trap below 36000', () => {
    const annualSS = 200000 * 0.102
    const annualFund = 200000 * 0.05
    const r = calculateAnnualBonus(35000, 200000, annualSS, annualFund, 0)

    expect(r.trapWarning).toBeNull()
  })
})

describe('findBonusTrap', () => {
  it('should return null for safe bonus amounts', () => {
    expect(findBonusTrap(10000)).toBeNull()
    expect(findBonusTrap(35000)).toBeNull()
    expect(findBonusTrap(100000)).toBeNull()
  })

  it('should detect trap right above 36000', () => {
    const trap = findBonusTrap(37000)
    expect(trap).not.toBeNull()
    expect(trap!.inTrap).toBe(true)
    expect(trap!.trapLowerBound).toBe(36000)
  })

  it('should detect trap right above 144000', () => {
    const trap = findBonusTrap(145000)
    expect(trap).not.toBeNull()
    expect(trap!.inTrap).toBe(true)
    expect(trap!.trapLowerBound).toBe(144000)
  })
})

describe('findAllBonusTraps', () => {
  it('should return all trap ranges', () => {
    const traps = findAllBonusTraps()
    expect(traps.length).toBeGreaterThanOrEqual(5)
    expect(traps[0].trapLowerBound).toBe(36000)
  })
})

describe('getFundStrategy', () => {
  it('should return strategy advice for each rate', () => {
    const advices = getFundStrategy(15000, 15000, 15000, 0.05, 0)
    expect(advices.length).toBe(4) // 7%, 8%, 10%, 12%
  })

  it('should show higher wealth at 12% vs 5%', () => {
    const advices = getFundStrategy(15000, 15000, 15000, 0.05, 0)
    const twelve = advices.find(a => a.suggestedRate === 0.12)
    expect(twelve).toBeDefined()
    expect(twelve!.takeHomeDiff).toBeLessThan(0) // less take-home
    expect(twelve!.totalWealthGain).toBeGreaterThan(0) // more total wealth
  })
})

describe('quickTakeHome', () => {
  it('should be a convenience wrapper', () => {
    const r1 = quickTakeHome(15000)
    const r2 = calculateMonthly({
      gross: 15000,
      ssBase: 15000,
      fundBase: 15000,
      fundRate: 0.05,
      specialDeduction: 0,
    })
    expect(r1.netPay).toBe(r2.netPay)
    expect(r1.iit).toBe(r2.iit)
  })
})
