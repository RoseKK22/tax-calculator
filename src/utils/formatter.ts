export function formatYuan(n: number): string {
  return '¥' + n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function formatPercent(n: number): string {
  return (n * 100).toFixed(1) + '%'
}

export function formatWan(n: number): string {
  if (Math.abs(n) >= 10000) {
    return (n / 10000).toFixed(2) + '万'
  }
  return n.toLocaleString('zh-CN')
}

export function formatDiff(n: number): string {
  const sign = n >= 0 ? '+' : ''
  return sign + formatYuan(n)
}
