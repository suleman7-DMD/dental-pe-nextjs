import {decode,demand,Reject} from './contract'
import type {Publication} from './ledger'

// Only these public, read-only endpoints. No caller-controlled ref, host, URL,
// query, credential, user preference, office ID or incoming header is forwarded.
const repo='suleman7-DMD/dental-pe-tracker'
const ref='directory-job-feed'
export const git='https://api.github.com/repos/'+repo
export const raw='https://raw.githubusercontent.com/'+repo+'/'
export const path='directory/feeds/'
export type Commit={commit:string; committedAt:string}
export type Transport={
  since:(cursor:string|null)=>Promise<Commit[]>
  publication:(item:Commit,min:1|2)=>Promise<Publication>
}
const sha=/^[0-9a-f]{40}$/
async function readBody(res:Response) {
  const max=4_000_000
  demand(res.body && Number(res.headers.get('content-length'))<=max,'oversize')
  const reader=res.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true})
  let bytes=0,body=''
  try {
    for(;;) {
      const {value,done}=await reader.read()
      if(done) return body+decoder.decode()
      bytes+=value.byteLength
      demand(bytes<=max,'oversize')
      body+=decoder.decode(value,{stream:true})
    }
  } finally { await reader.cancel().catch(()=>{}) }
}
async function get(url:string,optional=false):Promise<string|null> {
  for(let attempt=0;attempt<3;attempt++) {
    try {
      const res=await fetch(url,{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(4800),
        headers:{Accept:'application/json','User-Agent':'Chicagoland-Dental-Jobs'}})
      if(res.status===404 && optional) return null
      if(res.ok) return await readBody(res)
      if(res.status<500 && res.status!==408) throw new Reject(res.status===404?'no_feed':'upstream')
    } catch(e) {
      if(e instanceof Reject) throw e
    }
    if(attempt!==2) await new Promise(resolve=>setTimeout(resolve,200*(attempt+1)))
  }
  throw new Reject('upstream')
}

export const github:Transport={
  async since(cursor) {
    const changes:Commit[]=[]
    const seen=new Set<string>()
    for(let page=1;page<=12;page++) {
      const response=await get(git+'/commits?sha='+ref+'&path=directory%2Ffeeds&per_page=80&page='+page)
      let items
      try {items=JSON.parse(response!)} catch {throw new Reject('upstream')}
      demand(Array.isArray(items),'upstream')
      for(const item of items) {
        const commit=item?.sha,committedAt=item?.commit?.committer?.date
        demand(sha.test(commit) && typeof committedAt==='string' && Number.isFinite(Date.parse(committedAt)),'upstream')
        if(commit===cursor) return changes.reverse()
        if(!seen.has(commit)) changes.push({commit,committedAt})
        seen.add(commit)
        // Only bootstrap from the corrected tip. Never replay superseded
        // pre-installation exports, including same-run pay corrections.
        if(!cursor) return changes
      }
      if(items.length<80) break
    }
    throw new Reject(cursor?'replaced_history':'no_feed')
  },
  async publication(item,min) {
    demand(sha.test(item.commit),'upstream')
    const prefix=raw+item.commit+'/'+path+'jobs.v'
    const second=await get(prefix+'2.json',min===1)
    const body=second ?? await get(prefix+'1.json')
    demand(body,'no_feed')
    demand((decode(body) as {version?:number}|null)?.version===(second===null?1:2),'schema')
    return {...item,body}
  },
}
