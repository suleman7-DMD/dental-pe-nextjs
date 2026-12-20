import {describe,it,expect} from 'vitest'
import {z} from 'zod'
import {decode,packet,v1Schema,v2Schema} from './contract'
import {initial,legacy,now,start} from './test-support'
import {readFileSync} from 'node:fs'

describe('public scanner contract',()=>{
  it('keeps both published schemas in sync with the parsers',()=>{
    for(const [v,s] of [[1,v1Schema],[2,v2Schema]] as const) {
      const schema=JSON.parse(readFileSync('public/jobs/jobs.v'+v+'.schema.json','utf8'))
      expect(schema).toEqual(expect.objectContaining(z.toJSONSchema(s,{target:'draft-2020-12'})))
    }
  })
  it('accepts only public fields even when embedded in repeated details',()=>{
    for(const field of ['cv','notes','gmail','trackerId','sourcesRaw','contacts','email','actions','followups_due','private','workbook','rep','sales']) {
      const v=initial()
      for(const target of [v,v.run,v.jobs[0],v.jobs[0].clinical!,v.jobs[0].sources[0],v.jobs[0].compensation!.guarantee!]) {
        Object.assign(target,{[field]:'not public'})
        expect(()=>packet(v,now)).toThrow('schema')
        Reflect.deleteProperty(target,field)
      }
    }
  })
  it('rejects ambiguous JSON including escaped duplicates and unsafe keys',()=>{
    for(const raw of ['{"a": 1,"a": 2}','{"a":[{"k":0,"\\u006b":1}]}','{"__proto__":{}}','[}', ' '.repeat(4_000_001)]) {
      expect(()=>decode(raw)).toThrow()
    }
    expect(decode('{"x":["{]","a\\"a",{"x":1}]}')).toEqual({x:['{]','a"a',{x:1}]})
  })
  it('validates timestamps, calendar days, identity claims and ID contract',()=>{
    for(const props of [{firstSeen:'2025-02-29'},{posted:'2025-12-30'},{lastVerified:null},{identity:'multi_office'},
      {office:'name@example.org'},{office:'1234/555'},{binding:'f'.repeat(63)},{id:'private-action-01'},{requisition:'Personal name'},
      {change:'reopened'},{newGrads:true},{timing:'start_agreed'},{days:['Mon','Mon']}]) {
      const v=initial()
      Object.assign(v.jobs[0],props)
      expect(()=>packet(v,now)).toThrow()
    }
    expect(()=>packet(initial(),start-1000000)).toThrow('future')
    const v=initial()
    v.run.researchAt='2025-10-04T24:00:00-04:00'
    expect(()=>packet(v,now)).toThrow('schema')
    for(const office of ['office-lakeshore-east-dental-arts','lead-1bb3fec2fbdd185c','aH4','AbC-5','oc-98','ext-111','branch-A2','ahs-222']) {
      const f=legacy()
      f.jobs[0].office=office
      expect(packet(f,now)).toEqual(f)
    }
  })
  it('rejects arbitrary links, inconsistent or secondary evidence and unsupported pay',()=>{
    for(const key of ['https://example.org','indeed-invented','adp-1234567?x','ADP-555555','office-anything','djc-123456789']) {
      const v=initial()
      v.jobs[0].sources[0].key=key
      expect(()=>packet(v,now)).toThrow('schema')
    }
    for(const patch of [{key:'indeed-0123456789abcdef'},{current:false},{reliability:'secondary'},{officeLink:undefined},{checked:'2025-10-03'}]) {
      const v=initial()
      Object.assign(v.jobs[0].sources[0],patch)
      expect(()=>packet(v,now)).toThrow('source')
    }
    for(const conflicts of [['pay'],['schedule'],['mentorship'],['posted']]) {
      const v=initial()
      Object.assign(v.jobs[0],{conflicts})
      expect(()=>packet(v,now)).toThrow('conflict')
    }
    const v=initial()
    v.jobs[0].clinical!.mix={basis:'patients',medicaid:90,ppo:30}
    expect(()=>packet(v,now)).toThrow('source')
    delete v.jobs[0].clinical!.mix
    v.jobs[0].compensation!.advertised!.min=300000
    expect(()=>packet(v,now)).toThrow('schema')
  })
  it('requires primary, current public employer evidence for a confirmed opening or closure',()=>{
    for(const status of ['confirmed_closed','confirmed_open'] as const) {
      const v=initial()
      v.jobs[0].status=status
      expect(()=>packet(v,now)).toThrow('source')
      v.jobs[0].sources[0].type='employer_notice'
      expect(packet(v,now)).toEqual(v)
    }
  })
  it('requires proof of the new listing date for a repost, separately from original posting',()=>{
    const v=initial()
    v.jobs[0].change='reposted'
    expect(()=>packet(v,now)).toThrow('source')
    v.jobs[0].lastListed='2025-09-27'
    expect(()=>packet(v,now)).toThrow('order')
    v.jobs[0].lastListed='2025-10-04'
    v.jobs[0].posted=null
    expect(packet(v,now)).toEqual(v)
  })
})
