import {demand,packet,decode} from '../../src/lib/jobs/contract'
import {github} from '../../src/lib/jobs/github'
import {digest} from '../../src/lib/jobs/ledger'
import type {Receipt} from '../../src/lib/jobs/public'
import {get,safeExit} from './public'

// Compare an immutable commit to the independent production receipt. A matching
// manual export cannot by itself prove that the scheduled task did the writing.
async function verify() {
  const [expected,after]=process.argv.slice(2)
  const [tip]=await github.since(null)
  if(expected) demand(expected===tip.commit,'order')
  const pub=await github.publication(tip,1)
  const input=packet(decode(pub.body))
  const researchAt=input.version===1?input.checkedAt:input.run.researchAt
  const receipt=await get<Receipt>('/api/daily-roles/receipt')
  console.log({head:tip.commit,committedAt:tip.committedAt,researchAt,acceptedCommit:receipt.commit,
    acceptedResearch:receipt.run.researchAt,revision:receipt.run.revision,acceptedAt:receipt.acceptedAt,
    submitted:receipt.submitted,matched:receipt.matched,withheld:receipt.withheld,counts:receipt.current,
    poll:receipt.health,stale:receipt.stale})
  demand(receipt.commit===tip.commit && receipt.sha256===digest(pub.body) && receipt.run.researchAt===researchAt,'gap')
  if(after) demand(Date.parse(researchAt)>Date.parse(after),'order')
  if(input.version===2) demand(receipt.run.id===input.run.id && receipt.run.revision===input.run.revision,'gap')
  demand(receipt.matched===input.jobs.length && !receipt.withheld && !receipt.hidden,'identity')
  demand(!receipt.health.problem,receipt.health.problem || 'upstream')
  demand(!receipt.stale,'order')
  console.log('Feed bytes, research timestamp, submission count and production acceptance agree.')
}
verify().catch(safeExit)
