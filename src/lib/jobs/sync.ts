import {demand, faultCode, Reject, type Fault} from './contract'
import type {Transport} from './github'
import type {Journal} from './journal'
import {apply, type Book, type Directory} from './ledger'
import type {Health} from './public'

const nonFatal=new Set<Fault>(['partial','rollback','catching_up'])
export function nextPoll(h:Health) {
  const delay=h.problem==='catching_up'?5:h.problem && !nonFatal.has(h.problem)?Math.min(300,45*2**Math.min(3,h.failures-1)):240
  return Date.parse(h.attemptedAt)+delay*1000
}
function problemOf(book:Book):Fault|null {
  return book.restoredFrom?'rollback':book.latest.run.completeness==='partial' || book.latest.withheld?'partial':null
}
export type SyncResult={book:Book; health:Health}
export async function synchronize(store:Journal,transport:Transport,directory:Directory,now=Date.now(),force=false):Promise<SyncResult> {
  let book:Book|null=null, health:Health|null=null
  try { [book,health]=await Promise.all([store.last(),store.health()]) }
  catch {throw new Reject('storage')}
  if(!force && health && now>=Date.parse(health.attemptedAt) && now<nextPoll(health)) {
    demand(book,health.problem ?? 'no_feed')
    return {book,health}
  }
  const started=Date.now()
  let head:string|null=null,problem:Fault|null=null
  const attempt=(fault:Fault|null):Health=>({
    head,attemptedAt:new Date(now).toISOString(),problem:fault,
    failures:fault && !nonFatal.has(fault)?1+(health?.failures ?? 0):0,
  })
  try {
    const commits=await transport.since(book?.cursor ?? null)
    head=commits.at(-1)?.commit ?? book?.cursor ?? null
    for(const [index,commit] of commits.entries()) {
      if(index>=12 || (index>0 && Date.now()-started>18_000)) { problem='catching_up';break }
      try {
        const pub=await transport.publication(commit,book?.latest.version ?? 1)
        demand(pub.commit===commit.commit && pub.committedAt===commit.committedAt,'upstream')
        const next=await apply(book,pub,directory,now)
        if(next===book) continue
        let written
        try {written=await store.append(next)} catch {throw new Reject('storage')}
        if(!written) {
          // Someone else committed this slot. Read the winner. Do not follow
          // our now-outdated predecessor or overwrite a concurrent rollback.
          const winner=await store.last()
          demand(winner && winner.sequence>=next.sequence,'storage')
          book=winner
          if(winner.cursor!==commit.commit || index<commits.length-1) problem='catching_up'
          break
        }
        book=next
      } catch(e) {
        const code=faultCode(e,'upstream')
        // A rejected publication can be superseded by a corrected one. A
        // transient transport failure might conceal a real day of history.
        if(index===commits.length-1 || ['upstream','no_feed','storage','future'].includes(code)) throw e
        await store.record({...attempt(code),head:commit.commit})
      }
    }
    if(book && !problem) problem=problemOf(book)
  } catch(e) {problem=faultCode(e,'upstream')}
  const checked=attempt(problem)
  try {await store.record(checked)} catch {checked.problem='storage'}
  demand(book,checked.problem ?? 'no_feed')
  return {book,health:checked}
}

// Operator-only. Restoring a prior view never reuses its revision or deletes
// later evidence. The next publication must name the restored predecessor.
export async function rollback(store:Journal,sequence:number,expectedHead:number,now=Date.now()) {
  const head=await store.last()
  demand(head && head.sequence===expectedHead && sequence<head.sequence,'order')
  const target=await store.read(sequence)
  const view:Book={
    ...target,sequence:head.sequence+1,highWater:head.highWater,newestResearch:head.newestResearch,
    cursor:head.cursor,restoredFrom:sequence,
  }
  demand(await store.append(view),'order')
  await store.record({attemptedAt:new Date(now).toISOString(),head:head.cursor,problem:'rollback',failures:0})
  return view
}
