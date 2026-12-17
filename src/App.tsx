import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
} from 'react-router-dom'
import { AppLayout } from './layout/AppLayout.tsx'
import { db, seedSizes } from './db/index.ts'
import { useBaby } from './hooks'
import {
  resolveStartup,
  type StartupDecision,
} from './sync/resolve-startup.ts'
import { Home } from './pages/Home/index.tsx'
import { Onboarding } from './pages/Onboarding/index.tsx'
import { Inventory } from './pages/Inventory/index.tsx'
import { SizeDetail } from './pages/SizeDetail/index.tsx'
import { RecordMultiple } from './pages/RecordMultiple/index.tsx'
import { History } from './pages/History/index.tsx'
import { Settings } from './pages/Settings/index.tsx'
import { Stats } from './pages/Stats/index.tsx'
import { Growth } from './pages/Growth/index.tsx'
import { UpdatePrompt } from './pwa/UpdatePrompt.tsx'
import { HttpSyncBackend } from './sync/http-backend.ts'
import { startSyncLoop } from './sync/scheduler.ts'
import { getDeviceId } from './sync/device-id.ts'
import { getSessionToken } from './auth/session.ts'
import { applyHouseholdSettings } from './lib/settings.ts'
import { apiRequest } from './auth/api.ts'
import { Login } from './pages/Login/index.tsx'
import { HouseholdEntry, type HouseholdEntryAction } from './pages/HouseholdEntry/index.tsx'
import { shouldUseCachedApp } from './lib/offline-startup.ts'

void seedSizes(db)

const createBackend = (sessionToken: string | null): HttpSyncBackend | null => {
  const url = import.meta.env.VITE_SYNC_URL
  return typeof url === 'string' && url !== '' && sessionToken !== null
    ? new HttpSyncBackend(url, sessionToken)
    : null
}

export const App = () => (
  <BrowserRouter>
    <UpdatePrompt />
    <AppRoutes />
  </BrowserRouter>
)

const AppRoutes = () => {
  const localBaby = useBaby()
  const [isOnline, setIsOnline] = useState(() => navigator.onLine)
  const [session, setSession] = useState<{ token: string; hasHousehold: boolean; householdChecked: boolean } | null>(() => {
    const token = getSessionToken()
    return token === null ? null : { token, hasHousehold: false, householdChecked: false }
  })
  const sessionToken = session?.token ?? null
  const backend = useMemo(() => createBackend(sessionToken), [sessionToken])
  const useCachedApp = shouldUseCachedApp(isOnline)
  const [startupReady, setStartupReady] = useState(false)
  const [startupDecision, setStartupDecision] = useState<StartupDecision | null>(null)
  const startupRunToken = useRef<string | null>(null)
  const handleLogin = useCallback((auth: { token: string; householdId: string | null }) => {
    setSession({ token: auth.token, hasHousehold: auth.householdId !== null, householdChecked: true })
  }, [])

  useEffect(() => {
    const handleOnline = (): void => {
      setIsOnline(true)
      setSession((current) => current === null
        ? null
        : { ...current, householdChecked: false })
    }
    const handleOffline = (): void => {
      setIsOnline(false)
    }
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  useEffect(() => {
    if (!isOnline || session === null || session.householdChecked) return
    let cancelled = false
    void apiRequest<{ user: { household_id: string | null }; invites: unknown[] }>('/household/status', {
      method: 'POST',
      body: '{}',
    }).then((result) => {
      if (!cancelled) {
        setSession((current) => current === null
          ? null
          : { ...current, hasHousehold: result.user.household_id !== null, householdChecked: true })
      }
    }).catch(() => {
      if (!cancelled) {
        setSession((current) => current === null
          ? null
          : { ...current, householdChecked: true })
      }
    })
    return () => { cancelled = true }
  }, [isOnline, session])

  useEffect(() => {
    if (
      !isOnline ||
      sessionToken === null ||
      localBaby === undefined ||
      backend === null ||
      session?.householdChecked !== true ||
      session.hasHousehold !== true ||
      startupRunToken.current === sessionToken
    ) {
      return
    }

    startupRunToken.current = sessionToken
    let cancelled = false
    void resolveStartup(localBaby, backend, getDeviceId()).then(async (decision) => {
      if (cancelled || decision === undefined) {
        if (!cancelled) setStartupReady(true)
        return
      }
      setStartupDecision(decision)
      if (decision.route === 'JOIN_RETRY') {
        if (!cancelled) setStartupReady(true)
        return
      }
      if (decision.route === 'ONBOARDING' && decision.remote === undefined) {
        await db.transaction('rw', [db.babies, db.movements, db.weights, db.heightRecords, db.headCircumferenceRecords, db.locations, db.treatments, db.doseRecords, db.appointments], async () => {
          await db.babies.clear()
          await db.movements.clear()
          await db.weights.clear()
          await db.heightRecords.clear()
          await db.headCircumferenceRecords.clear()
          await db.locations.clear()
          await db.treatments.clear()
          await db.doseRecords.clear()
          await db.appointments.clear()
        })
        if (!cancelled) setStartupReady(true)
        return
      }
      if (decision.remote === undefined) {
        if (!cancelled) setStartupReady(true)
        return
      }

      const { baby, movements, weights, heightRecords, headCircumferenceRecords, locations, settings, treatments, doseRecords, appointments } = decision.remote
      if (settings !== undefined) applyHouseholdSettings(settings)
      const currentLocalBaby = localBaby
      await db.transaction('rw', [db.babies, db.movements, db.weights, db.heightRecords, db.headCircumferenceRecords, db.locations, db.treatments, db.doseRecords, db.appointments], async () => {
        const localMovements = currentLocalBaby === null
          ? []
          : await db.movements.where('babyId').equals(currentLocalBaby.id).toArray()
        const localWeights = currentLocalBaby === null
          ? []
          : await db.weights.where('babyId').equals(currentLocalBaby.id).toArray()
        if (currentLocalBaby === null || baby.id !== currentLocalBaby.id) {
          await db.movements.clear()
          await db.weights.clear()
          await db.heightRecords.clear()
          await db.babies.clear()
          await db.locations.clear()
          await db.treatments.clear()
          await db.doseRecords.clear()
          await db.appointments.clear()
        } else {
          await db.movements.bulkDelete(localMovements.filter((row) => row.serverSeq > 0).map((row) => row.id))
          await db.weights.bulkDelete(localWeights.filter((row) => row.serverSeq > 0).map((row) => row.id))
          const localHeights = currentLocalBaby === null ? [] : await db.heightRecords.where('babyId').equals(currentLocalBaby.id).toArray()
          await db.heightRecords.bulkDelete(localHeights.filter((row) => row.serverSeq > 0).map((row) => row.id))
          const localHeadCircumferences = await db.headCircumferenceRecords.where('babyId').equals(currentLocalBaby.id).toArray()
          await db.headCircumferenceRecords.bulkDelete(localHeadCircumferences.filter((row) => row.serverSeq > 0).map((row) => row.id))
        }
        await db.babies.put(baby)
        await db.movements.bulkPut(movements)
        await db.weights.bulkPut(weights)
        await db.heightRecords.bulkPut(heightRecords)
        await db.headCircumferenceRecords.bulkPut(headCircumferenceRecords)
        await db.locations.bulkPut(locations)
        await db.treatments.bulkPut(treatments)
        await db.doseRecords.bulkPut(doseRecords)
        await db.appointments.bulkPut(appointments)
      })
      if (!cancelled) setStartupReady(true)
    }).catch(() => {
      if (!cancelled) setStartupReady(true)
    })

    return () => {
      cancelled = true
    }
  }, [backend, isOnline, localBaby, session?.hasHousehold, session?.householdChecked, sessionToken])

  if (sessionToken === null || session === null) {
    return <Login onLogin={handleLogin} />
  }

  const currentSession = session

  if (!useCachedApp && currentSession.householdChecked !== true) {
    return <main className='loading'>…</main>
  }

  if (!useCachedApp && localBaby !== undefined && backend !== null && currentSession.hasHousehold && !startupReady) {
    return <main className='loading'>…</main>
  }
  if (startupDecision?.route === 'JOIN_RETRY') {
    return (
      <main className='onboarding'>
        <p>No se han podido cargar los datos actuales de tu hogar.</p>
        {startupDecision.reason && <p className='muted small'>{startupDecision.reason}</p>}
        <button type='button' onClick={() => { window.location.reload() }}>Reintentar</button>
      </main>
    )
  }
  if (!localBaby) {
    const inviteMatch = window.location.pathname.match(/^\/invite\/([^/]+)$/)
    const inviteCode = inviteMatch?.[1]
    return inviteCode === undefined
      ? <FirstLaunch backend={backend} hasHousehold={currentSession.hasHousehold} />
      : <FirstLaunch backend={backend} inviteCode={inviteCode} hasHousehold={currentSession.hasHousehold} />
  }

  return (
    <>
      <SyncLoop backend={isOnline && currentSession.hasHousehold ? backend : null} />
      <Routes>
        <Route element={<AppLayout />}>
          <Route path='/' element={<Home baby={localBaby} />} />
          <Route path='/record' element={<RecordMultiple baby={localBaby} />} />
          <Route path='/inventory' element={<Inventory baby={localBaby} />} />
          <Route
            path='/inventory/:sizeId'
            element={<SizeDetail baby={localBaby} />}
          />
          <Route path='/history' element={<History baby={localBaby} />} />
          <Route path='/stats' element={<Stats />} />
          <Route path='/growth' element={<Growth baby={localBaby} />} />
          <Route path='/settings' element={<Settings />} />
          <Route path='*' element={<Navigate to='/' replace />} />
        </Route>
      </Routes>
    </>
  )
}

const SyncLoop = ({ backend }: { backend: HttpSyncBackend | null }) => {
  useEffect(() => {
    startSyncLoop(backend, getDeviceId())
  }, [backend])
  return null
}

const FirstLaunch = ({ backend, inviteCode, hasHousehold }: { backend: HttpSyncBackend | null; inviteCode?: string; hasHousehold: boolean }) => {
  const [entry, setEntry] = useState(!hasHousehold)
  const [entryAction, setEntryAction] = useState<HouseholdEntryAction | null>(null)
  const [decision, setDecision] = useState<StartupDecision | null>(null)
  const [retryCount, setRetryCount] = useState(0)
  const handleEntryDone = useCallback((action: HouseholdEntryAction): void => {
    setEntryAction(action)
    setEntry(false)
  }, [])

  useEffect(() => {
    if (entry || (!hasHousehold && entryAction !== 'JOIN')) return
    let cancelled = false
    void resolveStartup(null, backend, getDeviceId()).then((d) => {
      if (!cancelled) setDecision(d)
    })
    return () => {
      cancelled = true
    }
  }, [entry, entryAction, backend, retryCount, hasHousehold])

  useEffect(() => {
    if (decision?.route !== 'HOME' || !decision.remote) return
    const { baby, movements, weights, heightRecords, headCircumferenceRecords, locations, settings, treatments, doseRecords, appointments } = decision.remote
    if (settings !== undefined) applyHouseholdSettings(settings)
    void db.transaction('rw', [db.babies, db.movements, db.weights, db.heightRecords, db.headCircumferenceRecords, db.locations, db.treatments, db.doseRecords, db.appointments], async () => {
      await db.babies.put(baby)
      await db.movements.bulkPut(movements)
      await db.weights.bulkPut(weights)
      await db.heightRecords.bulkPut(heightRecords)
      await db.headCircumferenceRecords.bulkPut(headCircumferenceRecords)
      await db.locations.bulkPut(locations)
      await db.treatments.bulkPut(treatments)
      await db.doseRecords.bulkPut(doseRecords)
      await db.appointments.bulkPut(appointments)
    }).then(() => {
      window.location.reload()
    })
  }, [decision])

  if (entry) {
    return inviteCode === undefined
      ? <HouseholdEntry onDone={handleEntryDone} />
      : <HouseholdEntry inviteCode={inviteCode} onDone={handleEntryDone} />
  }

  if (entryAction === 'CREATE') {
    return <Onboarding />
  }

  if (decision === null) {
    return <main className='loading'>…</main>
  }

  if (decision.route === 'JOIN_RETRY') {
    return (
      <main className='onboarding'>
        <p>No se pudo comprobar si ya hay datos sincronizados.</p>
        {decision.reason && (
          <p className='muted small'>{decision.reason}</p>
        )}
        <button
          type='button'
          onClick={() => {
            setDecision(null)
            setRetryCount((value) => value + 1)
          }}
        >
          Reintentar
        </button>
      </main>
    )
  }

  return <Onboarding />
}
