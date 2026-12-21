/** Public block reference points and a fixed OSM road edition. Run offline
 * after either edition changes. No practice, user or navigation data. */
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {gzipSync} from 'node:zlib'
import {roadNodes} from '../src/lib/maps/road-network'
import type {DemandDataset} from '../src/lib/maps/catchment'
import version from '../src/lib/explore/market-version.json'
import graph from '../data/routing/chicago.bin.json'

async function main() {
  const raw=await readFile('public/data/catchments/demand.json')
  if(createHash('sha256').update(raw).digest('hex')!==version.demand)throw Error('Build market context first.')
  const data=JSON.parse(raw.toString()) as DemandDataset
  const nodes=await roadNodes(data.anchors.map(([lon,lat])=>({lon,lat})))
  const body=Buffer.alloc(64+nodes.length*4)
  body.write(graph.sha256,0,32,'hex')
  body.write(version.demand,32,32,'hex')
  let linked=0
  for(const [i,v] of nodes.entries()) {
    if(v!==0xffffffff)linked++
    body.writeUInt32LE(v,64+i*4)
  }
  await writeFile('data/routing/blocks.bin.gz',gzipSync(body,{level:9}))
  console.log(linked,'of',nodes.length,'block anchors linked to a public road')
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
