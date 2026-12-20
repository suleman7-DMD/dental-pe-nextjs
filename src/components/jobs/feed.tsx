'use client'

import './jobs.css'
import {createContext,useContext,useEffect,useMemo,useState,type ReactNode} from 'react'
import {useQuery} from '@tanstack/react-query'
import type {LiveOffice} from '@/lib/directory/live-directory'
import {directOffice} from '@/lib/directory/daily-jobs'
import {hiring,linkedListings,liveStatus,overdue,type Activity,type JobsData,type Pair} from '@/lib/jobs/public'
import {reconcile,safeEvent} from '@/lib/jobs/corroboration'

type Page=JobsData & {page:number;pages:number}
async function fetchPage(signal:AbortSignal,query='') {
  const response=await fetch('/api/daily-roles/history'+query,{cache:'no-store',referrerPolicy:'no-referrer',
    signal:AbortSignal.any([signal,AbortSignal.timeout(30_000)])})
  if(!response.ok) throw new Error('Unavailable')
  const data=await response.json() as Page
  if(data.format!==1 || !Number.isInteger(data.pages) || data.pages<1 || !data.receipt?.run?.id ||
     !Array.isArray(data.listings) || !Array.isArray(data.events)) throw new Error('Incomplete check')
  return data
}
async function fetchJobs({signal}:{signal:AbortSignal}) {
  const data=await fetchPage(signal)
  for(let i=1;i<data.pages;i++) {
    const next=await fetchPage(signal,'?page='+i+'&sequence='+data.receipt.sequence)
    if(next.page!==i || next.receipt.sha256!==data.receipt.sha256 || next.pages!==data.pages) throw new Error('Check changed')
    data.listings.push(...next.listings)
    data.events.push(...next.events)
  }
  return data
}
const emptyOffices:LiveOffice[]=[]
function useFeed(offices:LiveOffice[]) {
  const {data,isError,isFetching,refetch}=useQuery({queryKey:['daily-job-history'],queryFn:fetchJobs,
    staleTime:60_000,refetchInterval:240_000,refetchOnWindowFocus:true,retry:1})
  const [now,tick]=useState(()=>Date.now())
  useEffect(()=>{
    const wake=()=>tick(Date.now())
    const timer=setInterval(wake,60_000)
    document.addEventListener('visibilitychange',wake)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',wake)}
  },[])
  const rows=data?.listings
  // Recheck contact fingerprints when the app's own polling swaps editions.
  // Unrelated directory changes must not unmount the open office or timeline.
  const relevant=useMemo(()=>{
    const ids=new Set(rows?.map(l=>l.ad.office))
    return offices.filter(o=>o.location_id && ids.has(o.location_id))
  },[offices,rows])
  const key=useMemo(()=>relevant.map(o=>[o.location_id,o.practice_name,o.address,o.city,o.state,o.zip,o.phone,o.website,
    directOffice(o),o.profile?.resources?.links.jobs,o.profile?.notes?.filter(n=>n.kind==='work')]),[relevant])
  const matches=useQuery({
    queryKey:['daily-job-bindings',data?.receipt.sequence,data?.receipt.sha256,key,rows?.map(l=>l.ad.conflicts)],
    queryFn:()=>linkedListings(rows!,relevant),enabled:!!rows && !!offices.length,staleTime:Infinity,retry:false,
  })
  const combined=useMemo(()=>{
    const pairs:Pair[]=(matches.data??[]).map(({listing,office})=>({listing:reconcile(listing,office),office}))
    const byOffice=new Map<string,Pair[]>()
    const byId=new Map(pairs.map(p=>[p.listing.ad.id,p]))
    for(const pair of pairs) {
      const id=pair.listing.ad.office
      const group=byOffice.get(id) ?? []
      group.push(pair)
      byOffice.set(id,group)
    }
    const events:Activity[]=[]
    for(const e of data?.events??[]) {
      const ad=byId.get(e.job)?.listing.ad
      if(ad && ad.binding===e.binding) events.push(safeEvent(e,ad))
    }
    return {pairs,events,byId,byOffice}
  },[matches.data,data?.events])
  const receipt=data?.receipt
  const error=isError || matches.isError
  const ready=!!matches.data
  const stale=!!receipt && (receipt.stale || overdue(receipt.run.researchAt,now))
  const mismatches=useMemo(()=>{
    if(!ready || !rows) return 0
    const available=new Set(relevant.map(o=>o.location_id))
    return rows.filter(l=>available.has(l.ad.office) && !combined.byId.has(l.ad.id)).length
  },[ready,rows,relevant,combined.byId])
  return {...combined,receipt,mismatches,now,stale,error,loading:!ready&&!error,ready,busy:isFetching,retry:()=>void refetch()}
}
type Feed=ReturnType<typeof useFeed>
const Context=createContext<Feed|null>(null)
export function JobsProvider({offices=emptyOffices,children}:{offices?:LiveOffice[];children:ReactNode}) {
  const value=useFeed(offices)
  return <Context.Provider value={value}>{children}</Context.Provider>
}
export function useJobs() {
  const data=useContext(Context)
  if(!data) throw Error('Missing public jobs provider')
  return data
}
export function useOfficeJobs(id?:string) {
  const {byOffice,now,events,ready,error,stale}=useJobs()
  const pairs=id?byOffice.get(id) || []:[]
  const current=pairs.filter(p=>hiring(p.listing,now) && !stale)
  const history=useMemo(()=>events.filter(e=>e.office===id),[events,id])
  return {pairs,current,history,ready,error,stale}
}
export function JobBadge({id,job}:{id:string;job?:string}) {
  const {pairs,current}=useOfficeJobs(id)
  if(!pairs.length) return null
  const active=current.map(p=>p.listing.ad).filter(a=>!job || a.id===job)
  const grade=active.some(a=>a.timing==='class2027')?'class':active.some(a=>a.newGrads==='yes')?'grads':'other'
  const confirmed=active.some(a=>a.status==='confirmed_open')
  const text=!active.length?(pairs.some(p=>liveStatus(p.listing.ad.status))?'Last known ad':'Hiring history'):
    confirmed?'Employer confirmed':grade==='class'?'Ad · Class of 2027':grade==='grads'?'Ad · New grads':active.length>1?active.length+' ads':'Dentist ad'
  return <span className="jc-badge" data-tone={active.length?grade:'past'}>{text}</span>
}
