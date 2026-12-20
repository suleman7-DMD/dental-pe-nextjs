import {mapIssue,type DirectorySnapshot} from '../directory/live-directory'
import {areas} from '../directory/markets'
import {getOfficeCoordinates} from '../utils/directory-visibility'
import {center,distanceMiles,populationCircle,radiusMiles} from './geography'

type OfficePoint={zip:string;point?:[number,number]}
export interface RadiusSupply {
  population:number; margin:number; coverage:number; supply:number; ratio?:number; missingPins?:boolean
}
type SupplyArea={listed:number;mapped:number;radius?:RadiusSupply}
export type GuideProjection={
  version:1; revision:string; latestCheckAt:string|null; areas:Record<string,SupplyArea>
}

function crosses(zip:string,anchor:[number,number]) {
  const b=areas[zip]?.bounds
  if(!b)return true
  const [x,y]=anchor
  return distanceMiles(anchor,[Math.max(b[0],Math.min(x,b[2])),Math.max(b[1],Math.min(y,b[3]))])<=radiusMiles
}

function measured(zip:string,supply:number,scope:Set<string>,missing:Set<string>):RadiusSupply|undefined {
  const point=center(zip),circle=populationCircle(zip)
  if(!point || !circle?.population)return
  const {population,margin,byZip}=circle
  const tracked=Object.entries(byZip).reduce((sum,[z,n])=>scope.has(z)?sum+n:sum,0)
  const coverage=Math.min(1,tracked/population)
  // Unlocated offices still count in their ZIP. Never turn them into a
  // shortage in a four-mile area that could contain their address.
  const missingPins=[...missing].some(z=>crosses(z,point))||undefined
  const enough=coverage>=.95 && population>=5000 && margin<=.2*population && supply>=10 && !missingPins
  return {population,margin,coverage,supply,missingPins,ratio:enough?Math.round(population/supply):undefined}
}

/** Shared by the server's full-directory response and the narrower job and
 * ownership scopes. Personal filters and map zoom never affect these totals. */
export function radiusFor(zip:string,offices:OfficePoint[],scope:Set<string>,missing:Set<string>) {
  const point=center(zip)
  if(!point || !populationCircle(zip))return
  let count=0
  for(const office of offices) {
    const q=office.point
    if(q && Math.abs(q[0]-point[0])<=radiusMiles/51.47 && distanceMiles(q,point)<=radiusMiles)count++
  }
  return measured(zip,count,scope,missing)
}

function roster(snapshot:DirectorySnapshot) {
  if(!Array.isArray(snapshot.visible)||!snapshot.visible.length||!Array.isArray(snapshot.zips)||!snapshot.zips.length)
    throw Error('Incomplete directory')
  const scope=new Set(snapshot.zips.map(z=>z.zip))
  if(scope.size!==snapshot.zips.length||[...scope].some(z=>!/^\d{5}$/.test(z)))throw Error('Invalid ZIP scope')
  const byZip:Record<string,SupplyArea>=Object.fromEntries([...scope].map(z=>[z,{listed:0,mapped:0}]))
  const ids=new Set<string>(),missing=new Set<string>()
  const points:OfficePoint[]=[]
  for(const p of snapshot.visible) {
    if(!p.location_id||ids.has(p.location_id)||!p.zip||!scope.has(p.zip)||p.web_check?.effect==='removed')
      throw Error('Invalid office in public directory')
    ids.add(p.location_id)
    const local=byZip[p.zip]
    local.listed++
    const xy=!mapIssue(p)&&getOfficeCoordinates(p)
    if(!xy){missing.add(p.zip);continue}
    local.mapped++
    points.push({zip:p.zip,point:[xy.lon,xy.lat]})
  }
  return {byZip,points,scope,missing}
}

export function guideProjection(snapshot:DirectorySnapshot):GuideProjection {
  const {byZip,points,scope,missing}=roster(snapshot)
  for(const zip of scope)byZip[zip].radius=radiusFor(zip,points,scope,missing)
  return {version:1,revision:snapshot.edition?.revision||'',latestCheckAt:snapshot.latestCheckAt,areas:byZip}
}

// Validate before replacing the last successful response in the query cache.
// Legacy snapshots without a guide can use the same local radius calculation.
export function checkGuideSnapshot(snapshot:DirectorySnapshot) {
  const {byZip,points,scope,missing}=roster(snapshot)
  const guide=snapshot.guide
  if(guide===undefined)return
  if(guide?.version!==1 || guide.revision!==(snapshot.edition?.revision||'') ||
    guide.latestCheckAt!==snapshot.latestCheckAt || Object.keys(guide.areas).length!==scope.size)
    throw Error('Mismatched directory and guide')
  for(const zip of scope) {
    const area=guide.areas[zip],r=area?.radius
    if(area?.listed!==byZip[zip].listed||area.mapped!==byZip[zip].mapped)throw Error('Incomplete area summary')
    if(r && (!Number.isSafeInteger(r.supply)||r.supply<0||r.supply>points.length))throw Error('Invalid nearby count')
    // Even a well-formed ratio can refer to the wrong set of coordinates.
    // Check this only for a new body. ETag hits reuse the validated snapshot.
    const expected=radiusFor(zip,points,scope,missing)
    if(!!expected!==!!r || expected && (expected.supply!==r?.supply || expected.population!==r.population || expected.margin!==r.margin ||
      expected.coverage!==r.coverage || expected.ratio!==r.ratio || expected.missingPins!==r.missingPins))
      throw Error('Invalid area comparison')
  }
}
