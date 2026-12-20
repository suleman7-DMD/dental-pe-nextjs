// Server operators only. The app has no administrative route.
import {createClient} from '@supabase/supabase-js'
import {demand} from '../../src/lib/jobs/contract'
import {buckets,privateStorage,storageClient} from '../../src/lib/jobs/storage'
import {ImmutableJournal} from '../../src/lib/jobs/journal'
import {rollback,synchronize} from '../../src/lib/jobs/sync'
import {github} from '../../src/lib/jobs/github'
import {liveDirectory,safeExit} from './public'

async function run() {
  const [action,env,seq,expected]=process.argv.slice(2)
  demand(env==='production'||env==='preview')
  const bucket=buckets[env]
  const storage=storageClient()
  const first=await storage.getBucket(bucket)
  if(!first.data && action==='init') {
    const created=await storage.createBucket(bucket,{
      public:false,fileSizeLimit:4_000_000,allowedMimeTypes:['application/json','application/octet-stream'],
    })
    demand(!created.error,'storage')
  }
  const {data,error}=await storage.getBucket(bucket)
  demand(!error && data && data.public===false && data.id===bucket,'storage')
  const objects=privateStorage(env),store=new ImmutableJournal(objects)
  const last=await store.last()
  console.log('Private employment storage',env,'sequence',last?.sequence || 0)
  if(action==='init') return
  if(action==='refresh') {
    const {book,health}=await synchronize(store,github,await liveDirectory(),Date.now(),true)
    console.log({sequence:book.sequence,commit:book.latest.commit,counts:book.latest.counts,problem:health.problem})
    demand(!health.problem || health.problem==='partial',health.problem || 'storage')
    return
  }
  if(action==='rollback') {
    const view=await rollback(store,Number(seq),Number(expected))
    console.log('Restored',view.restoredFrom,'as',view.sequence,'revision floor',view.highWater)
    return
  }
  if(action==='check-conflict') {
    demand(env==='preview' && last && !await store.append(last),'storage')
    const check=await new ImmutableJournal(objects).last()
    demand(check && check.latest.sha256===last.latest.sha256 && check.sequence===last.sequence,'storage')
    console.log('Duplicate write refused. The prior receipt is unchanged.')
    return
  }
  demand(action==='inspect' && last,'storage')
  const check=seq?await store.read(Number(seq)):last
  const anon=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,{auth:{persistSession:false}}).storage.from(bucket)
  const listing=await anon.list('journal')
  const read=await anon.download('journal/'+String(check.sequence).padStart(12,'0')+'.json')
  demand(!listing.data?.length && read.error && !read.data,'unsafe')
  console.log('Anonymous list returned no rows and direct download was denied.')
  const {latest,sequence,highWater,restoredFrom}=check
  console.log({sequence,highWater,restoredFrom,latest,health:await store.health()})
}
run().catch(safeExit)
