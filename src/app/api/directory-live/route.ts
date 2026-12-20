import { activeProfile } from '@/lib/directory/profiles'
import { gzipSync } from 'node:zlib'
import { createServerClient } from '@/lib/supabase/server'
import { currentSnapshot, currentVersion } from '@/lib/directory/current'
import { watchedSnapshot } from '@/lib/directory/edition'
import { removalSummary, type RemovalSummary } from '@/lib/directory/archive'
import {guideProjection} from '@/lib/opportunities/supply'

export const dynamic = 'force-dynamic'
export const revalidate = 0

// A publisher must be able to tell whether this deployment would silently
// discard a whole observation because of its source link. Test the real projection.
const probeDate = '2026-12-20'
const reference = 'https://www.indeed.com/viewjob?jk=0123456789abcdef'
const acceptsJobId = activeProfile({notes: [{kind:'history', scope:'office', tags:['history'],
  text:'Archived posting', link:reference, date:probeDate}]}, {}, probeDate)?.notes?.[0]?.link === reference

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
    const params = new URL(request.url).searchParams
    const includeNearby = params.get('nearby') === '1'
    const guide = includeNearby && params.get('atlas') === '1'
    const stamp = includeNearby ? version.stamp.replace(/"$/, guide?'-atlas-1"':'-expanded"') : version.stamp
    const headers = { 'X-Directory-Job-Key': acceptsJobId ? 'v1' : 'none', ETag: stamp, 'Cache-Control': 'private, no-cache, must-revalidate', 'Vary': 'Accept-Encoding' }
    if (request.headers.get('if-none-match') === stamp) return new Response(null, { status: 304, headers })
    const snapshot = await currentSnapshot(version)
    // Compute once, after all current corrections and removals. No second
    // lookup can race the edition pointer between offices and comparisons.
    const body = JSON.stringify(guide?{...snapshot,guide:guideProjection(snapshot)}:includeNearby?snapshot:watchedSnapshot(snapshot))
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
