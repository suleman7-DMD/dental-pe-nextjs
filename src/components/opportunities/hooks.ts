'use client'

import {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import { useQueries } from '@tanstack/react-query'
import { KEY, initial, readPersonal, type Personal } from '@/lib/opportunities/storage'
import type { Index, Times } from '@/lib/opportunities/recommend'
import type { RoadScreen } from '@/lib/maps/commute'

export function usePersonal() {
  const [value, setValue] = useState(initial)
  const current = useRef(value)
  const [failed, error] = useState(false)
  const [loaded, ready] = useState(false)
  useEffect(() => {
    function load(e?: StorageEvent) {
      if (e?.key && e.key !== KEY) return
      try {
        current.current = readPersonal(localStorage.getItem(KEY))
        setValue(current.current)
        error(false)
      } catch { error(true) }
      ready(true)
    }
    load()
    window.addEventListener('storage', load)
    return () => window.removeEventListener('storage', load)
  }, [])
  const store = useCallback((patch: Partial<Personal>) => {
    const next = {...current.current, ...patch}
    current.current = next
    setValue(next)
    try { localStorage.setItem(KEY, JSON.stringify(next)); error(false) }
    catch { error(true) }
  }, [])
  return {value, store, failed, loaded}
}
export type Journal = ReturnType<typeof usePersonal>

export interface Screen {times?: Times; error?: string; date?: string; snap?: number; retry: () => void}
export type Screens = Record<string, Screen | undefined>
export function useDrives(index: Index, homes: string[], avoidTolls: boolean): Screens {
  const destinations = useMemo(() => {
    const pins = index.rows.filter(o => o.point)
    const hash = JSON.stringify(pins.map(o => o.point))
    return {pins, hash}
  }, [index])
  // Only the two public home ZIP anchors and public office points travel to
  // this endpoint. A new set of coordinates invalidates even a warm cache.
  const results = useQueries({queries:homes.map(zip => ({
    queryKey:['commute-screen-v1', zip, avoidTolls, destinations.hash],
    staleTime:Infinity, gcTime:30 * 60_000, retry:false,
    queryFn:async ({signal}: {signal: AbortSignal}) => {
      const response = await fetch('/api/commute-screen', {
        method:'POST', headers:{'Content-Type':'application/json'}, cache:'no-store',
        body:JSON.stringify({zip, avoidTolls, points:destinations.pins.map(row => row.point)}),
        signal:AbortSignal.any([signal, AbortSignal.timeout(32_000)]),
      })
      const data = await response.json() as RoadScreen & {error?:string}
      if (!response.ok || !Array.isArray(data.pairs) || data.pairs.length !== destinations.pins.length ||
        !data.pairs.every(p => p === null || (Array.isArray(p) && p.length === 3 &&
          p.slice(0, 2).every(s => s === null || (Number.isInteger(s) && s >= 0 && s <= 3600)) &&
          Number.isFinite(p[2])))) throw new Error(data.error || 'Incomplete route estimates.')
      return data
    },
  }))})
  const maps = useMemo(() => results.map(r => r.data ? new Map(destinations.pins.map((o,i) => [o.id, r.data!.pairs[i]])) : undefined),
    // A screen is ordered like the request, even when two offices share a pin.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [destinations, results[0]?.data, results[1]?.data])
  return Object.fromEntries(results.map((r,i) => [homes[i], {times:maps[i], date:r.data?.roadDate, snap:r.data?.homeSnap,
    error:r.isError ? 'Couldn’t calculate this drive. Try again, choose another ZIP or remove the limit.' : '',
    retry:() => void r.refetch()}]))
}
