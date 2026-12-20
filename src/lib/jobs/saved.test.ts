import {describe,expect,it} from 'vitest'
import {savedRoles,toggleRole} from '../directory/shortlist'

const a='job-'+'a'.repeat(24),b='job-'+'b'.repeat(24)
const empty=()=>({ids:new Set<string>(),stages:{},jobs:{}})
describe('local saved roles',()=>{
  it('saves both ads at one office independently and restores only public IDs',()=>{
    const one=toggleRole(empty(),'office',a)
    const both=toggleRole(one,'office',b)
    expect(both.ids.size).toBe(1)
    expect(both.jobs.office.ids).toEqual([a,b])
    expect(savedRoles(JSON.stringify({...both.jobs,other:{ids:[a]}}),both.ids)).toEqual(both.jobs)
    expect(savedRoles('{',both.ids)).toEqual({})
    expect(savedRoles(JSON.stringify({office:{ids:[a,a,'unrecognized'],auto:true,extra:1}}),both.ids)).toEqual(one.jobs)
    const other=toggleRole(both,'office',a)
    expect(other.jobs.office.ids).toEqual([b])
    expect(toggleRole(other,'office',b)).toEqual(empty())
  })
  it('preserves independent bookmarks and private stages after an ad is unsaved',()=>{
    const old={...empty(),ids:new Set(['office'])}
    expect(toggleRole(toggleRole(old,'office',a),'office',a)).toEqual(old)
    const contacted={...toggleRole(empty(),'office',a),stages:{office:'contacted' as const}}
    const after=toggleRole(contacted,'office',a)
    expect(after).toEqual({...old,stages:contacted.stages})
    expect(toggleRole(after,'office','invalid')).toBe(after)
  })
})
