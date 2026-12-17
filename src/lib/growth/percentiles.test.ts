import { describe, expect, it } from 'vitest'
import type { Baby, HeadCircumferenceRecord } from '../../../shared/types.ts'
import { headCircumferencePercentile } from './percentiles.ts'

const baby = (sex: 'male' | 'female'): Baby => ({
  id: 'baby-1',
  name: 'Bebé',
  birthDate: '2026-01-01',
  zoneId: 'Europe/Madrid',
  sex,
  createdAt: 0,
  updatedAt: 0,
  serverSeq: 0,
})

const record = (headCircumferenceCm: number): HeadCircumferenceRecord => ({
  id: 'record-1',
  babyId: 'baby-1',
  headCircumferenceCm,
  recordedAt: Date.UTC(2026, 0, 1, 12),
  deviceId: 'test',
  serverSeq: 0,
})

describe('head circumference percentiles', () => {
  it('uses the WHO boys median at birth', () => {
    expect(headCircumferencePercentile(baby('male'), record(34.4618))).toBeCloseTo(50, 0)
  })

  it('uses the WHO girls median at birth', () => {
    expect(headCircumferencePercentile(baby('female'), record(33.8787))).toBeCloseTo(50, 0)
  })

  it('does not calculate a percentile when sex or birth date is missing', () => {
    const babyWithoutSex = baby('male')
    delete babyWithoutSex.sex
    const babyWithoutBirthDate = baby('male')
    delete babyWithoutBirthDate.birthDate

    expect(headCircumferencePercentile(babyWithoutSex, record(34.5))).toBeNull()
    expect(headCircumferencePercentile(babyWithoutBirthDate, record(34.5))).toBeNull()
  })
})
