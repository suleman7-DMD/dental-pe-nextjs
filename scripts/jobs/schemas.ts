import {mkdirSync,writeFileSync} from 'node:fs'
import {z} from 'zod'
import {officeBinding} from '../../src/lib/directory/daily-jobs'
import {v1Schema,v2Schema,packet,type Job,type V2} from '../../src/lib/jobs/contract'
import {publicId} from '../../src/lib/jobs/ledger'
import {site,safeExit} from './public'

function write(name:string,value:unknown) {
  writeFileSync('public/jobs/'+name+'.json',JSON.stringify(value,null,2)+'\n')
}
async function generate() {
  mkdirSync('public/jobs/examples',{recursive:true})
  for(const [version,schema] of [[1,v1Schema],[2,v2Schema]] as const) {
    const id='jobs.v'+version+'.schema'
    write(id,{$id:site+'/jobs/'+id+'.json',title:'Chicagoland Dental public jobs v'+version,
      description:'Public office observations only. Run the accompanying validator for source, identity, conflict, date and predecessor checks.',
      ...z.toJSONSchema(schema,{target:'draft-2020-12'})})
  }
  const office={location_id:'office-example-a',practice_name:'Fictional Example Dental',address:'123 Example Ave, Ste 301',
    city:'Example',state:'IL',zip:'00000',phone:null,website:'https://clinic.example.org/',proof:{grade:'direct'}}
  const neighbor={...office,location_id:'office-example-b',address:'123 Example Ave, Ste 302',practice_name:'Fictional Neighbor Dental'}
  write('examples/directory',{visible:[office,neighbor],zips:[{zip:'00000',city:'Example'}]})
  const binding=await officeBinding(office),day='2025-10-04',key='employer-job-0123456789abcdef'
  write('examples/snapshot.v1',packet({version:1,checkedAt:day+'T08:00:00-04:00',
    jobs:[{office:office.location_id,binding,source:'adp-123456',posted:null,timing:'unspecified',
      newGrads:false,schedule:'unspecified',advertised:null,change:'found'}]}))
  const job:Job={
    id:publicId(key),office:office.location_id,binding,identity:'verified_single_office',title:'associate',
    requisition:'EX-1234',employment:'employee',schedule:'full',days:['Mon','Tue','Wed','Thu'],shift:{from:'08:00',to:'17:00'},
    posted:'2025-09-28',firstSeen:day,lastVerified:day,lastChanged:null,status:'ad_visible',change:'found',
    timing:'unspecified',clinical:{mentorship:'offered'},compensation:{
      advertised:{min:140000,max:200000,unit:'year'},guarantee:{kind:'nonrecoverable',amount:700,unit:'day',duration:{value:90,unit:'days'}},
      variable:[{basis:'adjusted_production',percent:30}],labFees:'shared',benefits:['health','ce'],
    },
    sources:[{key,type:'employer_ad',reliability:'primary',current:true,checked:day,officeLink:'website'}],
  }
  const initial:V2={version:2,run:{id:'run-20251004T120000Z',revision:1,previous:null,previousComparable:null,
    researchAt:day+'T08:00:00-04:00',publishedAt:day+'T08:11:00-04:00',mode:'snapshot',completeness:'complete'},jobs:[job]}
  write('examples/snapshot.v2',packet(initial))
  const delta=structuredClone(initial), next='2025-10-05'
  delta.run={...initial.run,id:'run-20251005T120000Z',revision:2,previous:initial.run.id,previousComparable:initial.run.id,
    researchAt:next+'T08:00:00-04:00',publishedAt:next+'T08:11:00-04:00',mode:'delta'}
  const changed=delta.jobs[0]
  changed.newGrads='yes'
  changed.timing='class2027'
  changed.days=['Mon','Tue','Wed','Fri']
  changed.compensation!.guarantee!.amount=850
  changed.change='changed'
  changed.lastChanged=changed.lastVerified=changed.sources[0].checked=next
  write('examples/delta.v2',packet(delta))
}
generate().catch(safeExit)
