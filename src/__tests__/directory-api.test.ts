import { beforeEach, describe, expect, it, vi } from 'vitest'
import { gunzipSync, gzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { GET } from '@/app/api/directory-live/route'
import { removalSummary } from '@/lib/directory/archive'

const contact = {
  id:'office-1',name:'Example Office',zip:'60602',address:'10 State St',phone:'(312) 555-2020',city:'Chicago',
  grade:'reviewed',rule:'prior_check',sources:{review:'2026-12-01'},geo:null,
}
const edition = {
  schema:1,asOf:'2026-12-01',checks:{last:'2026-09-26T00:00:00Z',count:1},review:[],sources:{},previousRemoved:0,
  zips:[{zip:'60602',nearby:false,leads:0},{zip:'60169',nearby:true,leads:0}],
  offices:[contact,{...contact,id:'office-2',zip:'60169',city:'Hoffman Estates'}],
  summary:{total:2,watched:1,nearby:1,mapped:0,represented:2},market:{total:1,watched:1,mapped:0,represented:1},
}
const content = JSON.stringify(edition)
const id = createHash('sha256').update(content).digest('hex')
const state = {recorded:edition.checks.last, id, payload:gzipSync(content).toString('base64')}
const reads = vi.fn()
vi.mock('@/lib/supabase/server', () => ({
  createServerClient: () => ({from(table:string) {
    reads(table)
    return {
      select(){return this}, eq(){return this}, order(){return this}, limit(){return this},
      gt(){return this}, lte(){return this},
      async single(){return {data:{edition:state.id,payload:state.payload,recorded_at:state.recorded}}},
      async range(){return {data:[]}},
    }
  }}),
}))

function request(query='', headers:Record<string,string>={}) {
  return GET(new Request('https://tracker.org/api/directory-live' + query, {headers}))
}

describe('live projection endpoint', () => {
  beforeEach(() => {
    state.id=id
    state.recorded=edition.checks.last
    reads.mockClear()
  })
  it('rechecks the current pointer on every request but transfers office data only when changed', async () => {
    const first = await request()
    const tag = first.headers.get('etag')!
    expect((await first.json()).visible.map((r:{zip:string})=>r.zip)).toEqual(['60602'])
    reads.mockClear()
    const next = await request('',{'If-None-Match':tag})
    expect(next.status).toBe(304)
    expect(await next.text()).toBe('')
    expect(reads.mock.calls).toEqual([['office_directory_current'],['directory_web_checks']])
    state.recorded='2026-12-11T00:00:00Z'
    const latest=await request('',{'If-None-Match':tag})
    expect(latest.status).toBe(200)
    expect(latest.headers.get('etag')).not.toBe(tag)
  })
  it('keeps distinct ETags for opted-in ZIPs and delivers real gzip bytes', async () => {
    const tag = (await request()).headers.get('etag')!
    const nearby = await request('?nearby=1',{'If-None-Match':tag,'Accept-Encoding':'br, gzip'})
    expect(nearby.status).toBe(200)
    expect(nearby.headers.get('etag')).not.toBe(tag)
    expect(nearby.headers.get('content-encoding')).toBe('gzip')
    expect(JSON.parse(gunzipSync(await nearby.arrayBuffer()).toString()).visible).toHaveLength(2)
    expect((await request('?nearby=1',{'If-None-Match':nearby.headers.get('etag')!})).status).toBe(304)
    expect((await request('',{'Accept-Encoding':'br,gzip;q=0'})).headers.has('content-encoding')).toBe(false)
  })
  it('publishes the guide from the same revision with a separate cache identity',async()=>{
    const expanded=await request('?nearby=1')
    const guide=await request('?nearby=1&atlas=1',{'If-None-Match':expanded.headers.get('etag')!})
    expect(guide.status).toBe(200)
    const response=await guide.json()
    expect((await expanded.json()).guide).toBeUndefined()
    expect(response.guide.revision).toBe(response.edition.revision)
    expect(response.guide.latestCheckAt).toBe(response.latestCheckAt)
    expect(response.guide.areas['60602']).toMatchObject({mapped:0,listed:1,radius:{supply:0,missingPins:true}})
    expect(response.guide.areas['60169'].listed).toBe(1)
    expect((await request('?nearby=1&atlas=1',{'If-None-Match':guide.headers.get('etag')!})).status).toBe(304)
  })
  it('returns a retriable error on checksum failure instead of falling back to old listings', async () => {
    state.id='0'.repeat(64)
    const r = await request()
    expect(r.status).toBe(503)
    expect(await r.text()).not.toContain(contact.name)
    expect(r.headers.get('cache-control')).toBe('no-store')
  })
  it('hides residential names and addresses and all historical phone numbers', async () => {
    const old = {location_id:'prior',zip:'60602',checked_at:'2026-09-05',reason:'home_or_registration',
      as_seen:{name:'Sensitive name',phone:'Sensitive phone',address:'Sensitive address',website:'Sensitive URL'}}
    expect(JSON.stringify(removalSummary(old))).not.toContain('Sensitive')
    expect(removalSummary({...old, reason:'moved'}).phone).toBeNull()
    const archive = await request('?removed=1')
    expect(await archive.json()).toEqual({removed:[]})
    expect(reads.mock.calls).toEqual([['directory_web_checks']])
  })
})
