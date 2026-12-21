'use client'

import {useMemo,useState} from 'react'
import {ChevronRight,Clock3} from 'lucide-react'
import {access,days,mentions,staffing} from '@/lib/explore/access'
import {qty} from '@/lib/explore/insights'
import type {Dot} from '@/lib/explore/model'
import {useFinder} from '../opportunities/context'

type List=(d:Dot[])=>void
export function Links({rows,list}:{rows:[string,Dot[]][];list:List}) {
  return <div className="xp-bin-list">{rows.map(([label,dots])=><button key={label} className="xp-bin" disabled={!dots.length} onClick={()=>list(dots)}>
    <span>{label}</span><b>{dots.length||'—'}</b><ChevronRight size={13}/>
  </button>)}</div>
}

export function TeamMix({dots,list}:{dots:Dot[];list:List}) {
  const team=staffing(dots),mix=mentions(dots)
  const total=team.one.length+team.mid.length+team.large.length
  return <>
    {total>0&&<div className="xp-roster">
      {([['1 name',team.one],['2–3 names',team.mid],['4+ names',team.large]] as [string,Dot[]][]).map(([k,rows])=>
        <button key={k} disabled={!rows.length} onClick={()=>list(rows)}>
          <span>{k}</span><i><b style={{width:100*rows.length/total+'%'}}/></i><strong>{rows.length}</strong><ChevronRight size={12}/>
        </button>)}
    </div>}
    {team.linked.length>0&&<>
      <p className="xp-caption">A separate check matches {qty(team.total,'distinct dentist ID')} in the federal registry and a dental network at {qty(team.linked.length,'contact')}. The sources may overlap. They are never added together.</p>
      <Links list={list} rows={[['Registry + network',team.linked],...(team.different.length?[['Counts differ · Check source',team.different] as [string,Dot[]]]:[])]}/>
    </>}
    {mix.length>0&&<details className="xp-method xp-mix"><summary>Specialties mentioned · {mix.length}</summary>
      <p>Terms in office-specific team notes. Confirm specialties, referrals and visiting days.</p>
      <Links list={list} rows={mix.map(m=>[m.label,m.found])}/></details>}
    <p className="xp-caption">One name can appear on an incomplete roster. {team.solo.length>0?
      <button className="xp-link" onClick={()=>list(team.solo)}>{qty(team.solo.length,'explicit solo statement')}</button>:'Solo status needs an explicit statement.'}</p>
  </>
}
const hourName=(n:number)=>(n%12||12)+(n>=12?' pm':' am')
const hourLabel=(k:number)=>hourName(k+7)+' – '+hourName(k+8)
function Hours({data,dots,list}:{data:ReturnType<typeof access>;dots:Dot[];list:List}) {
  const [k,pick]=useState(10)
  const [day,select]=useState(0)
  const {byHour,hours}=data
  const max=Math.max(1,...byHour.flat().map(v=>v.length))
  const current=byHour[day][k]
  return <>
    <div className="xp-subhead"><b>Posted office hours</b><small>{hours.length} of {dots.length} offices</small></div>
    {hours.length>0?<div className="xp-week">
      <div className="xp-week-top"><Clock3 size={14}/><strong>{days[day]}</strong>
        <select aria-label="Inspect one hour" value={k} onChange={e=>pick(+e.target.value)}>
          {byHour[0].map((_,i)=><option value={i} key={i}>{hourLabel(i)}</option>)}
        </select></div>
      <div className="xp-week-grid" role="group" aria-label="Office hours by weekday">
        <div aria-hidden="true"><span/>{byHour[0].map((_,i)=><small key={i}>{i%2===0?(i+7)%12||12:''}</small>)}<span/></div>
        {byHour.map((row,j)=><button key={j} aria-pressed={day===j} aria-label={days[j]+' · '+hourLabel(k)+' · '+qty(row[k].length,'office')}
          onClick={e=>{
            const cell=(e.target as HTMLElement).dataset.hour
            if(cell!==undefined)pick(+cell)
            select(j)
          }}>
          <span>{days[j].slice(0,3)}</span>{row.map((d,i)=><i key={i} data-hour={i} title={days[j]+' · '+hourLabel(i)+' · '+qty(d.length,'office')}
            data-active={k===i&&day===j} style={d.length?{background:'color-mix(in srgb, var(--main) '+(23+77*d.length/max)+'%, var(--soft))'}:undefined}/>)}
          <strong>{row[k].length||'–'}</strong>
        </button>)}
      </div>
      <button className="xp-link" disabled={!current.length} onClick={()=>list(current)}>{current.length?'See '+qty(current.length,'office')+' listing this hour':'No explicit range for this hour'} {current.length>0&&<ChevronRight size={13}/>}</button>
      <p>7 am to 8 pm. Select a cell to inspect a full hour. Darker cells mean more matching offices. Blank cells mean no clear range on file.</p>
    </div>:<p className="xp-info">No clear, fixed day and time ranges here. Other sources may describe evening or weekend availability.</p>}
    <p className="xp-caption">Based on unqualified time ranges in local office notes. Coverage can be partial. Confirm opening hours, clinical shifts and patient access directly.</p>
  </>
}

export function Access({dots,list}:{dots:Dot[];list:List}) {
  const {index}=useFinder()
  const data=useMemo(()=>access(dots,index),[dots,index])
  const {products}=data
  return <>
    <Hours dots={dots} list={list} data={data}/>
    <div className="xp-plans">
      <div className="xp-subhead"><b>Plan evidence</b><small>{qty(products.length,'product')}</small></div>
      <p className="xp-caption">An insurer listing is a contact lead. “In” and “Out” require explicit location statements. Check the product, treating dentist and new patient status.</p>
      {products.length>0&&<table><thead><tr><th>Product</th><th>Listed</th><th>In</th><th>Out</th></tr></thead><tbody>
        {products.map(v=><tr key={v.id}><th scope="row">{v.label}</th>
          {[v.directory,v.direct,v.excluded].map((rows,j)=><td key={j}>{rows.length?
            <button aria-label={v.label+' · '+['listing leads','in network','out of network'][j]+' · '+rows.length} onClick={()=>list(rows)}>{rows.length}</button>:'–'}</td>)}
        </tr>)}
      </tbody></table>}
      {data.conflict.length>0&&<button className="xp-link" onClick={()=>list(data.conflict)}>{qty(data.conflict.length,'payment conflict')} to check<ChevronRight size={13}/></button>}
      <p className="xp-caption">Each office appears once per product. Dashes indicate missing evidence.</p>
    </div>
    <Links list={list} rows={[
      ['New patient mentions',data.newPatients],['Emergency care',data.emergency],['Walk-ins',data.walkIn],
      ['Language support',data.multilingual],['Spanish',data.spanish],['Community clinics',data.clinics],['Plan restrictions',data.payment],
    ]}/>
  </>
}
