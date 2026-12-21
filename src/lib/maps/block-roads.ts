import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import metadata from '../../../data/routing/chicago.bin.json'
import version from '../explore/market-version.json'

let cached:Promise<Uint32Array|undefined>|undefined

/** Only the public road IDs are cached. Require exact agreement with both
 * editions. A stale crosswalk must never shift a road to a different block. */
export async function blockRoads(demand:unknown) {
  if(demand!==version.demand)return
  cached??=readFile(join(process.cwd(),'data/routing/blocks.bin.gz')).then(bytes=>{
    const length=64+4*version.blocks
    const data=gunzipSync(bytes,{maxOutputLength:length})
    if(data.length!==length||data.toString('hex',0,32)!==metadata.sha256||data.toString('hex',32,64)!==version.demand)
      return
    const ids=new Uint32Array(version.blocks)
    for(let i=0;i<ids.length;i++) {
      const v=data.readUInt32LE(64+i*4)
      if(v!==0xffffffff&&v>=metadata.vertices)return
      ids[i]=v
    }
    return ids
  }).catch(()=>{cached=undefined;return undefined})
  return cached
}
