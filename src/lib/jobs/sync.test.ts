import {afterEach,describe,expect,it,vi} from 'vitest'
import {ImmutableJournal,MemoryObjects} from './journal'
import {nextPoll,rollback,synchronize} from './sync'
import {github,raw,path} from './github'
import {apply,projection} from './ledger'
import {Reject} from './contract'
import {directory,history,now,pub,seq,observation,id,iso,legacy} from './test-support'

afterEach(()=>{vi.unstubAllGlobals()})
const dir=directory()
function setup() {
  const objects=new MemoryObjects()
  const store=new ImmutableJournal(objects)
  return {objects,store}
}

describe('durable, atomic reads on app use',()=>{
  it('bootstraps just the corrected head, then catches missed days in order',async()=>{
    const {store,objects}=setup()
    const old={...pub(1,'invalid draft'),commit:seq(55)}
    const {book}=await synchronize(store,history(old,pub(1)),dir,now)
    expect(book.sequence).toBe(1)
    const {book:b}=await synchronize(store,history(pub(1),pub(2),pub(3),pub(4)),dir,now,true)
    expect(b.sequence).toBe(4)
    expect(b.latest.run.id).toBe(id(4))
    expect(b.events.map(e=>e.kind)).toEqual(['updated','found'])
    const cold=new ImmutableJournal(objects)
    expect(await cold.read(1)).toEqual(book)
    expect(await cold.last()).toEqual(b)
    const dup={...pub(4),commit:seq(5)}
    const same=await synchronize(cold,history(pub(4),dup),dir,now,true)
    expect(same.book.sequence).toBe(4)
    expect(await objects.newest()).toBe(4)
  })
  it('has one winner across racing cold processes',async()=>{
    const {objects}=setup()
    const imports=await Promise.all(Array.from({length:5},()=>synchronize(new ImmutableJournal(objects),history(pub(1)),dir,now)))
    expect(imports.map(r=>r.book.latest.sha256)).toEqual(Array(5).fill(imports[0].book.latest.sha256))
    expect([...objects.files.keys()].filter(k=>k.startsWith('journal/'))).toHaveLength(1)
    expect(await new ImmutableJournal(objects).last()).toEqual(imports[0].book)
  })
  it('never exposes a partial write, and retries the same revision after a crash',async()=>{
    const {objects,store}=setup()
    const {book}=await synchronize(store,history(pub(1)),dir,now)
    const save=objects.create.bind(objects)
    objects.create=async (p,b)=>{
      if(p.startsWith('journal/')) throw Error('upload failed')
      return save(p,b)
    }
    const failed=await synchronize(store,history(pub(1),pub(2)),dir,now,true)
    expect(failed.health.problem).toBe('storage')
    const fresh=new ImmutableJournal(objects)
    expect(await fresh.last()).toEqual(book)
    objects.create=save
    const fixed=await synchronize(fresh,history(pub(1),pub(2)),dir,now,true)
    expect(fixed.book.sequence).toBe(2)
    expect(fixed.health.problem).toBeNull()
    const block=[...objects.files.keys()].find(k=>k.startsWith('blocks/'))!
    objects.files.set(block,Buffer.from('bad'))
    await expect(new ImmutableJournal(objects).read(1)).rejects.toThrow('storage')
  })
  it('keeps failures visible, drops private payloads and recovers after a correction',async()=>{
    const {store,objects}=setup()
    const {book}=await synchronize(store,history(pub(1)),dir,now)
    const wrong=observation(2)
    wrong.jobs[0].office='office-example-b'
    for(const [body,code] of [['incomplete','malformed'],[{...observation(2),private:'REJECT-ME'},'schema'],[wrong,'identity'],
      [{...observation(2),jobs:[],run:{...observation(2).run,completeness:'failed'}},'failed']] as const) {
      const result=await synchronize(store,history(pub(1),pub(2,body)),dir,now,true)
      expect(result.health.problem).toBe(code)
      expect(result.book).toEqual(book)
      expect((await projection(result.book,dir,result.health,now)).receipt.stale).toBe(true)
    }
    expect([...objects.files.values()].some(bytes=>Buffer.from(bytes).includes('REJECT-ME'))).toBe(false)
    const fixed=await synchronize(store,history(pub(1),pub(2,'bad'),pub(3,observation(2))),dir,now,true)
    expect(fixed.book.sequence).toBe(2)
    expect(fixed.book.latest.commit).toBe(seq(3))
    expect(fixed.health.problem).toBeNull()
  })
  it('backs off across instances and never jumps over a temporarily unreadable day',async()=>{
    const {store,objects}=setup()
    await synchronize(store,history(pub(1)),dir,now)
    const transport=history(pub(1),pub(2),pub(3))
    transport.publication=vi.fn(async ()=>{throw new Reject('upstream')})
    const result=await synchronize(store,transport,dir,now,true)
    expect(result.health.problem).toBe('upstream')
    expect(result.book.sequence).toBe(1)
    const retry=nextPoll(result.health)
    await synchronize(new ImmutableJournal(objects),transport,dir,retry-1)
    expect(transport.publication).toHaveBeenCalledTimes(1)
    const second=await synchronize(store,transport,dir,retry)
    expect(transport.publication).toHaveBeenCalledTimes(2)
    expect(nextPoll(second.health)-retry).toBeGreaterThan(retry-now)
    const repair=await synchronize(store,history(pub(1),pub(2),pub(3)),dir,nextPoll(second.health))
    expect(repair.book.sequence).toBe(3)
  })
  it('rolls back by appending a manifest and keeps the high-water mark',async()=>{
    const {store}=setup()
    await synchronize(store,history(pub(1)),dir,now)
    await synchronize(store,history(pub(1),pub(2)),dir,now,true)
    await expect(rollback(store,1,1,now)).rejects.toThrow('order')
    const undo=await rollback(store,1,2,now)
    expect(undo.latest.run.id).toBe(id(1))
    expect(undo.cursor).toBe(seq(2))
    expect(undo.highWater).toBe(2)
    expect((await store.read(2)).latest.run.id).toBe(id(2))
    expect((await synchronize(store,history(pub(1),pub(2)),dir,now,true)).health.problem).toBe('rollback')
    await expect(apply(undo,pub(2),dir,now)).rejects.toThrow('order')
    const correct=observation(3)
    correct.run.previous=correct.run.previousComparable=id(1)
    const {book}=await synchronize(store,history(pub(2),pub(3,correct)),dir,now,true)
    expect(book.sequence).toBe(4)
    expect(book.latest.run.id).toBe(id(3))
  })
})

describe('pinned, read-only GitHub transport',()=>{
  const meta=(i:number)=>({sha:seq(i),commit:{committer:{date:iso(i)}}})
  it('pins raw files to immutable commits and uses v1 only on an actual v2 404',async()=>{
    const f=vi.fn(async (url:string)=>url.includes('/commits?')?Response.json([meta(3),meta(2),meta(1)]):
      url.endsWith('v2.json')?new Response(null,{status:404}):Response.json(legacy()))
    vi.stubGlobal('fetch',f)
    const items=await github.since(seq(1))
    expect(items.map(i=>i.commit)).toEqual([seq(2),seq(3)])
    await github.publication(items[0],1)
    expect(f.mock.calls.slice(1).map(args=>args[0])).toEqual([2,1].map(n=>raw+seq(2)+'/'+path+'jobs.v'+n+'.json'))
    await expect(github.publication(items[0],2)).rejects.toThrow('no_feed')
    await expect(github.since(seq(9))).rejects.toThrow('replaced_history')
    await expect(github.publication({commit:'../bad',committedAt:iso(1)},1)).rejects.toThrow('upstream')
  })
  it('retries transient responses without accepting errors as missing data',async()=>{
    const f=vi.fn().mockResolvedValueOnce(new Response(null,{status:502})).mockResolvedValueOnce(Response.json(observation(1)))
    vi.stubGlobal('fetch',f)
    const first=await github.publication({commit:seq(1),committedAt:iso(1)},1)
    expect(JSON.parse(first.body).version).toBe(2)
    expect(f).toHaveBeenCalledTimes(2)
    f.mockResolvedValueOnce(new Response('denied',{status:403}))
    await expect(github.publication({commit:seq(1),committedAt:iso(1)},1)).rejects.toThrow('upstream')
    expect(f).toHaveBeenCalledTimes(3)
  })
})
