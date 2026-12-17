import Dexie, { type Table } from 'dexie'
import { DODOT_SIZES } from '../../shared/transition.ts'
import type {
  Baby,
  DiaperSize,
  HeightRecord,
  HeadCircumferenceRecord,
  Location,
  Movement,
  UUID,
  WeightRecord,
} from '../../shared/types.ts'
import type { DoseRecord, MedicalAppointment, Treatment } from '../../shared/health.ts'

const STORES = {
  movements:
    'id, babyId, occurredAt, serverSeq, undoesMovementId, ' +
    '[babyId+occurredAt], [babyId+type], [babyId+sizeId], [babyId+locationId]',
  babies: 'id',
  weights: 'id, babyId, recordedAt, serverSeq',
  heightRecords: 'id, babyId, recordedAt, serverSeq',
  headCircumferenceRecords: 'id, babyId, recordedAt, serverSeq',
  sizes: 'id',
  locations: 'id, updatedAt',
  treatments: 'id, babyId, status, updatedAt, serverSeq',
  doseRecords: 'id, babyId, treatmentId, scheduledAt, serverSeq',
  appointments: 'id, babyId, startsAt, status, updatedAt, serverSeq',
}

export class CacotasDB extends Dexie {
  movements!: Table<Movement, UUID>
  babies!: Table<Baby, UUID>
  weights!: Table<WeightRecord, UUID>
  heightRecords!: Table<HeightRecord, UUID>
  headCircumferenceRecords!: Table<HeadCircumferenceRecord, UUID>
  sizes!: Table<DiaperSize, number>
  locations!: Table<Location, UUID>
  treatments!: Table<Treatment, UUID>
  doseRecords!: Table<DoseRecord, UUID>
  appointments!: Table<MedicalAppointment, UUID>

  constructor (name = 'cacotas') {
    super(name)
    this.version(1).stores(STORES)
    // Issue #10: sizes gain dailyDiapers/typicalMonths and the seed table
    // grows to sizes 0-7 (§8.2). Upgrade per the issue snippet: re-sow the
    // manufacturer averages, keep user-edited weight ranges (never overwrite
    // a defined value), and insert size 7, missing from the v1 seeding.
    this.version(2)
      .stores(STORES)
      .upgrade(async (tx) => {
        const table = tx.table<DiaperSize, number>('sizes')
        const existing = await table.toArray()
        for (const seed of DODOT_SIZES) {
          const current = existing.find((s) => s.id === seed.id)
          if (current === undefined) {
            await table.add({ ...seed })
            continue
          }
          const patch: Record<string, unknown> = {
            dailyDiapers: seed.dailyDiapers,
            typicalMonths: seed.typicalMonths,
          }
          if (current.minWeightKg === undefined && seed.minWeightKg !== undefined) {
            patch.minWeightKg = seed.minWeightKg
          }
          if (current.maxWeightKg === undefined && seed.maxWeightKg !== undefined) {
            patch.maxWeightKg = seed.maxWeightKg
          }
          await table.update(current.id, patch)
        }
      })
    this.version(3)
      .stores(STORES)

      .upgrade(async (tx) => {
        const babies = await tx.table<Baby, UUID>('babies').toArray()
        const movements = tx.table<Movement, UUID>('movements')
        const locations = tx.table<Location, UUID>('locations')
        const babyIds = new Set(babies.map((baby) => baby.id))
        for (const movement of await movements.toArray()) babyIds.add(movement.babyId)
        for (const babyId of babyIds) {
          const baby = babies.find((item) => item.id === babyId)
          const oldMovements = await movements.where('babyId').equals(babyId).toArray()
          const createdAt = baby?.createdAt ?? oldMovements[0]?.occurredAt ?? Date.now()
          const location: Location = {
            id: `default:${babyId}`,
            name: 'Casa',
            reorderPoint: 40,
            createdAt,
            updatedAt: Date.now(),
            deviceId: 'migration',
          }
          await locations.put(location)
          for (const movement of oldMovements) {
            if (movement.locationId === undefined) {
              await movements.update(movement.id, { locationId: location.id })
            }
          }
        }
      })
    this.version(4).stores(STORES)
    this.version(5).stores(STORES)
    this.version(6).stores(STORES)
  }
}

/** Seed sizes 0-7 with the full Dodot data on first creation (§8.2). */
export const seedSizes = async (database: CacotasDB): Promise<void> => {
  const count = await database.sizes.count()
  if (count > 0) return
  await database.sizes.bulkPut(DODOT_SIZES.map((s) => ({ ...s })))
}

export const createTestDB = (name: string): CacotasDB => new CacotasDB(name)

export const db = new CacotasDB()
