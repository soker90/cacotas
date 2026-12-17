import type { DoseRecord, MedicalAppointment, Treatment } from '../../shared/health.ts'
import type { Baby, HeadCircumferenceRecord, HeightRecord, Location, Movement, UUID, WeightRecord } from '../../shared/types.ts'
import type { SyncBackend } from './backend.ts'
import type { SyncRequest, SyncResponse } from './types.ts'

/** In-memory backend that models the per-baby cursor contract. */
export class FakeSyncBackend implements SyncBackend {
  readonly movements = new Map<UUID, Movement>()
  readonly weights = new Map<UUID, WeightRecord>()
  readonly heightRecords = new Map<UUID, HeightRecord>()
  readonly headCircumferenceRecords = new Map<UUID, HeadCircumferenceRecord>()
  readonly treatments = new Map<UUID, Treatment>()
  readonly doseRecords = new Map<UUID, DoseRecord>()
  readonly appointments = new Map<UUID, MedicalAppointment>()
  baby: Baby | undefined
  locations = new Map<UUID, Location>()
  private readonly nextSeqByBaby = new Map<UUID, number>()

  private nextSeq (babyId: UUID): number {
    const next = this.nextSeqByBaby.get(babyId) ?? 1
    this.nextSeqByBaby.set(babyId, next + 1)
    return next
  }

  pushRemote (movement: Movement): void {
    this.movements.set(movement.id, { ...movement, serverSeq: this.nextSeq(movement.babyId) })
  }

  pushRemoteWeight (weight: WeightRecord): void {
    this.weights.set(weight.id, {
      ...weight,
      revision: weight.revision ?? 1,
      deleted: weight.deleted ?? false,
      serverSeq: this.nextSeq(weight.babyId),
    })
  }

  pushRemoteHeadCircumference (record: HeadCircumferenceRecord): void {
    this.headCircumferenceRecords.set(record.id, { ...record, serverSeq: this.nextSeq(record.babyId) })
  }

  pushRemoteHeight (height: HeightRecord): void {
    this.heightRecords.set(height.id, {
      ...height,
      revision: height.revision ?? 1,
      deleted: height.deleted ?? false,
      serverSeq: this.nextSeq(height.babyId),
    })
  }

  setBaby (baby: Baby | undefined): void {
    this.baby = baby
  }

  sync (req: SyncRequest): Promise<SyncResponse> {
    const accepted: UUID[] = []
    for (const location of req.locations ?? []) {
      const current = this.locations.get(location.id)
      if (current === undefined || location.updatedAt > current.updatedAt) this.locations.set(location.id, location)
    }
    for (const m of req.movements) {
      if (!this.movements.has(m.id)) {
        this.movements.set(m.id, { ...m, serverSeq: this.nextSeq(m.babyId) })
      }
      accepted.push(m.id)
    }
    for (const w of req.weights) {
      const current = this.weights.get(w.id)
      const revision = w.revision ?? 1
      if (current === undefined || revision > (current.revision ?? 1)) {
        this.weights.set(w.id, {
          ...w,
          revision,
          deleted: w.deleted ?? false,
          serverSeq: this.nextSeq(w.babyId),
        })
      }
      accepted.push(w.id)
    }
    for (const height of req.heightRecords ?? []) {
      const current = this.heightRecords.get(height.id)
      const revision = height.revision ?? 1
      if (current === undefined || revision > (current.revision ?? 1)) {
        this.heightRecords.set(height.id, {
          ...height,
          revision,
          deleted: height.deleted ?? false,
          serverSeq: this.nextSeq(height.babyId),
        })
      }
      accepted.push(height.id)
    }

    for (const record of req.headCircumferenceRecords ?? []) {
      const current = this.headCircumferenceRecords.get(record.id)
      const revision = record.revision ?? 1
      if (current === undefined || revision > (current.revision ?? 1)) {
        this.headCircumferenceRecords.set(record.id, { ...record, revision, deleted: record.deleted ?? false, serverSeq: this.nextSeq(record.babyId) })
      }
      accepted.push(record.id)
    }

    for (const treatment of req.treatments ?? []) {
      const current = this.treatments.get(treatment.id)
      if (current === undefined || treatment.updatedAt > current.updatedAt) {
        this.treatments.set(treatment.id, { ...treatment, serverSeq: 1 })
      }
      accepted.push(treatment.id)
    }
    for (const dose of req.doseRecords ?? []) {
      const current = this.doseRecords.get(dose.id)
      if (current === undefined || dose.revision > current.revision) {
        this.doseRecords.set(dose.id, { ...dose, serverSeq: 1 })
      }
      accepted.push(dose.id)
    }
    for (const appointment of req.appointments ?? []) {
      const current = this.appointments.get(appointment.id)
      if (current === undefined || appointment.updatedAt > current.updatedAt) {
        this.appointments.set(appointment.id, { ...appointment, serverSeq: 1 })
      }
      accepted.push(appointment.id)
    }

    const freshMovements = [...this.movements.values()]
      .filter((m) => m.serverSeq > (req.cursors[m.babyId] ?? 0))
      .sort((a, b) => a.serverSeq - b.serverSeq)
    const freshHeightRecords = [...this.heightRecords.values()]
      .filter((record) => record.serverSeq > (req.cursors[record.babyId] ?? 0))
      .sort((a, b) => a.serverSeq - b.serverSeq)
    const freshHeadCircumferenceRecords = [...this.headCircumferenceRecords.values()]
      .filter((record) => record.serverSeq > (req.cursors[record.babyId] ?? 0))
      .sort((a, b) => a.serverSeq - b.serverSeq)
    const freshWeights = [...this.weights.values()]
      .filter((w) => w.serverSeq > (req.cursors[w.babyId] ?? 0))
      .sort((a, b) => a.serverSeq - b.serverSeq)

    const babyIds = new Set([...freshMovements, ...freshWeights, ...freshHeightRecords, ...freshHeadCircumferenceRecords].map((row) => row.babyId))
    if (this.baby !== undefined) babyIds.add(this.baby.id)

    const page = <T extends { babyId: UUID; serverSeq: number }>(rows: T[]): T[] => rows.slice(0, 500)
    const movementPage = page(freshMovements)
    const weightPage = page(freshWeights)
    const heightPage = page(freshHeightRecords)
    const headCircumferencePage = page(freshHeadCircumferenceRecords)
    const cursors: Record<UUID, number> = { ...req.cursors }
    for (const row of [...movementPage, ...weightPage, ...heightPage, ...headCircumferencePage]) {
      cursors[row.babyId] = Math.max(cursors[row.babyId] ?? 0, row.serverSeq)
    }
    const hasMore: Record<UUID, boolean> = {}
    for (const babyId of babyIds) {
      hasMore[babyId] = freshMovements.some((m) => m.babyId === babyId && m.serverSeq > (cursors[babyId] ?? 0)) ||
        freshWeights.some((w) => w.babyId === babyId && w.serverSeq > (cursors[babyId] ?? 0)) ||
        freshHeightRecords.some((r) => r.babyId === babyId && r.serverSeq > (cursors[babyId] ?? 0)) ||
        freshHeadCircumferenceRecords.some((r) => r.babyId === babyId && r.serverSeq > (cursors[babyId] ?? 0))
    }

    return Promise.resolve({
      babies: this.baby === undefined ? [] : [this.baby],
      cursors,
      hasMore,
      movements: movementPage,
      weights: weightPage,
      heightRecords: heightPage,
      headCircumferenceRecords: headCircumferencePage,
      treatments: [...this.treatments.values()],
      doseRecords: [...this.doseRecords.values()],
      appointments: [...this.appointments.values()],
      locations: [...this.locations.values()],
      ...(this.baby !== undefined ? { baby: this.baby } : {}),
      accepted,
    })
  }
}
