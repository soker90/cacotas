import type { DoseRecord, MedicalAppointment, Treatment } from '../../shared/health.ts'
import type {
  Baby,
  DiaperSize,
  HeightRecord,
  HeadCircumferenceRecord,
  Location,
  Movement,
  MovementType,
  UsageSource,
  WeightRecord,
} from '../../shared/types.ts'
import { db } from '../db/index.ts'

/** Full JSON export of every table (D-19) — the only safety net. */
export const exportJSON = async (): Promise<void> => {
  const backup = {
    version: 1,
    exportedAt: Date.now(),
    babies: await db.babies.toArray(),
    movements: await db.movements.toArray(),
    weights: await db.weights.toArray(),
    heightRecords: await db.heightRecords.toArray(),
    headCircumferenceRecords: await db.headCircumferenceRecords.toArray(),
    sizes: await db.sizes.toArray(),
    locations: await db.locations.toArray(),
    treatments: await db.treatments.toArray(),
    doseRecords: await db.doseRecords.toArray(),
    appointments: await db.appointments.toArray(),
  }

  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: 'application/json',
  })
  const url = URL.createObjectURL(blob)
  const date = new Date().toISOString().slice(0, 10)
  const a = document.createElement('a')
  a.href = url
  a.download = `cacotas-${date}.json`
  a.click()
  URL.revokeObjectURL(url)
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null
const isStr = (v: unknown): v is string => typeof v === 'string'
const isNum = (v: unknown): v is number => typeof v === 'number'

const TYPES: readonly MovementType[] = [
  'INITIAL',
  'PURCHASE',
  'USAGE',
  'ADJUSTMENT',
  'UNDO',
  'SIZE_CHANGE',
  'SIGNAL',
  'SNOOZE',
]
const SOURCES: readonly UsageSource[] = ['OWN_STOCK', 'EXTERNAL']

const parseLocation = (r: Record<string, unknown>): Location => ({
  id: isStr(r.id) ? r.id : '',
  name: isStr(r.name) ? r.name : '',
  reorderPoint: isNum(r.reorderPoint) ? r.reorderPoint : 0,
  createdAt: isNum(r.createdAt) ? r.createdAt : NaN,
  updatedAt: isNum(r.updatedAt) ? r.updatedAt : NaN,
  deviceId: isStr(r.deviceId) ? r.deviceId : '',
})

const parseMovement = (
  r: Record<string, unknown>
): Movement | null => {
  if (!TYPES.includes(r.type as MovementType)) return null
  if (
    r.usageSource !== undefined &&
    !SOURCES.includes(r.usageSource as UsageSource)
  ) { return null }

  return {
    id: isStr(r.id) ? r.id : '',
    babyId: isStr(r.babyId) ? r.babyId : '',
    sizeId: isNum(r.sizeId) ? r.sizeId : -1,
    ...(isStr(r.locationId) ? { locationId: r.locationId } : {}),
    type: r.type as MovementType,
    ...(isStr(r.usageSource)
      ? { usageSource: r.usageSource as UsageSource }
      : {}),
    quantity: isNum(r.quantity) ? r.quantity : -1,
    delta: isNum(r.delta) ? r.delta : NaN,
    ...(isStr(r.undoesMovementId) ? { undoesMovementId: r.undoesMovementId } : {}),
    ...(isStr(r.note) ? { note: r.note } : {}),
    occurredAt: isNum(r.occurredAt) ? r.occurredAt : NaN,
    recordedAt: isNum(r.recordedAt) ? r.recordedAt : NaN,
    deviceId: isStr(r.deviceId) ? r.deviceId : '',
    serverSeq: isNum(r.serverSeq) ? r.serverSeq : 0,
  }
}

const parseBaby = (r: Record<string, unknown>): Baby => {
  return {
    id: isStr(r.id) ? r.id : '',
    name: isStr(r.name) ? r.name : '',
    ...(isStr(r.birthDate) ? { birthDate: r.birthDate } : {}),
    zoneId: isStr(r.zoneId) ? r.zoneId : '',
    createdAt: isNum(r.createdAt) ? r.createdAt : NaN,
    updatedAt: isNum(r.updatedAt) ? r.updatedAt : NaN,
    serverSeq: isNum(r.serverSeq) ? r.serverSeq : 0,
  }
}

const parseWeight = (r: Record<string, unknown>): WeightRecord => {
  return {
    id: isStr(r.id) ? r.id : '',
    babyId: isStr(r.babyId) ? r.babyId : '',
    weightKg: isNum(r.weightKg) ? r.weightKg : NaN,
    recordedAt: isNum(r.recordedAt) ? r.recordedAt : NaN,
    deviceId: isStr(r.deviceId) ? r.deviceId : '',
    serverSeq: isNum(r.serverSeq) ? r.serverSeq : 0,
    revision: Number.isInteger(r.revision) && (r.revision as number) > 0 ? r.revision as number : 1,
    deleted: r.deleted === true,
  }
}

const parseHeight = (r: Record<string, unknown>): HeightRecord => ({
  id: isStr(r.id) ? r.id : '',
  babyId: isStr(r.babyId) ? r.babyId : '',
  heightCm: isNum(r.heightCm) ? r.heightCm : NaN,
  recordedAt: isNum(r.recordedAt) ? r.recordedAt : NaN,
  deviceId: isStr(r.deviceId) ? r.deviceId : '',
  serverSeq: isNum(r.serverSeq) ? r.serverSeq : 0,
  revision: Number.isInteger(r.revision) && (r.revision as number) > 0 ? r.revision as number : 1,
  deleted: r.deleted === true,
})

const parseHeadCircumference = (r: Record<string, unknown>): HeadCircumferenceRecord => ({
  id: isStr(r.id) ? r.id : '',
  babyId: isStr(r.babyId) ? r.babyId : '',
  headCircumferenceCm: isNum(r.headCircumferenceCm) ? r.headCircumferenceCm : NaN,
  recordedAt: isNum(r.recordedAt) ? r.recordedAt : NaN,
  deviceId: isStr(r.deviceId) ? r.deviceId : '',
  serverSeq: isNum(r.serverSeq) ? r.serverSeq : 0,
  revision: Number.isInteger(r.revision) && (r.revision as number) > 0 ? r.revision as number : 1,
  deleted: r.deleted === true,
})

const parseSize = (r: Record<string, unknown>): DiaperSize => {
  return {
    id: isNum(r.id) ? r.id : -1,
    name: isStr(r.name) ? r.name : '',
    ...(isNum(r.minWeightKg) ? { minWeightKg: r.minWeightKg } : {}),
    ...(isNum(r.maxWeightKg) ? { maxWeightKg: r.maxWeightKg } : {}),
  }
}

const parseRows = <T>(
  rows: unknown,
  parse: (r: Record<string, unknown>) => T
): T[] | null => {
  if (!Array.isArray(rows)) return null
  const out: T[] = []
  for (const row of rows) {
    if (!isRecord(row)) return null
    out.push(parse(row))
  }
  return out
}

/** Import replaces the whole local database with the file contents. */
export const importJSON = async (file: File): Promise<void> => {
  const text = await file.text()
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('El archivo no es JSON válido')
  }
  if (!isRecord(parsed)) throw new Error('Formato inesperado')

  const babies = parseRows(parsed.babies, parseBaby)
  const movements = parseRows(parsed.movements, parseMovement)
  const weights = parseRows(parsed.weights, parseWeight)
  const heightRecords = parsed.heightRecords === undefined ? [] : parseRows(parsed.heightRecords, parseHeight)
  const headCircumferenceRecords = parsed.headCircumferenceRecords === undefined ? [] : parseRows(parsed.headCircumferenceRecords, parseHeadCircumference)
  const sizes = parseRows(parsed.sizes, parseSize)
  const treatments = parsed.treatments === undefined ? [] : parseRows(parsed.treatments, (r) => r as unknown as Treatment)
  const doseRecords = parsed.doseRecords === undefined ? [] : parseRows(parsed.doseRecords, (r) => r as unknown as DoseRecord)
  const appointments = parsed.appointments === undefined ? [] : parseRows(parsed.appointments, (r) => r as unknown as MedicalAppointment)
  let locations: Location[] | null
  if (parsed.locations === undefined) {
    locations = babies?.map((baby) => ({
      id: `default:${baby.id}`,
      name: 'Casa',
      reorderPoint: 40,
      createdAt: baby.createdAt,
      updatedAt: Date.now(),
      deviceId: 'import',
    })) ?? []
  } else {
    locations = parseRows(parsed.locations, parseLocation)
  }
  if (
    !babies ||
    !movements ||
    !weights ||
    !heightRecords ||
    !headCircumferenceRecords ||
    !sizes ||
    !locations ||
    !treatments ||
    !doseRecords ||
    !appointments ||
    movements.some((m) => m === null)
  ) {
    throw new Error('El archivo no tiene el formato esperado')
  }
  const validMovements: Movement[] = movements
    .filter((m): m is Movement => m !== null)
    .map((m) =>
      m.locationId === undefined
        ? { ...m, locationId: `default:${m.babyId}` }
        : m
    )

  if (
    validMovements.some(
      (m) => m.quantity < 0 || m.sizeId < 0 || !Number.isFinite(m.delta)
    ) ||
    heightRecords.some((record) => !Number.isFinite(record.heightCm) || record.heightCm < 20 || record.heightCm > 150) ||
    headCircumferenceRecords.some((record) => !Number.isFinite(record.headCircumferenceCm) || record.headCircumferenceCm < 20 || record.headCircumferenceCm > 60)
  ) {
    throw new Error('El archivo contiene movimientos corruptos')
  }

  await db.transaction(
    'rw',
    [db.babies, db.movements, db.weights, db.heightRecords, db.headCircumferenceRecords, db.sizes, db.locations, db.treatments, db.doseRecords, db.appointments],
    async () => {
      await Promise.all([
        db.babies.clear(),
        db.movements.clear(),
        db.weights.clear(),
        db.heightRecords.clear(),
        db.headCircumferenceRecords.clear(),
        db.sizes.clear(),
        db.locations.clear(),
        db.treatments.clear(),
        db.doseRecords.clear(),
        db.appointments.clear(),
      ])
      await db.babies.bulkPut(babies)
      await db.movements.bulkPut(validMovements)
      await db.weights.bulkPut(weights)
      await db.heightRecords.bulkPut(heightRecords)
      await db.headCircumferenceRecords.bulkPut(headCircumferenceRecords)
      await db.sizes.bulkPut(sizes)
      await db.locations.bulkPut(locations)
      await db.treatments.bulkPut(treatments)
      await db.doseRecords.bulkPut(doseRecords)
      await db.appointments.bulkPut(appointments)
    }
  )
}
