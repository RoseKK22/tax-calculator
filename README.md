# 个税社保计算器 · 广州版

> 简洁好用的个税 & 五险一金计算器，支持月薪到手计算、年终奖避税优化、公积金策略对比。
>
> 提供 **Web 网页版** 和 **微信小程序版** 两种形态。

---

## 功能

- **月薪到手计算** — 输入税前月薪，实时展示五险一金明细、个人所得税、税后到手金额
- **公积金策略** — 对比 5%/8%/10%/12% 不同比例对到手薪资和个人总财富的影响
- **年终奖优化** — 单独计税 vs 合并计税双算法对比，自动推荐更优方案
- **陷阱区间警示** — 检测年终奖"多发少得"临界点，红色高亮提醒
- **公司成本核算** — 展示公司为员工实际支出的全部人力成本

---

## Web 网页版

### 快速开始

```bash
# 1. 安装依赖
npm install

# 2. 启动开发服务器
npm run dev

# 3. 浏览器打开 http://localhost:5173
```

### 生产构建

```bash
npm run build     # 输出到 dist/
npm run preview   # 预览构建结果
```

### 运行测试

```bash
npm test          # 17 个单元测试，覆盖核心计算逻辑
```

### 技术栈

| 项目 | 说明 |
|---|---|
| Vue 3 + TypeScript | 前端框架 |
| Vite | 构建工具 |
| Tailwind CSS 4 | 样式方案 |
| Vitest | 单元测试 |

### 项目结构

```
src/
├── App.vue                # 主页面（双 Tab：月薪计算 / 年终奖优化）
├── main.ts                # 入口
├── style.css              # 全局样式（Tailwind）
└── utils/
    ├── calculator.ts      # 核心计算引擎（纯函数）
    ├── types.ts           # TypeScript 类型
    └── formatter.ts       # 格式化工具

tests/
└── calculator.spec.ts     # 17 个单元测试

policy/
└── guangzhou-2026.json    # 广州社保/公积金/个税参数配置

scripts/
└── update-policy.mjs      # 政策参数更新工具
```

---

## 微信小程序版

### 导入项目

1. 打开 [微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)
2. 选择 **导入项目**
3. 目录选择 `miniprogram/`
4. AppID 选择 **测试号** 或填入你自己的 AppID

### 项目结构

```
miniprogram/
├── app.js / app.json / app.wxss       # 应用入口
├── project.config.json                # 开发者工具配置
├── pages/
│   ├── index/                         # 月薪计算页
│   │   └── index.wxml / wxss / js / json
│   └── advanced/                      # 年终奖优化页
│       └── advanced.wxml / wxss / js / json
└── utils/
    └── calculator.js                  # 核心计算引擎（ES5）
```

### 小程序 vs Web 版

| | Web 版 | 小程序版 |
|---|---|---|
| 框架 | Vue 3 + Tailwind | 原生 WXML/WXSS/JS |
| 路由 | Tab 切换 | 页面跳转 |
| 计算逻辑 | `src/utils/calculator.ts` | `miniprogram/utils/calculator.js` |
| 样式 | Tailwind CSS | 手写 rpx 样式 |

> 两版共用相同的计算逻辑。小程序版是独立的原生项目，无需安装 npm 依赖。

---

## 政策参数

当前参数基于 **广州市 2025-2026 年社保公积金政策**：

| 参数 | 值 |
|---|---|
| 个税起征点 | 5,000 元/月 |
| 社保基数下限 | 5,284 元 |
| 社保基数上限 | 26,421 元 |
| 公积金基数下限 | 2,300 元 |
| 公积金基数上限 | 39,579 元 |
| 公积金比例范围 | 5% ~ 12% |

### 更新政策参数

每年社保基数调整后，运行以下命令更新：

```bash
node scripts/update-policy.mjs          # 交互式更新
node scripts/update-policy.mjs --validate  # 校验数据完整性
```

---

## 计算准确性

所有计算基于《中华人民共和国个人所得税法》累进预扣法：

```
应纳税所得额 = 税前月薪 - 五险一金 - 5,000（起征点） - 专项附加扣除
个税 = 应纳税所得额 × 税率 - 速算扣除数
到手 = 税前月薪 - 五险一金 - 个税
```

- 五险一金 = 养老保险(8%) + 医疗保险(2%) + 失业保险(0.2%) + 公积金(5%~12%)
- 个税采用 **年度累计预扣法**（7 级超额累进税率 3%~45%）
- 年终奖提供 **单独计税** 和 **并入综合所得** 两种方式对比
- 金额计算使用整数分避免浮点误差，**17 个单元测试覆盖边界值**

> ⚠️ 计算结果仅供参考，不构成税务建议。实际个税以单位代扣代缴和年度汇算清缴为准。

---

## License

MIT
