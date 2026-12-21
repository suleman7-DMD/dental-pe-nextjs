import {describe,expect,it} from 'vitest'
import type {LiveOffice} from '../directory/live-directory'
import type {Ad,Pair} from '../jobs/public'
import {createIndex} from '../opportunities/recommend'
import {center} from '../opportunities/geography'
import {digest,directoryState,readBrief,roleState,type Snapshot} from './briefing'
import {emptyBook,readBook,visit,watch,type Watch} from './notebook'
import type {Point} from './model'

const day='2026-12-11',today='2026-12-12'
const pin=center('60108')!
const saved:Watch={site:{zip:'60108',point:pin},range:{unit:'mi',value:3},savedAt:day,title:'Review',note:'Tour again'}
function office(id:string,point:Point) {
  return {location_id:id,zip:'60108',city:'Bloomingdale',latitude:point[1],longitude:point[0],
    address:'100 Sample Ln',practice_name:'Sample '+id} as LiveOffice
}
const index=createIndex({zips:[{zip:'60108',city:'Bloomingdale'}],visible:[office('a',pin),office('b',[pin[0]-.1,pin[1]])]},true)
function job(ad:Partial<Ad>={}):Pair {
  return {listing:{observedAt:today+'T15:00:00Z',ad:{office:'a',binding:'one',id:'job',status:'ad_visible',title:'dentist',
    timing:'unspecified',lastVerified:day,schedule:'full',...ad}}} as Pair
}
function capture(pairs:Pair[]=[],date=day):Snapshot {
  return {date,version:1,directory:directoryState(index),ads:roleState(pairs,date)}
}
function compare(old:Snapshot,pairs:Pair[],current=capture(pairs,today),watches:Watch[]=[]) {
  return digest(old,current,index,pairs,new Set(['a']),[],watches,Date.parse(today+'T16:30:00Z'))
}

describe('Research history',()=>{
  it('counts distinct days instead of clicks and only stores public visit keys',()=>{
    const once=visit(emptyBook,'60108',day)
    const again=visit(visit(once,'60108',day,'a'),'60108',today,'a')
    expect(again).toEqual({watches:[],visits:[{zip:'60108',day:today,days:2,office:'a'}]})
    expect(visit(again,'60108',today,'a')).toBe(again)
    expect(visit(again,'invalid',today)).toBe(again)
  })
  it('keeps independent radii and explicit notes, ignores invalid pins and supports removal',()=>{
    const next:Watch={...saved,range:{unit:'mi',value:4}}
    const invalid={...saved,site:{point:[2.3,2],zip:'60108'}}
    const savedBook=watch(watch(emptyBook,saved),next)
    expect(readBook(JSON.stringify({watches:[invalid,...savedBook.watches,next]}))).toEqual(savedBook)
    expect(watch(savedBook,saved,true).watches).toEqual([next])
    expect(readBrief('corrupt')).toBeUndefined()
    expect(readBrief('{"version":1,"directory":{}}')).toBeUndefined()
    const snapshot=capture([job()])
    expect(readBrief(JSON.stringify(snapshot))).toEqual(snapshot)
  })
})

describe('Last reviewed edition',()=>{
  it('does not present routine rechecks as new or changed posts',()=>{
    expect(compare(capture([job()]),[job({lastVerified:today})])).toEqual([])
    expect(compare(capture(),[job()])[0].detail).toContain('Newly observed')
    expect(compare(capture(),[job()])[0].detail).toContain('Posting date unknown')
    expect(compare(capture(),[job({posted:day})])[0].detail).toContain('Newly observed')
    expect(compare(capture(),[job({posted:today})])[0].detail).toContain('Newly posted')
    expect(compare(capture([job()]),[job({binding:'two'})])[0].detail).toContain('Office link updated')
  })
  it('distinguishes edited terms, paths to equity and stale feeds',()=>{
    const prior=capture([job()])
    const delta=compare(prior,[job({schedule:'part',ownership:'partnership'})])
    expect(delta.map(n=>n.kind)).toEqual(['hiring','equity'])
    expect(delta[0].detail).toContain('Full-time → Part-time')
    expect(compare(prior,[],{...capture(),ads:undefined})).toEqual([])
    const late=job({ownership:'equity'})
    late.listing.observedAt='2026-10-01T15:00:00Z'
    const notes=compare(prior,[late])
    expect(notes.some(n=>n.kind==='equity')).toBe(false)
    expect(notes[0].detail).toContain('Recheck overdue')
    expect(compare(prior,[])[0].detail).toContain('absent')
    expect(compare(capture(),[job({ownership:'equity',conflicts:['ownership']})]).some(n=>n.kind==='equity')).toBe(false)
  })
  it('checks the exact watch boundary and reports moved or updated pins without claiming openings',()=>{
    const prior=capture()
    const next=capture([],today)
    next.directory.a.team=5
    next.directory.b.point=pin
    next.directory.b.support=true
    const [x,y]=pin
    const road:Watch={...saved,range:{unit:'min',value:10},boundary:{type:'Polygon',
      coordinates:[[[x-.01,y-.01],[x+.01,y-.01],[x+.01,y+.01],[x-.01,y+.01],[x-.01,y-.01]]]}}
    const items=compare(prior,[],next,[saved,road])
    expect(items[0].detail).toContain('unknown → 5')
    expect(items.filter(n=>n.kind==='area').map(n=>n.detail)).toEqual(Array(2).fill('1 → 2 offices. 1 added · 1 profile or ad change.'))
    expect(items.find(n=>n.kind==='area')?.ids).toEqual(['b','a'])
    expect(items.find(n=>n.kind==='market')?.title).toContain('DSO support')
  })
})
