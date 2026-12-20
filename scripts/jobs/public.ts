import type {Directory} from '../../src/lib/jobs/ledger'
import {demand,faultCode} from '../../src/lib/jobs/contract'
export const site='https://dental-pe-nextjs.vercel.app'
export async function get<T>(path:string):Promise<T> {
  const response=await fetch(site+path,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)})
  demand(response.ok,'upstream')
  return await response.json() as T
}
export async function liveDirectory() {
  const data=await get<Directory>('/api/directory-live?nearby=1')
  demand(Array.isArray(data.visible) && data.visible.length && Array.isArray(data.zips),'directory')
  return data
}
export function safeExit(e:unknown) {
  console.error('Job check stopped — '+faultCode(e,'upstream')+'. Input omitted.')
  process.exitCode=1
}
