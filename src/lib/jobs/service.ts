import {currentSnapshot,currentVersion} from '../directory/current'
import {demand,faultCode, Reject} from './contract'
import {github} from './github'
import {ImmutableJournal,MemoryObjects} from './journal'
import {compatibility,projection,type Directory} from './ledger'
import type {JobsData} from './public'
import {privateStorage} from './storage'
import {synchronize,type SyncResult} from './sync'

let journal:ImmutableJournal|undefined, inFlight:Promise<JobsData>|undefined
let last:SyncResult|undefined
let knownDirectory:{stamp:string; data:Directory}|undefined

async function readDirectory():Promise<Directory> {
  try {
    const version=await currentVersion()
    if(knownDirectory?.stamp===version.stamp) return knownDirectory.data
    const {visible,zips}=await currentSnapshot(version)
    knownDirectory={stamp:version.stamp,data:{visible,zips}}
    return knownDirectory.data
  } catch { throw new Reject('directory') }
}
function getJournal() {
  if(journal) return journal
  const env=process.env.VERCEL_ENV
  if(env==='production' || env==='preview') return journal=new ImmutableJournal(privateStorage(env))
  demand(process.env.VERCEL!=='1' || env==='development','storage')
  return journal=new ImmutableJournal(new MemoryObjects())
}
async function load():Promise<JobsData> {
  const directory=await readDirectory()
  let result
  try {
    result=await synchronize(getJournal(),github,directory)
    last=result
  } catch(e) {
    if(!last) throw e
    result={book:last.book,health:{...last.health,problem:faultCode(e,'storage'),attemptedAt:new Date().toISOString()}}
  }
  return projection(result.book,directory,result.health)
}
export function readJobs() {
  if(!inFlight) inFlight=load().finally(()=>{inFlight=undefined})
  return inFlight
}
export function pageOf(data:JobsData,page:number) {
  const rows=192,events=256
  const pages=Math.max(1,Math.ceil(data.listings.length/rows),Math.ceil(data.events.length/events))
  demand(Number.isSafeInteger(page) && page>=0 && page<pages,'order')
  return {...data,page,pages,listings:data.listings.slice(page*rows,(page+1)*rows),events:data.events.slice(page*events,(page+1)*events)}
}
export async function jobsResponse(view:'receipt'|'history'|'legacy',request?:Request) {
  const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
  try {
    const data=await readJobs()
    if(view==='receipt') return Response.json(data.receipt,{headers})
    if(view==='legacy') return Response.json(compatibility(data),{headers})
    const query=new URL(request!.url).searchParams
    if(query.has('sequence') && Number(query.get('sequence'))!==data.receipt.sequence) {
      return Response.json({error:'Refresh the results.'},{headers,status:409})
    }
    return Response.json(pageOf(data,Number(query.get('page')||0)),{headers})
  } catch(e) {
    const code=faultCode(e,'storage')
    return Response.json({error:'Daily job checks unavailable.',code},{headers,status:code==='order' && request?400:503})
  }
}
