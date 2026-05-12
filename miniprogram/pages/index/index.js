var calc = require('../../utils/calculator')

var presetsRaw = [5000, 8000, 10000, 15000, 20000, 30000, 50000]
var fundRatesRaw = [0.05, 0.07, 0.08, 0.10, 0.12]

// Pre-format for WXML display
var presets = presetsRaw.map(function(v) {
  return { value: v, label: v >= 10000 ? (v / 10000).toFixed(1) + '万' : String(v) }
})
var fundRates = fundRatesRaw.map(function(v) {
  return { value: v, label: (v * 100).toFixed(0) + '%' }
})

function fmtK(n) {
  if (Math.abs(n) >= 10000) return (n / 10000).toFixed(1) + '万'
  return n.toLocaleString('zh-CN')
}

function fmtY(n) {
  return '¥' + n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

Page({
  data: {
    gross: 0,
    grossStr: '',
    fundRate: 0.05,
    showDetail: false,
    presets: presets,
    fundRates: fundRates,
    ssMin: calc.getPolicy().socialSecurity.baseMin,
    result: null,
    showWarning: false,
    netInt: '0',
    netDec: '00',
    strategyAdvicesFiltered: [],
    fmtK: fmtK,
    fmtY: fmtY
  },

  onLoad: function() {
    this.recalc()
  },

  onGrossInput: function(e) {
    var v = Number(e.detail.value) || 0
    this.setData({ gross: v, grossStr: e.detail.value })
    this.recalc()
  },

  setGross: function(e) {
    var v = Number(e.currentTarget.dataset.val)
    this.setData({ gross: v, grossStr: String(v) })
    this.recalc()
  },

  setRate: function(e) {
    var v = Number(e.currentTarget.dataset.val)
    this.setData({ fundRate: v })
    this.recalc()
  },

  toggleDetail: function() {
    this.setData({ showDetail: !this.data.showDetail })
  },

  recalc: function() {
    var gross = this.data.gross
    if (gross <= 0) {
      this.setData({ result: null, showWarning: false, showDetail: false, netInt: '0', netDec: '00', strategyAdvicesFiltered: [] })
      return
    }

    var result = calc.calculateMonthly(gross, this.data.fundRate, 0)
    var advices = calc.getFundStrategy(gross)

    // Filter and pre-format strategy advice
    var filtered = []
    for (var i = 0; i < advices.length; i++) {
      var a = advices[i]
      if (a.suggestedRate === 0.08 || a.suggestedRate === 0.10 || a.suggestedRate === 0.12) {
        filtered.push({
          suggestedRate: a.suggestedRate,
          rateLabel: (a.suggestedRate * 100).toFixed(0) + '%',
          takeHomeDiff: a.takeHomeDiff,
          takeHomeLabel: (a.takeHomeDiff >= 0 ? '+' : '') + a.takeHomeDiff.toFixed(0),
          totalWealthGain: a.totalWealthGain,
          wealthLabel: (a.totalWealthGain >= 0 ? '+' : '') + a.totalWealthGain.toFixed(0),
          takeHomeClass: a.takeHomeDiff >= 0 ? 'green' : 'red',
          wealthClass: a.totalWealthGain >= 0 ? 'green' : 'red',
          isHighlight: a.suggestedRate === 0.12
        })
      }
    }

    var netInt = '0'
    var netDec = '00'
    if (result) {
      netInt = Math.floor(result.netPay).toLocaleString('zh-CN')
      netDec = String(Math.round(result.netPay * 100) % 100).padStart(2, '0')
    }

    this.setData({
      result: result,
      showWarning: gross < calc.getPolicy().socialSecurity.baseMin,
      strategyAdvicesFiltered: filtered,
      netInt: netInt,
      netDec: netDec
    })

    var app = getApp()
    app.globalData.monthlyGross = gross
  },

  goAdvanced: function() {
    wx.navigateTo({ url: '/pages/advanced/advanced' })
  }
})
