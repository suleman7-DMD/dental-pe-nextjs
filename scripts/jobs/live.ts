import {github} from '../../src/lib/jobs/github'
import {ImmutableJournal,MemoryObjects} from '../../src/lib/jobs/journal'
import {projection,compatibility} from '../../src/lib/jobs/ledger'
import {synchronize} from '../../src/lib/jobs/sync'
import {demand} from '../../src/lib/jobs/contract'
import {parseFeed} from '../../src/lib/directory/daily-jobs'
import {liveDirectory,safeExit} from './public'

// No uploads. A fresh in-memory v1 bootstrap audit, before the v2 migration.
async function audit() {
  const directory=await liveDirectory()
  const objects=new MemoryObjects()
  const {book,health}=await synchronize(new ImmutableJournal(objects),github,directory)
  const data=await projection(book,directory,health)
  const {version,run,submitted,matched,withheld,commit,committedAt,current}=data.receipt
  console.log({version,commit,committedAt,researchAt:run.researchAt,submitted,matched,withheld,current})
  demand(withheld===0 && submitted===matched,'identity')
  if(version===1) parseFeed(compatibility(data))
  for(const {ad} of data.listings) {
    const p=directory.visible.find(o=>o.location_id===ad.office)!
    if(/\bSloop Dental\b/i.test(p.practice_name!)) {
      demand(!ad.compensation,'conflict')
      console.log('Sloop Dental pay withheld')
    }
    if(/\bAffinity Smiles\b/i.test(p.practice_name!)) {
      demand(/5550 W Touhy Ave, Ste 303/i.test(p.address!) && p.city==='Skokie','identity')
      console.log('Affinity Smiles verified at suite 303')
    }
  }
  const reader=new ImmutableJournal(objects)
  demand((await reader.last())?.latest.sha256===book.latest.sha256,'storage')
  console.log('Fresh reader recovered in-memory acceptance')
}
audit().catch(safeExit)
