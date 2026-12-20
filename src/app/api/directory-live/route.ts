import { gzipSync } from 'node:zlib'
import { createServerClient } from '@/lib/supabase/server'
import { currentSnapshot, currentVersion } from '@/lib/directory/current'
import { watchedSnapshot } from '@/lib/directory/edition'
import { removalSummary, type RemovalSummary } from '@/lib/directory/archive'

export const dynamic = 'force-dynamic'
export const revalidate = 0

async function history() {
  const db = createServerClient()
  const removed: RemovalSummary[] = []
  for (let from = 0; ; from += 500) {
    const {data, error} = await db.from('directory_web_checks').select('location_id,zip,reason,checked_at')
      .eq('effect','removed').order('location_id').range(from, from + 499)
    if (error || !data) throw new Error('Archive unavailable')
    removed.push(...data.map(removalSummary))
    if (data.length < 500) return Response.json({removed},{headers:{'Cache-Control':'no-store'}})
  }
}

export async function GET(request: Request) {
  try {
    if (new URL(request.url).searchParams.get('removed') === '1') return await history()
    const version = await currentVersion()
    const includeNearby = new URL(request.url).searchParams.get('nearby') === '1'
    const stamp = includeNearby ? version.stamp.replace(/"$/, '-expanded"') : version.stamp
    const headers = { ETag: stamp, 'Cache-Control': 'private, no-cache, must-revalidate', 'Vary': 'Accept-Encoding' }
    if (request.headers.get('if-none-match') === stamp) return new Response(null, { status: 304, headers })
    const snapshot = await currentSnapshot(version)
    const body = JSON.stringify(includeNearby ? snapshot : watchedSnapshot(snapshot))
    const gzip = (request.headers.get('accept-encoding') ?? '').split(',').some(encoding => {
      const [name,quality] = encoding.trim().split(/\s*;\s*q=/i)
      return name.toLowerCase() === 'gzip' && (quality === undefined || Number(quality) > 0)
    })
    return new Response(gzip ? new Uint8Array(gzipSync(body)) : body, {headers: {
      ...headers, 'Content-Type': 'application/json; charset=utf-8', ...(gzip ? {'Content-Encoding': 'gzip'} : {}),
    }})
  } catch {
    // Falling back to unreviewed address clusters here would reintroduce rejected locations.
    return Response.json({error: 'The office directory could not refresh. Your previous view is preserved.'},
      {status: 503, headers: {'Cache-Control': 'no-store'}})
  }
}
