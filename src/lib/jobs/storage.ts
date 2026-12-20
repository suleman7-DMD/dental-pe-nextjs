import {createClient} from '@supabase/supabase-js'
import {demand} from './contract'
import {statusPath,type Objects} from './journal'

export const buckets={production:'dental-employment-v1',preview:'dental-employment-preview-v1'} as const
export type Environment=keyof typeof buckets
export function storageClient() {
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL
  const key=process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
  demand(url && key,'storage')
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{
    fetch:(url,opts)=>fetch(url,{...opts,signal:AbortSignal.timeout(6500),cache:'no-store'}),
  }}).storage
}
const status=(error:unknown)=>Number((error as {statusCode?:string})?.statusCode)
export function privateStorage(name:Environment):Objects {
  const bucket=storageClient().from(buckets[name])
  const options={cacheControl:'0',upsert:false,contentType:'application/json'}
  return {
    async newest() {
      const {data,error}=await bucket.list('journal',{limit:1,sortBy:{column:'name',order:'desc'}})
      demand(!error && data,'storage')
      if(data.length===0) return 0
      demand(/^\d{12}\.json$/.test(data[0].name),'storage')
      return Number(data[0].name.slice(0,12))
    },
    async get(path) {
      const {data,error}=await bucket.download(path)
      if(error && status(error)===404) return null
      demand(!error && data,'storage')
      return new Uint8Array(await data.arrayBuffer())
    },
    async create(path,body) {
      const {error}=await bucket.upload(path,Buffer.from(body),path.endsWith('.gz')?{...options,contentType:'application/octet-stream'}:options)
      if(error && status(error)===409) return false
      demand(!error,'storage')
      return true
    },
    async status(body) {
      // Only the diagnostic polling hint is mutable. It never authorizes
      // a revision, selects the data to serve, or holds any applicant data.
      const {error}=await bucket.upload(statusPath,Buffer.from(body),{...options,upsert:true})
      demand(!error,'storage')
    },
  }
}
