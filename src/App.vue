<script setup lang="ts">
import { ref, computed } from 'vue'
import { calculateMonthly, calculateAnnualBonus, findAllBonusTraps, getFundStrategy, getPolicy } from './utils/calculator'

const policy = getPolicy()
const traps = findAllBonusTraps()
const ssMin = policy.socialSecurity.baseMin

const gross = ref(0)
const fundRate = ref(0.05)
const showDetail = ref(false)
const activeTab = ref<'monthly' | 'bonus'>('monthly')
const bonusAmount = ref(0)

const showWarning = computed(() => gross.value > 0 && gross.value < ssMin)

const monthlyResult = computed(() => {
  if (gross.value <= 0) return null
  return calculateMonthly({
    gross: gross.value, ssBase: gross.value, fundBase: gross.value,
    fundRate: fundRate.value, specialDeduction: 0,
  })
})

const bonusResult = computed(() => {
  if (bonusAmount.value <= 0 || gross.value <= 0 || !monthlyResult.value) return null
  const r = monthlyResult.value
  return calculateAnnualBonus(bonusAmount.value, gross.value * 12, r.totalSocialSecurity * 12, r.totalHousingFund * 12, 0)
})

const strategyAdvices = computed(() => {
  if (gross.value <= 0) return []
  return getFundStrategy(gross.value, gross.value, gross.value, fundRate.value, 0)
})

const presets = [5000, 8000, 10000, 15000, 20000, 30000, 50000]
const fundRates = [0.05, 0.07, 0.08, 0.10, 0.12]

function fmtY(n: number) { return '¥' + n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }
function fmtW(n: number) { return (n / 10000).toFixed(1) + '万' }
function fmtK(n: number) { return Math.abs(n) >= 10000 ? fmtW(n) : n.toLocaleString('zh-CN') }
</script>

<template>
  <div class="min-h-screen py-6 px-4">
    <div class="max-w-lg mx-auto space-y-5">

      <header class="text-center pt-4 pb-2">
        <h1 class="text-2xl font-bold text-slate-800 tracking-tight">个税社保计算器</h1>
        <span class="inline-block mt-1.5 px-3 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-600">广州 · 2026</span>
      </header>

      <!-- Tab -->
      <div class="flex rounded-xl bg-white p-1 shadow-sm border border-slate-100">
        <button v-for="t in [{k:'monthly',l:'月薪计算'},{k:'bonus',l:'年终奖优化'}]" :key="t.k" @click="activeTab = t.k"
          class="flex-1 py-2.5 rounded-lg text-sm font-medium transition-all duration-200"
          :class="activeTab === t.k ? 'bg-indigo-600 text-white shadow-md shadow-indigo-200' : 'text-slate-500'">{{ t.l }}</button>
      </div>

      <!-- ===== MONTHLY ===== -->
      <template v-if="activeTab === 'monthly'">
        <div class="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 text-center">
          <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">税前月薪</label>
          <div class="flex items-baseline justify-center gap-1">
            <span class="text-3xl font-light text-slate-300">¥</span>
            <input type="number" :value="gross||''" @input="gross = Number(($event.target as HTMLInputElement).value)"
              placeholder="0" class="w-48 text-center text-5xl font-bold text-slate-800 font-mono bg-transparent border-none outline-none placeholder-slate-200 caret-indigo-500" />
          </div>
          <div class="flex justify-center gap-1.5 mt-4 flex-wrap">
            <button v-for="v in presets" :key="v" @click="gross = v"
              class="px-3 py-1.5 rounded-full text-xs font-medium transition-all duration-200"
              :class="gross === v ? 'bg-indigo-600 text-white shadow-sm' : 'bg-slate-50 text-slate-500 hover:bg-slate-100'">{{ v>=10000?(v/10000).toFixed(1)+'万':v }}</button>
          </div>
        </div>

        <!-- Warning -->
        <div v-if="showWarning" class="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex gap-3 items-start">
          <span class="text-lg">⚠️</span>
          <div>
            <p class="text-sm font-semibold text-amber-800">月薪低于社保缴纳基数下限</p>
            <p class="text-xs text-amber-600 mt-1">广州社保基数下限为 <strong>{{ ssMin.toLocaleString() }}</strong> 元，按法规仍需按下限缴纳五险一金。</p>
          </div>
        </div>

        <!-- Result -->
        <div v-if="monthlyResult" class="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div class="bg-gradient-to-br from-indigo-600 to-indigo-700 px-6 py-7 text-center">
            <p class="text-indigo-200 text-xs font-semibold tracking-wide mb-1">税后到手</p>
            <div class="flex items-baseline justify-center gap-0.5">
              <span class="text-2xl font-light text-indigo-200">¥</span>
              <span class="text-6xl font-extrabold text-white tracking-tight font-mono">{{ Math.floor(monthlyResult.netPay).toLocaleString('zh-CN') }}</span>
              <span class="text-2xl text-indigo-200 font-mono">.{{ String(Math.round(monthlyResult.netPay * 100) % 100).padStart(2,'0') }}</span>
            </div>
          </div>
          <div class="grid grid-cols-3 divide-x divide-slate-50 border-b border-slate-50">
            <div class="px-3 py-4 text-center bg-amber-50/50">
              <p class="text-lg font-bold text-slate-800 font-mono">{{ fmtK(monthlyResult.totalSocialSecurity + monthlyResult.totalHousingFund) }}</p>
              <p class="text-xs text-slate-400 mt-0.5">五险一金</p>
            </div>
            <div class="px-3 py-4 text-center bg-red-50/30">
              <p class="text-lg font-bold text-slate-800 font-mono">{{ fmtK(monthlyResult.iit) }}</p>
              <p class="text-xs text-slate-400 mt-0.5">个税</p>
            </div>
            <div class="px-3 py-4 text-center bg-indigo-50/30">
              <p class="text-lg font-bold text-slate-800 font-mono">{{ fmtK(monthlyResult.companyTotalCost) }}</p>
              <p class="text-xs text-slate-400 mt-0.5">公司成本</p>
            </div>
          </div>
          <div class="px-5 py-4 space-y-2">
            <div class="flex justify-between text-sm" v-for="item in [
              {l:'养老保险 (8%)',v:monthlyResult.pension,c:'bg-amber-400'},
              {l:'医疗保险 (2%)',v:monthlyResult.medical,c:'bg-amber-300'},
              {l:'失业保险 (0.2%)',v:monthlyResult.unemployment,c:'bg-amber-200'},
              {l:'公积金 个人',v:monthlyResult.housingFundPersonal,c:'bg-violet-400'},
              {l:'公积金 公司',v:monthlyResult.housingFundCompany,c:'bg-violet-300'},
            ]" :key="item.l">
              <span class="text-slate-500 flex items-center gap-2"><span class="w-2 h-2 rounded-sm inline-block" :class="item.c"></span>{{ item.l }}</span>
              <span class="font-mono font-medium text-slate-700">{{ fmtY(item.v) }}</span>
            </div>
          </div>
        </div>

        <!-- Fund Rate -->
        <div class="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
          <p class="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">公积金比例</p>
          <div class="grid grid-cols-5 gap-1.5">
            <button v-for="r in fundRates" :key="r" @click="fundRate = r"
              class="py-2.5 rounded-xl text-sm font-semibold transition-all duration-200"
              :class="fundRate === r ? 'bg-indigo-600 text-white shadow-md shadow-indigo-200' : 'bg-slate-50 text-slate-500 hover:bg-slate-100'">{{ (r*100).toFixed(0) }}%</button>
          </div>
        </div>

        <!-- Strategy -->
        <div v-if="strategyAdvices.length" class="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
          <p class="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">公积金策略</p>
          <div class="bg-emerald-50 rounded-xl p-3.5 mb-3 flex gap-2.5">
            <span>💡</span>
            <p class="text-sm text-emerald-800 leading-relaxed">提高公积金比例至<strong>12%</strong>，到手减少但公积金账户（含公司匹配）会让<strong>个人总财富增加</strong></p>
          </div>
          <div class="rounded-xl border border-slate-100 overflow-hidden">
            <div class="flex text-xs font-semibold bg-slate-50 text-slate-400 py-2 px-3">
              <span class="flex-1">比例</span><span class="flex-1 text-center">到手变化</span><span class="flex-1 text-center">总财富变化</span>
            </div>
            <div v-for="a in strategyAdvices.filter(x => [0.08,0.10,0.12].includes(x.suggestedRate))" :key="a.suggestedRate"
              class="flex text-sm py-2.5 px-3 border-t border-slate-50">
              <span class="flex-1 font-semibold text-slate-700">{{ (a.suggestedRate*100).toFixed(0) }}%</span>
              <span class="flex-1 text-center font-mono" :class="a.takeHomeDiff >= 0 ? 'text-emerald-600' : 'text-red-500'">{{ a.takeHomeDiff>=0?'+':'' }}{{ a.takeHomeDiff.toFixed(0) }}</span>
              <span class="flex-1 text-center font-mono" :class="a.totalWealthGain >= 0 ? 'text-emerald-600' : 'text-red-500'">{{ a.totalWealthGain>=0?'+':'' }}{{ a.totalWealthGain.toFixed(0) }}</span>
            </div>
          </div>
        </div>
      </template>

      <!-- ===== BONUS ===== -->
      <template v-if="activeTab === 'bonus'">
        <div class="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 text-center">
          <label class="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">年终奖金额</label>
          <div class="flex items-baseline justify-center gap-1">
            <span class="text-3xl font-light text-slate-300">¥</span>
            <input type="number" :value="bonusAmount||''" @input="bonusAmount = Number(($event.target as HTMLInputElement).value)"
              placeholder="0" class="w-48 text-center text-5xl font-bold text-slate-800 font-mono bg-transparent border-none outline-none placeholder-slate-200 caret-indigo-500" />
          </div>
          <p class="text-xs text-slate-400 mt-2">参考月薪：<strong class="text-slate-600">{{ gross ? fmtY(gross) : '未设置' }}</strong></p>
        </div>

        <div v-if="bonusResult" class="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div class="p-5">
            <div class="grid grid-cols-3 text-center mb-3">
              <span></span>
              <span class="text-xs font-semibold text-indigo-600 bg-indigo-50 rounded-lg py-1.5">单独计税</span>
              <span class="text-xs font-semibold text-slate-400 bg-slate-50 rounded-lg py-1.5">合并计税</span>
            </div>
            <div class="space-y-1.5">
              <div class="grid grid-cols-3 text-sm py-2 items-center">
                <span class="text-slate-500">应交个税</span>
                <span class="text-center font-mono font-semibold text-slate-700">{{ fmtY(bonusResult.separateTax) }}</span>
                <span class="text-center font-mono text-slate-500">{{ fmtY(bonusResult.mergedTax) }}</span>
              </div>
              <div class="grid grid-cols-3 text-sm py-2.5 items-center bg-slate-50 rounded-lg">
                <span class="text-slate-700 font-medium">到手奖金</span>
                <span class="text-center font-mono font-bold text-lg" :class="bonusResult.recommended==='separate'?'text-emerald-600':'text-slate-500'">{{ fmtY(bonusResult.separateNet) }}</span>
                <span class="text-center font-mono font-bold text-lg" :class="bonusResult.recommended==='merged'?'text-emerald-600':'text-slate-500'">{{ fmtY(bonusResult.mergedNet) }}</span>
              </div>
            </div>
          </div>
          <div class="mx-5 mb-4 bg-emerald-50 rounded-xl p-3.5 flex gap-2.5 items-start">
            <span>✅</span>
            <p class="text-sm text-emerald-800"><strong>{{ bonusResult.recommended==='separate'?'单独计税':'合并计税' }}更划算</strong>，多到手 <strong>{{ fmtY(Math.abs(bonusResult.separateNet - bonusResult.mergedNet)) }}</strong></p>
          </div>
          <div v-if="bonusResult.trapWarning?.inTrap" class="mx-5 mb-4 bg-red-50 rounded-xl p-3.5 flex gap-2.5 items-start">
            <span>⚠️</span>
            <p class="text-sm text-red-700 leading-relaxed">{{ bonusResult.trapWarning.message }}</p>
          </div>
        </div>

        <div class="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
          <p class="text-sm font-semibold text-slate-700 mb-1">陷阱区间速查</p>
          <p class="text-xs text-slate-400 mb-3">年终奖超过临界点，多发反而到手更少</p>
          <div class="space-y-1">
            <div v-for="t in traps" :key="t.trapLowerBound" class="flex items-center justify-between py-2 px-3 rounded-lg bg-red-50/50">
              <span class="text-sm font-mono font-semibold text-red-600">{{ fmtW(t.trapLowerBound) }} ~ {{ fmtW(t.trapUpperBound) }}</span>
              <span class="text-xs text-red-400">建议控制在{{ fmtW(t.trapLowerBound) }}内</span>
            </div>
          </div>
        </div>
      </template>

      <footer class="text-center py-6">
        <p class="text-xs text-slate-300">广州 2026 社保公积金参数 · 计算结果仅供参考</p>
      </footer>
    </div>
  </div>
</template>
