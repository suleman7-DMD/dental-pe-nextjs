import {readFileSync} from 'node:fs'
import {timestamp,type Job,type V2} from './contract'
import type {Directory,Publication} from './ledger'
import type {Transport} from './github'
import type {DailyFeed} from '../directory/daily-jobs'
import {dayMs} from './public'

export function example<T>(name:string):T {
  return JSON.parse(readFileSync('public/jobs/examples/'+name+'.json','utf8'))
}
export const legacy=()=>example<DailyFeed>('snapshot.v1')
export const directory=()=>example<Directory>('directory')
export const initial=()=>example<V2>('snapshot.v2')
export const delta=()=>example<V2>('delta.v2')
export const start=Date.parse('2025-10-04T12:00:00Z')
export const now=start+60*dayMs
export const iso=(i:number)=>new Date(start+(i-1)*dayMs).toISOString().replace('.000Z','Z')
export const id=(i:number)=>'run-'+timestamp(Date.parse(iso(i)))
export const seq=(i:number)=>i.toString(16).padStart(40,'0')
export function observation(i:number,update:Partial<Job>={}):V2 {
  const v=i===1?initial():delta()
  const date=iso(i).slice(0,10)
  v.run={...v.run,id:id(i),researchAt:iso(i),publishedAt:iso(i),revision:i,
    previous:i===1?null:id(i-1),previousComparable:i===1?null:id(i-1)}
  const j=v.jobs[0]
  j.lastVerified=j.sources[0].checked=date
  if(i>2) j.change='unchanged'
  Object.assign(j,update)
  return v
}
export const pub=(i:number,body:unknown=observation(i)):Publication=>({
  commit:seq(i),committedAt:new Date(start+(i-1)*dayMs+3600000).toISOString().replace('.000Z','Z'),
  body:typeof body==='string'?body:JSON.stringify(body),
})
export function history(...items:Publication[]):Transport {
  return {
    async since(cursor) {
      return items.slice(cursor?items.findIndex(i=>i.commit===cursor)+1:0).map(({commit,committedAt})=>({commit,committedAt}))
    },
    async publication(item) {return items.find(i=>i.commit===item.commit)!},
  }
}
export const ok={attemptedAt:iso(1),problem:null,head:seq(1),failures:0}
