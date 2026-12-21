import {describe,expect,it} from 'vitest'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import streets from './streets-version.json'
import {addressQuery,coordinateSite,streetSites,partition,pinDisagreement,type Partition} from './locate'

const read=(i:number)=>gunzipSync(readFileSync('public/data/streets-2025/'+i+'.gz'))

describe('Local pin search',()=>{
  it('keeps longitude and latitude in the correct order and rejects invalid pairs',()=>{
    for(const input of ['(41.641101, -88.122955)','-88.122955 41.641101','41.641101°,-88.122955°'])
      expect(coordinateSite(input)?.point).toEqual([-88.122955,41.641101])
    for(const input of ['122, 87','42,-75','60657','41N 88W','NaN, 42','41,-88?x'])expect(coordinateSite(input)).toBeUndefined()
  })
  it('interpolates bent and descending ranges and keeps ambiguous streets separate',()=>{
    const shard:Partition={'60606':{
      'N Example St':[[200,100,2,0,0,0,100,100,0]],
      'S Example St':[[110,190,2,0,100,0,-200]],
    }}
    const lookup=(s:string)=>streetSites(addressQuery(s,'Chicago'),shard)
    const matches=lookup('150 Example St 60606')
    expect(matches.map(m=>m.label)).toEqual(['150 N Example St','150 S Example St'])
    const result=lookup('150 North Example Street, Suite 100, Chicago, IL 60606')
    expect(result).toHaveLength(1)
    expect(result[0].point[1]).toBeCloseTo(42.000873,5)
    expect(result[0].street).toBe(true)
    expect(lookup('150 N Example St Chicago IL 60606')).toEqual(result)
    for(const q of ['151 Example St 60606','95 Example St 60606','150 E Example St 60606','150 N Example St','150 N Example St 60605'])
      expect(lookup(q)).toEqual([])
  })
  it('handles ordinary and suburban grid addresses in the pinned public street edition',()=>{
    const lookup=(q:string)=>{
      const key=addressQuery(q)!
      return streetSites(key,JSON.parse(read(partition(key.zip)).toString()))
    }
    const a=lookup('233 South Wacker Drive 60606')
    expect(a[0].point[0]).toBeCloseTo(-87.63668,4)
    expect(a[0].point[1]).toBeCloseTo(41.87853,4)
    expect(lookup('27W670 87th St 60565')[0].point[0]).toBeCloseTo(-88.16243,4)
  })
  it('flags distant ranges while keeping unassigned and ambiguous addresses distinct',()=>{
    const office:[number,number]=[-88.122537,41.952453]
    const lookup=addressQuery('142 S Gary Ave 60108')!
    const estimates=streetSites(lookup,JSON.parse(read(partition(lookup.zip)).toString()))
    expect(pinDisagreement(office,estimates)).toBeCloseTo(3.44,2)
    expect(pinDisagreement(office,[...estimates,{point:office,zip:lookup.zip}])).toBeUndefined()
    expect(pinDisagreement(office,[])).toBeUndefined()
  })
  it('validates all street partitions against the data manifest',()=>{
    let rows=0,zips=0
    streets.versions.forEach((digest,i)=>{
      const bytes=read(i)
      expect(createHash('sha256').update(bytes).digest('hex')).toEqual(digest)
      const part=JSON.parse(bytes.toString()) as Partition
      for(const [zip,addresses] of Object.entries(part)) {
        expect(partition(zip)).toEqual(i)
        zips++
        for(const ranges of Object.values(addresses))rows+=ranges.length
      }
    })
    expect(rows).toEqual(streets.ranges)
    expect(zips).toEqual(streets.zips)
  })
})
