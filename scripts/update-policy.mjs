#!/usr/bin/env node

/**
 * 政策参数更新工具
 *
 * 适用场景：每年社保基数、公积金上下限调整后，更新 policy JSON 文件，
 * 无需改动业务代码。支持命令行交互式更新和直接 JSON 覆盖。
 *
 * 用法：
 *   node scripts/update-policy.mjs                    # 交互模式
 *   node scripts/update-policy.mjs --validate          # 仅校验文件
 *   node scripts/update-policy.mjs --new-city beijing  # 基于模板创建新城市
 */

import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const POLICY_DIR = path.resolve(__dirname, '../policy')

function loadPolicy(file) {
  return JSON.parse(fs.readFileSync(file, 'utf-8'))
}

function savePolicy(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf-8')
  console.log(`✓ 已保存: ${file}`)
}

function validatePolicy(data) {
  const errors = []
  const ss = data.socialSecurity
  const fund = data.housingFund
  const iit = data.iit

  if (!ss || !fund || !iit) {
    errors.push('缺少顶层字段: socialSecurity, housingFund, iit')
    return errors
  }

  // Validate social security
  if (ss.baseMin <= 0 || ss.baseMax <= 0) errors.push('社保基数上下限必须 > 0')
  if (ss.baseMin >= ss.baseMax) errors.push('社保基数下限必须 < 上限')

  const personalSum = ss.pension.personal + ss.medical.personal + ss.unemployment.personal
  if (personalSum <= 0) errors.push('个人社保比例合计必须 > 0')

  // Validate housing fund
  if (fund.rateMin <= 0 || fund.rateMax > 1) errors.push('公积金比例范围不合理')
  if (fund.rateMin >= fund.rateMax) errors.push('公积金比例下限必须 < 上限')
  if (fund.baseMin >= fund.baseMax) errors.push('公积金基数下限必须 < 上限')

  // Validate IIT brackets
  for (let i = 1; i < iit.brackets.length; i++) {
    if (iit.brackets[i].max !== null &&
        iit.brackets[i - 1].max !== null &&
        iit.brackets[i].max <= iit.brackets[i - 1].max) {
      errors.push(`个税档次 #${i} max (${iit.brackets[i].max}) 必须 > 上一档 max (${iit.brackets[i - 1].max})`)
    }
    if (iit.brackets[i].rate <= iit.brackets[i - 1].rate) {
      errors.push(`个税档次 #${i} 税率 (${iit.brackets[i].rate}) 必须 > 上一档税率 (${iit.brackets[i - 1].rate})`)
    }
  }

  // Validate bonus brackets
  for (let i = 1; i < iit.bonusBrackets.length; i++) {
    if (iit.bonusBrackets[i].rate <= iit.bonusBrackets[i - 1].rate) {
      errors.push(`年终奖税率档次 #${i} 必须递增`)
    }
  }

  return errors
}

function prompt(rl, question) {
  return new Promise(resolve => {
    rl.question(question, answer => resolve(answer.trim()))
  })
}

async function interactiveUpdate(file) {
  const data = loadPolicy(file)
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })

  console.log(`\n  更新政策参数: ${path.basename(file)}`)
  console.log(`  城市: ${data.city}  年份: ${data.year}\n`)

  // Social security bases
  const ssMin = await prompt(rl, `  社保基数下限 [当前: ${data.socialSecurity.baseMin}]: `)
  if (ssMin) data.socialSecurity.baseMin = Number(ssMin)

  const ssMax = await prompt(rl, `  社保基数上限 [当前: ${data.socialSecurity.baseMax}]: `)
  if (ssMax) data.socialSecurity.baseMax = Number(ssMax)

  // Housing fund
  const fundBaseMin = await prompt(rl, `  公积金基数下限 [当前: ${data.housingFund.baseMin}]: `)
  if (fundBaseMin) data.housingFund.baseMin = Number(fundBaseMin)

  const fundBaseMax = await prompt(rl, `  公积金基数上限 [当前: ${data.housingFund.baseMax}]: `)
  if (fundBaseMax) data.housingFund.baseMax = Number(fundBaseMax)

  const year = await prompt(rl, `  年份 [当前: ${data.year}]: `)
  if (year) data.year = Number(year)

  rl.close()

  // Validate
  const errors = validatePolicy(data)
  if (errors.length > 0) {
    console.log('\n❌ 校验失败:')
    errors.forEach(e => console.log(`  - ${e}`))
    const confirm = await askConfirm('仍要保存？(y/N) ')
    if (!confirm) {
      console.log('已取消')
      return
    }
  } else {
    console.log('\n✓ 校验通过')
  }

  savePolicy(file, data)
}

function askConfirm(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  return new Promise(resolve => {
    rl.question(question, answer => {
      rl.close()
      resolve(answer.toLowerCase() === 'y' || answer.toLowerCase() === 'yes')
    })
  })
}

async function createNewCity(cityName) {
  const templatePath = path.join(POLICY_DIR, 'guangzhou-2026.json')
  if (!fs.existsSync(templatePath)) {
    console.error('❌ 模板文件不存在:', templatePath)
    process.exit(1)
  }
  const data = loadPolicy(templatePath)
  data.city = cityName
  data.year = new Date().getFullYear()
  data.notes = `${data.year}年${cityName}社保公积金参数（从广州模板创建，请手动调整）`

  const newFile = path.join(POLICY_DIR, `${cityName}-${data.year}.json`)
  savePolicy(newFile, data)
  console.log(`✓ 已创建新城市政策文件: ${path.basename(newFile)}`)
  console.log('  请手动编辑文件中的社保比例和基数上下限')
}

function printHelp() {
  console.log(`
个税社保政策参数更新工具

用法:
  node scripts/update-policy.mjs                       交互式更新广州参数
  node scripts/update-policy.mjs --validate            校验所有政策文件
  node scripts/update-policy.mjs --new-city <city>     基于模板创建新城市
  node scripts/update-policy.mjs --help                显示此帮助

政策文件目录: ${POLICY_DIR}
`)
}

// Main
async function main() {
  const args = process.argv.slice(2)

  if (args.includes('--help') || args.includes('-h')) {
    printHelp()
    return
  }

  if (args.includes('--validate')) {
    const files = fs.readdirSync(POLICY_DIR).filter(f => f.endsWith('.json'))
    console.log(`\n校验 ${files.length} 个政策文件...\n`)
    let allOk = true
    for (const f of files) {
      const file = path.join(POLICY_DIR, f)
      const data = loadPolicy(file)
      const errors = validatePolicy(data)
      if (errors.length > 0) {
        console.log(`❌ ${f}:`)
        errors.forEach(e => console.log(`   - ${e}`))
        allOk = false
      } else {
        console.log(`✓ ${f}`)
      }
    }
    if (allOk) console.log('\n所有文件校验通过')
    process.exit(allOk ? 0 : 1)
  }

  const newCityIdx = args.indexOf('--new-city')
  if (newCityIdx >= 0) {
    const city = args[newCityIdx + 1]
    if (!city) {
      console.error('❌ 请指定城市名，例如: node scripts/update-policy.mjs --new-city beijing')
      process.exit(1)
    }
    await createNewCity(city)
    return
  }

  // Default: interactive update
  const file = path.join(POLICY_DIR, 'guangzhou-2026.json')
  if (!fs.existsSync(file)) {
    console.error('❌ 政策文件不存在:', file)
    process.exit(1)
  }
  await interactiveUpdate(file)
}

main().catch(err => {
  console.error('❌', err.message)
  process.exit(1)
})
