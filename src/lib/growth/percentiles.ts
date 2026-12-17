import type { Baby, HeadCircumferenceRecord, HeightRecord, WeightRecord } from '../../../shared/types.ts'
import { LHFA_BOYS, LHFA_GIRLS } from './data/lhfa.ts'
import { HCFA_BOYS } from './data/hcfa-boys.ts'
import { HCFA_GIRLS } from './data/hcfa-girls.ts'
import { WFA_BOYS, WFA_GIRLS } from './data/wfa.ts'
import { calculatePercentile } from './who-lms.ts'

const DAY_MS = 86_400_000
const MAX_AGE_DAYS = 1856
const PRETERM_THRESHOLD_WEEKS = 37
const CORRECTION_LIMIT_DAYS = 730

const tables = {
  male: { weight: WFA_BOYS, height: LHFA_BOYS, headCircumference: HCFA_BOYS },
  female: { weight: WFA_GIRLS, height: LHFA_GIRLS, headCircumference: HCFA_GIRLS },
} as const

const dateAtUtcMidnight = (date: Date): number =>
  Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())

export const growthAgeInDays = (baby: Baby, recordedAt: number): number | null => {
  if (baby.birthDate === undefined || !Number.isFinite(recordedAt)) return null
  const [year, month, day] = baby.birthDate.split('-').map(Number)
  if (year === undefined || month === undefined || day === undefined) return null
  const birth = Date.UTC(year, month - 1, day)
  const measured = dateAtUtcMidnight(new Date(recordedAt))
  const chronologicalAge = Math.floor((measured - birth) / DAY_MS)
  if (chronologicalAge < 0) return null

  if (
    baby.gestationalWeeks !== undefined &&
    baby.gestationalWeeks < PRETERM_THRESHOLD_WEEKS &&
    chronologicalAge <= CORRECTION_LIMIT_DAYS
  ) {
    return Math.max(0, chronologicalAge - (40 - baby.gestationalWeeks) * 7)
  }
  return chronologicalAge
}

const percentileFor = (
  baby: Baby,
  recordedAt: number,
  value: number,
  indicator: 'weight' | 'height' | 'headCircumference'
): number | null => {
  if (baby.sex === undefined) return null
  const ageDays = growthAgeInDays(baby, recordedAt)
  if (ageDays === null || ageDays > MAX_AGE_DAYS) return null
  const table = tables[baby.sex][indicator]
  return calculatePercentile(value, table, ageDays)
}

export const weightPercentile = (baby: Baby, record: WeightRecord): number | null =>
  percentileFor(baby, record.recordedAt, record.weightKg, 'weight')

export const heightPercentile = (baby: Baby, record: HeightRecord): number | null =>
  percentileFor(baby, record.recordedAt, record.heightCm, 'height')

export const headCircumferencePercentile = (baby: Baby, record: HeadCircumferenceRecord): number | null =>
  percentileFor(baby, record.recordedAt, record.headCircumferenceCm, 'headCircumference')
