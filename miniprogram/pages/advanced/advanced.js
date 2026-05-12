var calc = require('../../utils/calculator')

function fmtY(n) {
  return '¥' + n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function fmtW(n) {
  return (n / 10000).toFixed(1) + '万'
}

// Pre-format traps
var trapsRaw = calc.findAllBonusTraps()
var traps = trapsRaw.map(function(t) {
  return {
    trapLowerBound: t.trapLowerBound,
    trapUpperBound: t.trapUpperBound,
    rangeLabel: fmtW(t.trapLowerBound) + ' ~ ' + fmtW(t.trapUpperBound),
    adviceLabel: '控制在' + fmtW(t.trapLowerBound) + '内'
  }
})

Page({
  data: {
    monthlyGross: 0,
    bonusAmount: 0,
    bonusStr: '',
    traps: traps,
    result: null
  },

  onShow: function() {
    var app = getApp()
    this.setData({ monthlyGross: app.globalData.monthlyGross || 0 })
    this.recalc()
  },

  onBonusInput: function(e) {
    var v = Number(e.detail.value) || 0
    this.setData({ bonusAmount: v, bonusStr: e.detail.value })
    this.recalc()
  },

  recalc: function() {
    var bonus = this.data.bonusAmount
    var gross = this.data.monthlyGross
    if (bonus <= 0 || gross <= 0) {
      this.setData({ result: null })
      return
    }

    var ssRate = 0.102
    var fundRate = 0.05
    var monthlySS = Math.min(gross, 26421) * ssRate
    var monthlyFund = Math.min(gross, 39579) * fundRate

    var result = calc.calculateAnnualBonus(bonus, gross * 12, monthlySS * 12, monthlyFund * 12, 0)

    // Pre-format display values
    if (result) {
      result.separateTaxLabel = fmtY(result.separateTax)
      result.mergedTaxLabel = fmtY(result.mergedTax)
      result.separateNetLabel = fmtY(result.separateNet)
      result.mergedNetLabel = fmtY(result.mergedNet)
      result.diffLabel = fmtY(Math.abs(result.separateNet - result.mergedNet))
      result.separateIsWinner = result.recommended === 'separate'
      result.mergedIsWinner = result.recommended === 'merged'
      result.recLabel = (result.recommended === 'separate' ? '单独计税更划算' : '合并计税更划算') + '，多到手 ' + result.diffLabel
    }

    this.setData({ result: result })
  },

  fmtY: fmtY,

  goBack: function() {
    wx.navigateBack()
  }
})
