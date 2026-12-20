import {readFileSync,statSync} from 'node:fs'
import {decode,demand,packet} from '../../src/lib/jobs/contract'
import {apply,digest,fromLegacy,type Book,type Directory} from '../../src/lib/jobs/ledger'
import {directoryIndex,sloop,type JobsData} from '../../src/lib/jobs/public'
import {get,liveDirectory,safeExit} from './public'

// Dry-run only. No POST, credentials, candidate content, IDs, path or error
// detail is sent anywhere. Online mode GETs two fixed public app resources.
function read(path:string) {
  demand(typeof path==='string' && path.endsWith('.json') && !/Chicagoland_Dentist_Search_State/i.test(path),'unsafe')
  demand(statSync(path).size<=4_000_000,'oversize')
  return new TextDecoder('utf-8',{fatal:true}).decode(readFileSync(path))
}
async function prior():Promise<Book> {
  type Page=JobsData & {page:number;pages:number}
  const data=await get<Page>('/api/daily-roles/history')
  const {receipt}=data
  for(let i=1;i<data.pages;i++) {
    const next=await get<Page>('/api/daily-roles/history?page='+i+'&sequence='+receipt.sequence)
    data.events.push(...next.events)
    data.listings.push(...next.listings)
  }
  const {sequence,highWater,newestResearch,lastComplete,restoredFrom}=receipt
  return {format:1,sequence,highWater,newestResearch,lastComplete,restoredFrom,cursor:receipt.commit,
    entries:data.listings.map(e=>({...e,keys:[...e.ad.sources,...data.events.filter(h=>h.job===e.ad.id).flatMap(h=>h.sources)].map(s=>s.key),
      requisitions:e.ad.requisition?[e.ad.office+'|'+e.ad.requisition]:[]})),events:data.events,latest:receipt}
}
async function run() {
  const [path,option]=process.argv.slice(2)
  demand(!option || option==='--example' || option==='--offline')
  const body=read(path),input=packet(decode(body)),sha256=digest(body)
  if(option==='--offline') {
    console.log('Structure and internal rules passed. Directory and predecessor unchecked. Do not publish yet.')
    return
  }
  let directory:Directory,previous:Book|null
  const publication={body,commit:'0'.repeat(40),committedAt:new Date().toISOString().replace(/\.\d+Z$/,'Z')}
  if(option==='--example') {
    directory=decode(read('public/jobs/examples/directory.json')) as Directory
    previous=input.version===2 && input.run.mode==='delta'?
      await apply(null,{...publication,body:read('public/jobs/examples/snapshot.v2.json')},directory):null
  } else {
    [directory,previous]=await Promise.all([liveDirectory(),prior()])
  }
  // Recheck even when an already accepted file is validated after a
  // directory update. Idempotence in the journal must not mask a stale suite.
  const lookup=directoryIndex(directory.visible)
  const ads=input.version===1?input.jobs.map(j=>fromLegacy(j,input.checkedAt.slice(0,10))):input.jobs
  for(const ad of ads) {
    const p=await lookup(ad)
    demand(p,'identity')
    if(sloop(p)) demand(!ad.compensation,'conflict')
    if(input.version===1) {
      if(ad.sources[0].key==='cds-sloop') demand(ad.schedule==='unspecified','conflict')
      if(ad.sources[0].key==='cds-flex') demand(!ad.compensation,'conflict')
    }
  }
  const book=await apply(previous,publication,directory)
  demand(book.latest.withheld===0,'identity')
  console.log({result:option==='--example'?'synthetic only':book===previous?'already accepted':'checks passed',
    version:input.version,rows:input.jobs.length,sha256})
}
run().catch(safeExit)
