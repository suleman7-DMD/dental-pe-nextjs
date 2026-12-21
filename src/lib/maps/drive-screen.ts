import type {RoadScreen} from './commute'

type Point=[number,number]
type Origin={zip:string}|{home:Point;minutes:number}
export async function screenRoads(origin:Origin,points:Point[],avoidTolls:boolean,signal:AbortSignal) {
  const response=await fetch('/api/commute-screen',{
    method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',referrerPolicy:'no-referrer',
    body:JSON.stringify({...origin,avoidTolls,points}),
    signal:AbortSignal.any([signal,AbortSignal.timeout(32_000)]),
  })
  const data=await response.json() as RoadScreen&{error?:string}
  if(!response.ok || !Array.isArray(data.pairs) || data.pairs.length!==points.length ||
    !Number.isFinite(data.homeSnap) || data.homeSnap<0 ||
    !data.pairs.every(p=>p===null || (Array.isArray(p)&&p.length===3&&
      p.slice(0,2).every(s=>s===null||(Number.isInteger(s)&&s>=0&&s<=3600))&&
      Number.isFinite(p[2])&&p[2]>=0)))throw new Error(data.error||'Incomplete route estimates.')
  return data
}
