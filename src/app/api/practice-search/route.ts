import { NextRequest, NextResponse } from 'next/server'
import { displayName } from '@/lib/census/display-name'
import { currentSnapshot, currentVersion } from '@/lib/directory/current'
import { matches, searchText, tokens } from '@/lib/directory/explore'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get('q') ?? '').trim().slice(0,160)
  if (q.length < 2) return NextResponse.json({ results:[] })
  try {
    const {visible,zips} = await currentSnapshot(await currentVersion())
    const nearby = new Set(zips.filter(z => z.nearby).map(z => z.zip))
    const parts = tokens(q)
    const hits = parts.length ? visible.filter(p => matches(searchText(p), parts)) : []
    hits.sort((a,b) => displayName(a).localeCompare(displayName(b)))
    return NextResponse.json({results:hits.slice(0,20).map(p => ({
      locationId:p.location_id, name:displayName(p), address:p.address, city:p.city, zip:p.zip,
      nearby:nearby.has(p.zip ?? ''),
    }))}, {headers:{'Cache-Control':'no-store'}})
  } catch {
    return NextResponse.json({error:'Search unavailable'}, {status:503})
  }
}
