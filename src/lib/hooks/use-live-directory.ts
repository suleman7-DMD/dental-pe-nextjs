'use client'
import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { DirectorySnapshot } from '@/lib/directory/live-directory'
import {checkGuideSnapshot} from '@/lib/opportunities/supply'

export const DIRECTORY_LIVE_KEY = ['directory-live-v3'] as const
// TanStack can retain a snapshot across views. Keep its ETag for the same lifetime.
const tags = new WeakMap<DirectorySnapshot, string>()
export function useLiveDirectory(includeNearby = false, withGuide = false) {
  const queryClient = useQueryClient()
  const key = [...DIRECTORY_LIVE_KEY, includeNearby ? withGuide?'atlas':'expanded' : 'watched']
  const [online, setOnline] = useState(true)
  const [now, setNow] = useState(() => Date.now())
  const query = useQuery<DirectorySnapshot>({
    queryKey: key,
    queryFn: async ({ signal }) => {
      const previous = queryClient.getQueryData<DirectorySnapshot>(key)
      const tag = previous && tags.get(previous)
      const response = await fetch('/api/directory-live' + (includeNearby ? withGuide?'?nearby=1&atlas=1':'?nearby=1' : ''), { cache:'no-store', signal,
        headers: tag ? { 'If-None-Match': tag } : undefined })
      if (response.status === 304 && previous && tag) {
        const refreshed = {...previous, fetchedAt: new Date().toISOString()}
        tags.set(refreshed, tag)
        return refreshed
      }
      if (!response.ok) throw new Error('Refresh unavailable')
      const data = await response.json() as DirectorySnapshot
      if(withGuide)checkGuideSnapshot(data)
      const etag = response.headers.get('ETag')
      if (etag) tags.set(data, etag)
      return data
    },
    staleTime: 10_000,
    structuralSharing: false,
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: 1,
  })
  useEffect(() => {
    const sync = () => { setOnline(navigator.onLine); setNow(Date.now()) }
    sync()
    window.addEventListener('online', sync)
    window.addEventListener('offline', sync)
    const clock = setInterval(sync, 15_000)
    // Poll the edition pointer with ETags. The browser should not subscribe
    // to raw change records that have not gone through the public projection.
    return () => {
      clearInterval(clock)
      window.removeEventListener('online', sync); window.removeEventListener('offline', sync)
    }
  }, [])
  return { ...query, stale: !online || query.isError || Boolean(query.data && now - query.dataUpdatedAt > 60_000) }
}
