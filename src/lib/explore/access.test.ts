import {describe,expect,it} from 'vitest'
import type {ProfileNote} from '../directory/profiles'
import type {Index} from '../opportunities/recommend'
import {access,mentions,postedWindows,scheduleFor,staffing} from './access'
import type {Dot} from './model'

function note(text:string,overrides:Partial<ProfileNote>={}):ProfileNote {
  return {kind:'hours',tags:[],text,scope:'office',link:'https://example.org/',date:'2026-12-15',...overrides}
}
const stated={scope:'office',kind:'documented'}
function office(notes:ProfileNote[],profile:object={},facts:Record<string,object>={},names=0):Dot {
  return {row:{office:{profile:{notes,...profile}},facts:new Map(Object.entries(facts)),names}} as unknown as Dot
}
const hours='Monday through Thursday from 8:30 am to 6 pm, Friday 9 am until 12 pm.'
describe('Documented capacity and access',()=>{
  it('decodes explicit day ranges, noon and full on-the-hour coverage',()=>{
    const windows=postedWindows(note(hours))
    expect(windows).toHaveLength(5)
    expect(windows.find(s=>s.day===3)).toEqual({day:3,from:510,to:1080})
    expect(windows.find(s=>s.day===4)).toEqual({day:4,from:540,to:720})
    const dot=office([note('Tuesday, Thursday and Friday 12 pm to 7:30 pm.')])
    const result=access([office([note(hours)]),dot],{options:[]} as unknown as Index)
    expect(result.byHour[0][1]).toEqual([])
    expect(result.byHour[0][2]).toHaveLength(1)
    expect(result.byHour[4][5]).toEqual([dot])
    expect(result.byHour[4][12]).toEqual([])
    expect(result.byHour[5].flat()).toEqual([])
  })
  it('excludes conflicting, inferred, qualified, impossible or multi-site schedules',()=>{
    for(const text of [
      'Monday 10 to 4 pm','Saturday 8 am to 1 pm every other week',hours+' Friday is closed.',
      'Monday 9 am to 5 pm, Monday 8 am to 1 pm','Monday 5 pm to 5 am','Friday through Tuesday 7 am to 5 pm',
      hours+' Saturday by appointment.',hours+' Lunch from 12 pm to 1 pm.',
    ]) expect(postedWindows(note(text)),text).toEqual([])
    expect(postedWindows(note(hours,{scope:'practice'}))).toEqual([])
    expect(postedWindows(note(hours,{method:'website'}))).toEqual([])
    expect(scheduleFor(office([note(hours),note('Monday 10 am to 6 pm.')]))).toBeUndefined()
  })
  it('distinguishes individual plan products, suppression, affiliations and office evidence',()=>{
    const option='abc',index={options:[{id:option,label:'Example product',group:'plan'}]} as unknown as Index
    const direct=office([],{}, {abc:stated,solo:stated},1)
    const listed=office([],{listings:[{}],dentists:['a','b']},{abc:{...stated,kind:'lead'}},4)
    const other=office([],{listings:[{}],dentists:['b','c']},{abc:{...stated,scope:'practice'}},2)
    const clash=office([],{paymentConflict:true,listings:[{}],dentists:['d']},{excluded_abc:stated},1)
    const dots=[direct,listed,other,clash]
    const report=access(dots,index)
    expect(report.products[0]).toMatchObject({total:3,direct:[direct],directory:[listed],excluded:[clash]})
    expect(report.conflict).toEqual([clash])
    expect(staffing(dots)).toMatchObject({total:3,different:[listed],linked:[listed,other],solo:[direct],
      one:[direct,clash],mid:[other],large:[listed]})
  })
  it('does not infer specialists from referral wording, procedures or network-level statements',()=>{
    const mixed=(s:string,scope:ProfileNote['scope']='office')=>office([note(s,{kind:'care',tags:['multispecialty'],scope})])
    const dot=mixed('Our orthodontist and endodontist work here.')
    expect(mentions([dot,mixed('We refer to an oral surgeon.'),mixed('No periodontist here.'),
      mixed('We have a prosthodontist.','practice'),mixed('Root canals are offered.')]))
      .toEqual([{label:'Endodontics',found:[dot]},{label:'Orthodontics',found:[dot]}])
  })
})
