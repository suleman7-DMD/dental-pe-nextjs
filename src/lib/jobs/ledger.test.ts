import {describe,it,expect} from 'vitest'
import {officeBinding} from '../directory/daily-jobs'
import {apply,compatibility,projection,publicId,type Book} from './ledger'
import {dayMs,hiring,overdue} from './public'
import {directory,legacy,initial,delta,observation,ok,now,pub,iso,id,start} from './test-support'
import type {Job,V2} from './contract'

const submit=(prior:Book|null,index=1,v:unknown=observation(index))=>apply(prior,pub(index,v),directory(),now)
const nextJob=(v:V2):Job=>{
  const other=structuredClone(v.jobs[0])
  const key='employer-job-ffffffffffffffff'
  other.id=publicId(key)
  other.requisition='EX-4321'
  other.sources[0].key=key
  other.change='posted'
  return other
}

describe('consecutive days at one office',()=>{
  it('records what changed and previous terms in human-readable units',async()=>{
    const a=await submit(null,1,initial()), b=await submit(a,2,delta())
    expect(a.entries[0].ad.compensation?.guarantee?.amount).toBe(700)
    expect(b.entries[0].ad.compensation?.guarantee?.amount).toBe(850)
    expect(b.events.map(e=>e.kind)).toEqual(['updated','found'])
    expect(b.events[0].changes).toEqual(expect.arrayContaining([
      {field:'Guarantee or draw',before:'Nonrecoverable guarantee · $700/day',after:'Nonrecoverable guarantee · $850/day'},
      {field:'Days',before:'Mon, Tue, Wed, Thu',after:'Mon, Tue, Wed, Fri'},
      {field:'New graduates',before:null,after:'Welcome'},
      {field:'Class of 2027',before:null,after:'Explicitly recruited'},
    ]))
    expect(b.events[0].improved).toBe(true)
    const c=await submit(b,3)
    expect(c.events).toEqual(b.events)
    const d=await submit(c,4,observation(4,{clinical:{mentorship:'on_site'},experienceMonths:6}))
    expect(d.events[0].changes).toEqual(expect.arrayContaining([
      {field:'Mentorship',before:'Offered',after:'On-site mentor'},{field:'Experience',before:null,after:'6 months'},
    ]))
  })
  it('separates missing, inaccessible, expired, restored, reposted, closed and reopened',async()=>{
    const v=initial()
    v.jobs.push(nextJob(v))
    const first=await submit(null,1,v)
    const missing=observation(2)
    missing.run.mode='snapshot'
    const gone=await submit(first,2,missing)
    expect(gone.latest.counts).toMatchObject({listed:1,missing:1,closed:0})
    expect(gone.entries[1].ad.lastVerified).toBe(v.jobs[1].lastVerified)
    const down=await submit(gone,3,observation(3,{status:'inaccessible',lastVerified:'2025-10-05',compensation:undefined}))
    expect(down.latest.counts).toMatchObject({inaccessible:1,closed:0})
    expect(down.events[0].changes).toEqual([{field:'Verification',before:'Ad seen',after:'Source unavailable'}])
    const old=await submit(down,4,observation(4,{status:'expired',lastVerified:null}))
    expect(old.latest.counts).toMatchObject({expired:1,closed:0})
    const up=await submit(old,5)
    expect(up.events[0].kind).toBe('restored')
    const ad=await submit(up,6,observation(6,{lastListed:iso(6).slice(0,10),change:'reposted'}))
    expect(ad.entries[0].ad.posted).toBe(up.entries[0].ad.posted)
    expect(ad.entries[0].reposts).toBe(1)
    expect(ad.entries[0].campaigns).toBe(1)
    const closed=observation(7,{status:'confirmed_closed'})
    closed.jobs[0].sources[0].type='employer_notice'
    const filled=await submit(ad,7,closed)
    expect(filled.latest.counts.closed).toBe(1)
    await expect(submit(filled,8)).rejects.toThrow('source')
    const open=observation(8,{status:'confirmed_open',change:'reopened'})
    open.jobs[0].sources[0].type='employer_notice'
    const back=await submit(filled,8,open)
    expect(back.entries[0].campaigns).toBe(2)
    expect(back.events.slice(0,6).map(e=>e.kind)).toEqual(['reopened','confirmed_closed','reposted','restored','expired','inaccessible'])
  })
  it('ignores omissions on partial runs or deltas and refuses abrupt truncation',async()=>{
    const v=initial()
    for(let i=2;i<=8;i++) {
      const job=nextJob(v), key='employer-job-'+String(i).repeat(16)
      job.id=publicId(key)
      job.sources[0].key=key
      job.requisition='EX-200'+i
      v.jobs.push(job)
    }
    const many=await submit(null,1,v)
    const few=observation(2)
    const some=await submit(many,2,few)
    expect(some.latest.counts.listed).toBe(8)
    expect(some.entries[3].observedAt).toEqual(many.entries[3].observedAt)
    expect(hiring(some.entries[3],start+dayMs*2)).toBe(false)
    few.run.mode='snapshot'
    await expect(submit(many,2,few)).rejects.toThrow('partial')
    few.run.completeness='partial'
    const partial=await submit(many,2,few)
    expect(partial.lastComplete?.id).toBe(many.latest.run.id)
    expect(partial.latest.counts.missing).toBe(0)
    const repair=observation(3)
    repair.run.previousComparable=id(1)
    expect((await submit(partial,3,repair)).lastComplete?.id).toBe(id(3))
  })
  it('does not count repeated flags or mistakenly call an older discovery a new posting',async()=>{
    const first=await submit(null,1,observation(1,{posted:'2024-09-28',change:'posted'}))
    expect(first.events[0].kind).toBe('found')
    const again=observation(2,{lastListed:'2025-10-05',posted:'2024-09-28',change:'reposted'})
    const repost=await submit(first,2,again)
    expect(repost.events[0].kind).toBe('reposted')
    const repeated=await submit(repost,3,observation(3,{lastListed:'2025-10-05',posted:'2024-09-28',change:'reposted'}))
    expect(repeated.events).toEqual(repost.events)
    expect(repeated.entries[0].reposts).toBe(1)
    const closed=observation(4,{status:'confirmed_closed'})
    closed.jobs[0].sources[0].type='employer_notice'
    const filled=await submit(repeated,4,closed)
    await expect(submit(filled,5,observation(5,{status:'expired'}))).rejects.toThrow('source')
    const reopen=async(b:Book,i:number)=>{
      const current=observation(i,{status:'confirmed_open',change:'reopened'})
      current.jobs[0].sources[0].type='employer_notice'
      return submit(b,i,current)
    }
    const opened=await reopen(filled,5),togetherNextDay=await reopen(opened,6)
    expect(togetherNextDay.entries[0].campaigns).toBe(2)
    expect(togetherNextDay.events).toEqual(opened.events)
  })
  it('treats a newer v1 listing date separately from the original date',async()=>{
    const v=legacy()
    v.jobs[0].posted='2025-09-23'
    const first=await submit(null,1,v)
    v.checkedAt=iso(2)
    Object.assign(v.jobs[0],{posted:'2025-10-05',change:'posted'})
    const second=await submit(first,2,v)
    expect(second.entries[0].ad).toMatchObject({posted:'2025-09-23',lastListed:'2025-10-05'})
    expect(second.events[0].kind).not.toBe('posted')
  })
  it('requires a monotonically advancing run, revision, predecessor and research date',async()=>{
    const a=await submit(null)
    expect(await submit(a)).toBe(a)
    const b=await submit(a,2)
    await expect(submit(b,1)).rejects.toThrow()
    await expect(submit(a,3)).rejects.toThrow('gap')
    for(const patch of [{previous:null},{previousComparable:null},{revision:1},{revision:4}]) {
      const v=observation(2)
      Object.assign(v.run,patch)
      await expect(submit(a,2,v)).rejects.toThrow()
    }
    const earlier=observation(1)
    Object.assign(earlier.run,{revision:2,previous:id(1),previousComparable:id(1)})
    await expect(submit(a,2,earlier)).rejects.toThrow('order')
    const failed=observation(2)
    failed.run.completeness='failed'
    failed.jobs=[]
    await expect(submit(a,2,failed)).rejects.toThrow('failed')
    await expect(submit(null,2)).rejects.toThrow('gap')
  })
})

describe('exact location and requisition identity',()=>{
  it('keeps different roles, consolidates multiple sources and refuses duplicates',async()=>{
    const v=initial()
    const another=nextJob(v)
    v.jobs[0].sources.push({key:'adp-654321',type:'employer_ad',reliability:'primary',current:true,checked:'2025-10-04'})
    v.jobs.push(another)
    const prior=await submit(null,1,v)
    expect(prior.latest.counts).toMatchObject({listed:2,offices:1})
    const u=observation(2)
    u.jobs[0].sources[0].key=another.sources[0].key
    await expect(submit(prior,2,u)).rejects.toThrow('duplicate')
    u.jobs[0].sources[0].key='adp-123457'
    u.jobs[0].requisition=another.requisition
    await expect(submit(prior,2,u)).rejects.toThrow('duplicate')
    for(const patch of [{id:v.jobs[0].id},{requisition:v.jobs[0].requisition},{sources:v.jobs[0].sources}]) {
      v.jobs[1]={...another,...patch}
      await expect(submit(null,1,v)).rejects.toThrow('duplicate')
    }
  })
  it('quarantines changed suites and suppresses history on a later directory correction',async()=>{
    const previous=await submit(null)
    for(const patch of [{address:'123 Example Ave, Ste 302'},{location_id:'office-other'},{proof:{grade:'reported'}},
      {practice_name:'Another brand'},{phone:'changed'},{profile:{notes:[{kind:'contact'}]}},{web_check:{effect:'needs_review'}}]) {
      const dir=directory()
      Object.assign(dir.visible[0],patch)
      await expect(apply(null,pub(1),dir,now)).rejects.toThrow('identity')
      const view=await projection(previous,dir,ok,now)
      expect(view.listings).toHaveLength(0)
      expect(view.events).toHaveLength(0)
      expect(view.receipt.hidden).toBe(1)
    }
    const shared=directory()
    const v=observation(2)
    v.jobs[0].office=shared.visible[1].location_id!
    await expect(submit(previous,2,v)).rejects.toThrow('identity')
    v.jobs[0].binding=await officeBinding(shared.visible[1])
    await expect(submit(previous,2,v)).rejects.toThrow('identity')
    shared.visible.push(shared.visible[0])
    await expect(apply(null,pub(1),shared,now)).rejects.toThrow('identity')
  })
  it('never publishes Sloop pay, including v1 history and the compatibility view',async()=>{
    const dir=directory()
    dir.visible[0].practice_name='Sloop Dental'
    const f=legacy(),j=f.jobs[0]
    j.source='cds-sloop'
    j.binding=await officeBinding(dir.visible[0])
    j.advertised=[550,700,'day']
    j.schedule='full'
    const view=await projection(await apply(null,pub(1,f),dir,now),dir,ok,now)
    expect(view.listings[0].ad.compensation).toBeUndefined()
    expect(view.events[0].changes.find(s=>s.field==='Advertised pay')).toBeUndefined()
    expect(compatibility(view).jobs[0].advertised).toBeNull()
    expect(compatibility(view).jobs[0].schedule).toBe('unspecified')
  })
  it('retains other fresh checks if a legacy source substitutes a freshly hashed suite',async()=>{
    const v=legacy(),dir=directory(),other=dir.visible[1]
    v.jobs.push({...v.jobs[0],source:'adp-123457',office:other.location_id!,binding:await officeBinding(other)})
    const original=await submit(null,1,v)
    v.checkedAt=iso(2)
    dir.visible[0].address='123 Example Ave, Ste 303'
    v.jobs[0].binding=await officeBinding(dir.visible[0])
    const book=await apply(original,pub(2,v),dir,now)
    expect(book.latest).toMatchObject({withheld:1,matched:1})
    expect(book.lastComplete).toEqual(original.latest.run)
    const view=await projection(book,dir,ok,now)
    expect(view.receipt.hidden).toBe(1)
    expect(view.listings.map(l=>l.ad.office)).toEqual([other.location_id])
  })
  it('migrates the same v1 identity to v2 and keeps legacy unknowns unknown',async()=>{
    const f=legacy(), a=await submit(null,1,f)
    expect(a.entries[0].ad.newGrads).toBeUndefined()
    expect(a.entries[0].ad.firstSeen).toBeNull()
    expect(compatibility(await projection(a,directory(),ok,now))).toEqual(f)
    const v=observation(2)
    v.run.previous=v.run.previousComparable=a.latest.run.id
    v.jobs[0].id=publicId(f.jobs[0].source)
    v.jobs[0].sources[0].key=f.jobs[0].source
    const b=await submit(a,2,v)
    expect(b.entries.length).toBe(1)
    f.checkedAt=iso(3)
    await expect(submit(b,3,f)).rejects.toThrow('order')
  })
  it('marks research overdue after the next scan grace period in Eastern time',()=>{
    expect(overdue('2025-10-04T08:00:00-04:00',Date.parse('2025-10-05T09:59:00-04:00'))).toBe(false)
    expect(overdue('2025-10-04T08:00:00-04:00',Date.parse('2025-10-05T10:00:00-04:00'))).toBe(true)
    expect(overdue('2025-11-01T08:00:00-04:00',Date.parse('2025-11-02T10:01:00-05:00'))).toBe(true)
  })
})
