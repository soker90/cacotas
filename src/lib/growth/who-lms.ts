import type { LmsTable } from './who-types.ts'

export const lookupLms = (table: LmsTable, x: number): readonly [number, number, number] | null => {
  const max = table.start + table.step * (table.lms.length - 1)
  if (!Number.isFinite(x) || x < table.start || x > max) return null

  const position = (x - table.start) / table.step
  const lower = Math.floor(position)
  const upper = Math.min(lower + 1, table.lms.length - 1)
  const fraction = position - lower
  const low = table.lms[lower]
  const high = table.lms[upper]
  if (low === undefined || high === undefined) return null
  if (fraction === 0 || lower === upper) return low

  return [
    low[0] + (high[0] - low[0]) * fraction,
    low[1] + (high[1] - low[1]) * fraction,
    low[2] + (high[2] - low[2]) * fraction,
  ]
}

const zScoreToPercentile = (z: number): number => {
  const sign = z < 0 ? -1 : 1
  const a = Math.abs(z) / Math.SQRT2
  const t = 1 / (1 + 0.3275911 * a)
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a)
  return 50 * (1 + sign * y)
}

export const calculatePercentile = (value: number, table: LmsTable, x: number): number | null => {
  if (!Number.isFinite(value) || value <= 0) return null
  const lms = lookupLms(table, x)
  if (lms === null) return null

  const [l, m, s] = lms
  if (m <= 0 || s <= 0) return null
  const z = l === 0 ? Math.log(value / m) / s : (Math.pow(value / m, l) - 1) / (l * s)
  if (!Number.isFinite(z) || Math.abs(z) > 5) return null
  return zScoreToPercentile(z)
}
