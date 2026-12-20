import { currentSnapshot, currentVersion } from '@/lib/directory/current'
export const dynamic = 'force-dynamic'

// The old feed exposed contact guesses, freeform notes and building-level
// assignments. Existing clients can still request anonymous ZIP totals.
export async function GET(request: Request) {
  const zip = new URL(request.url).searchParams.get('zip')
  if (!zip || !/^\d{5}$/.test(zip)) return Response.json({ error:'Choose a valid ZIP.' }, { status:400 })
  try {
    const data = await currentSnapshot(await currentVersion())
    const area = data.zips.find(z => z.zip === zip)
    if (!area) return Response.json({error:'Outside the directory.'},{status:404})
    return Response.json({ candidates:[], zip, offices:data.visible.filter(p => p.zip === zip).length,
      leads:area.leads, publishedAt:data.edition?.asOf }, {headers:{'Cache-Control':'no-store'}})
  } catch {
    return Response.json({ error:'Source evidence unavailable.' }, {status:503})
  }
}
