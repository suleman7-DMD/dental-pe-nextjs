import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { projectEdition, validateEdition, type Edition } from '@/lib/directory/edition'
import type { DirectoryWebCheck } from '@/lib/supabase/queries/directory-web-checks'
import { createServerClient } from '@/lib/supabase/server'

// Cache immutable bytes only. Every poll checks the live pointer and the latest
// recorded correction, so a server process cannot pin users to an old edition.
let cached: { revision: string; edition: Edition } | undefined
type DB = ReturnType<typeof createServerClient>
async function readEdition(db: DB, revision: string): Promise<Edition> {
  if (cached?.revision === revision) return cached.edition
  const {data, error} = await db.from('office_directory_editions')
    .select('payload').eq('edition', revision).single()
  if (error || !data) throw new Error('Office edition unavailable')
  const bytes = gunzipSync(Buffer.from(data.payload, 'base64'), { maxOutputLength: 16_000_000 })
  if (createHash('sha256').update(bytes).digest('hex') !== revision) throw new Error('Incomplete edition')
  const edition = JSON.parse(bytes.toString('utf8')) as Edition
  validateEdition(edition)
  cached = { revision, edition }
  return edition
}

async function changedChecks(db: DB, since: string, until: string) {
  const changes: DirectoryWebCheck[] = []
  for (let from = 0; ; from += 500) {
    const {data, error} = await db.from('directory_web_checks')
      .select('location_id,zip,effect,decision,reason,duplicate_of,gp_scope,observed,as_seen,signals,ties_by,evidence,note,checked_at,recorded_at')
      .gt('recorded_at', since).lte('recorded_at', until).order('location_id').range(from, from + 499)
    if (error || !data) throw new Error('Incomplete directory updates')
    changes.push(...data as DirectoryWebCheck[])
    if (data.length < 500) return changes
  }
}

export async function currentVersion() {
  const db = createServerClient()
  const [pointer, latest] = await Promise.all([
    db.from('office_directory_current').select('edition').eq('singleton', true).single(),
    db.from('directory_web_checks').select('recorded_at').order('recorded_at', {ascending: false}).limit(1).single(),
  ])
  const revision = pointer.data?.edition as string
  const recorded = latest.data?.recorded_at as string
  if (pointer.error || latest.error || !revision || !/^[a-f0-9]{64}$/.test(revision) || !recorded || !Number.isFinite(Date.parse(recorded))) throw new Error('Missing live revision')
  const fetchedAt = new Date().toISOString()
  const stamp = '"' + createHash('sha256').update(revision + ':' + recorded + ':4:' + fetchedAt.slice(0,10)).digest('hex') + '"'
  return {db, revision, recorded, stamp, fetchedAt}
}

export async function currentSnapshot({db, revision, recorded, fetchedAt}: Awaited<ReturnType<typeof currentVersion>>) {
  const edition = await readEdition(db, revision)
  const changes = Date.parse(recorded) > Date.parse(edition.checks.last)
    ? await changedChecks(db, edition.checks.last, recorded) : []
  return projectEdition(edition, revision, fetchedAt, changes)
}

/** Follow old saved links only through a confirmed one-location crosswalk.
 * A current removal or an unresolved building reaches the unlisted notice. */
export async function resolveOfficeLink(id:string) {
  const version = await currentVersion()
  const edition = await readEdition(version.db, version.revision)
  const current = edition.offices.find(o => o.id === id) ?? edition.offices.find(o => o.legacy === id)
  if (current && (await currentSnapshot(version)).visible.some(p => p.location_id === current.id)) {
    const nearby = edition.zips.some(z => z.zip === current.zip && z.nearby)
    return '/directory?office=' + encodeURIComponent(current.id) + (nearby ? '&nearby=1' : '')
  }
  return '/directory?unlisted=1'
}
