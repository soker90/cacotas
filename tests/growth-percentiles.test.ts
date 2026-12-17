import { describe, expect, it } from 'vitest'
import type { Baby, HeightRecord, WeightRecord } from '../shared/types.ts'
import {
  growthAgeInDays,
  heightPercentile,
  weightPercentile,
} from '../src/lib/growth/percentiles.ts'

const baby = (overrides: Partial<Baby> = {}): Baby => ({
  id: 'baby-growth',
  name: 'Test',
  birthDate: '2025-01-01',
  sex: 'male',
  zoneId: 'Europe/Madrid',
  createdAt: 0,
  updatedAt: 0,
  serverSeq: 0,
  ...overrides,
})

const at = (date: string): number => new Date(date + 'T12:00:00').getTime()

const weight = (weightKg: number, date: string): WeightRecord => ({
  id: 'weight',
  babyId: 'baby-growth',
  weightKg,
  recordedAt: at(date),
  deviceId: 'test',
  serverSeq: 0,
})

const height = (heightCm: number, date: string): HeightRecord => ({
  id: 'height',
  babyId: 'baby-growth',
  heightCm,
  recordedAt: at(date),
  deviceId: 'test',
  serverSeq: 0,
})

describe('WHO growth percentiles', () => {
  it('returns the 50th percentile for the published birth median weight', () => {
    expect(weightPercentile(baby(), weight(3.3464, '2025-01-01'))).toBeCloseTo(50, 1)
  })

  it('returns the 50th percentile for the published birth median length', () => {
    expect(heightPercentile(baby(), height(49.8842, '2025-01-01'))).toBeCloseTo(50, 1)
  })

  it('uses the corrected age for a premature baby during the first two years', () => {
    const preterm = baby({ gestationalWeeks: 34 })
    expect(growthAgeInDays(preterm, at('2025-03-01'))).toBe(17)
  })

  it('does not correct age for a baby born at 37 weeks or later', () => {
    const earlyTerm = baby({ gestationalWeeks: 37 })
    expect(growthAgeInDays(earlyTerm, at('2025-03-01'))).toBe(59)
  })

  it('does not correct age after two years', () => {
    const preterm = baby({ gestationalWeeks: 34 })
    expect(growthAgeInDays(preterm, at('2027-01-02'))).toBe(731)
  })

  it('does not calculate a percentile without sex or birth date', () => {
    const unknownSex = baby()
    delete unknownSex.sex
    const unknownBirthDate = baby()
    delete unknownBirthDate.birthDate
    expect(weightPercentile(unknownSex, weight(4, '2025-02-01'))).toBeNull()
    expect(heightPercentile(unknownBirthDate, height(55, '2025-02-01'))).toBeNull()
  })

  it('does not extrapolate beyond the WHO age range or before birth', () => {
    expect(weightPercentile(baby(), weight(4, '2024-12-31'))).toBeNull()
    expect(weightPercentile(baby(), weight(20, '2031-01-01'))).toBeNull()
  })

  it('hides biologically implausible measurements instead of showing an extreme percentile', () => {
    expect(weightPercentile(baby(), weight(40, '2025-01-01'))).toBeNull()
    expect(heightPercentile(baby(), height(150, '2025-01-01'))).toBeNull()
  })
})
