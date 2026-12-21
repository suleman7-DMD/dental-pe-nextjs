'use client'

import {useMemo,useState,type MouseEvent} from 'react'
import {ChevronRight,Scale} from 'lucide-react'
import {number} from '@/lib/directory/markets'
import {shortName} from '@/lib/explore/insights'
import {matchMarkets,type Peers} from '@/lib/explore/peers'
import type {Neighborhoods,Pocket} from '@/lib/explore/pockets'
import type {Measurement,Site} from '@/lib/explore/study'
import type {StudyControl} from './use-study'
import {useFinder} from '../opportunities/context'

const pay=(v:number)=>'$'+Math.round(v/1000)+'k'+(v>=200000?'+':'')
function Plot({reading:m,matches,choices,mid,active,name,highlight,choose}:Peers&{reading:Measurement;active?:Pocket;name:(s:Pocket)=>string;highlight:(s?:Pocket)=>void;choose:(s:Pocket)=>void}) {
  const income=m.demand.medianIncome!.value
  const lo=income*.85,hi=income*1.15
  const x=(i:number)=>40+(i-lo)/(hi-lo)*234
  const ceiling=Math.ceil(Math.max(m.ratio!,...matches.map(p=>p.sample.ratio!))/500)*500
  const y=(v:number)=>136-v/ceiling*110
  const base=y(m.ratio!)
  function nearest(e:MouseEvent<SVGSVGElement>) {
    const b=e.currentTarget.getBoundingClientRect()
    const u=(e.clientX-b.left)*293/b.width,v=(e.clientY-b.top)*169/b.height
    let distance=15,point:Pocket|undefined
    for(const {sample:s} of matches) {
      const gap=Math.hypot(x(s.income)-u,y(s.ratio!)-v)
      if(gap<distance){distance=gap;point=s}
    }
    return point
  }
  const cursor=active&&[x(active.income),y(active.ratio!)]
  return <figure className="xp-scatter">
    <figcaption>Residents per office<span><i/> This pin</span></figcaption>
    <svg onMouseMove={e=>highlight(nearest(e))} onMouseLeave={()=>highlight()} onClick={e=>{const s=nearest(e);if(s)choose(s)}}
      viewBox="0 0 293 169" role="img" aria-label={'Income against residents per office. Pin '+m.ratio+' per office. Median for similar places '+mid+'.'}>
      {[0,ceiling/2,ceiling].map(v=><g key={v}>
        <line x1={38} y1={y(v)} x2={280} y2={y(v)} stroke="var(--rule)"/>
        <text x={32} y={y(v)+3.5} textAnchor="end">{number(v)}</text>
      </g>)}
      {[lo,income,hi].map((v,i)=><text key={i} x={x(v)} y={151} textAnchor="middle">{pay(v)}</text>)}
      <text x={157} y={166} textAnchor="middle">Median household income</text>
      {mid!=null&&<line x1={38} x2={280} y1={y(mid)} y2={y(mid)} stroke="var(--muted)" strokeDasharray="4 3"/>}
      <line x1={157} x2={157} y1={base} y2={136} stroke="var(--strong)" strokeDasharray="2 3"/>
      {matches.map(({sample:s})=><circle key={s.id} cx={x(s.income)} cy={y(s.ratio!)} r="3.3" className="xp-peer-dot">
        <title>{s.zip} · {pay(s.income)} · {number(s.ratio!)} per office</title></circle>)}
      {choices.map(({sample:s})=><circle key={s.id} cx={x(s.income)} cy={y(s.ratio!)} r="4.1" fill="var(--signal)" stroke="var(--surface)" strokeWidth="1.3"/>)}
      <circle cx={157} cy={base} r="11" fill="var(--main)" opacity=".18"/>
      <circle cx={157} cy={base} r="5.6" fill="var(--main)" stroke="white" strokeWidth="1.6"/>
      {cursor&&<circle cx={cursor[0]} cy={cursor[1]} r="8" fill="none" stroke="var(--signal)" strokeWidth="2"/>}
    </svg>
    <label>{active?name(active)+' · '+number(active.ratio!)+' / office':'Compare any of '+matches.length+' matches'}
      <ChevronRight size={14}/><select value="" aria-label="Compare a similar area" onChange={e=>{
        const item=matches.find(p=>p.sample.zip===e.target.value)
        if(item)choose(item.sample)
      }}>
        <option disabled value="">Choose a neighborhood</option>
        {matches.map(({sample:s})=><option key={s.zip} value={s.zip}>{name(s)} · {s.zip} · {number(s.ratio!)} / office</option>)}
      </select>
    </label>
  </figure>
}

export function MarketPeers({control:c,pockets,compare}:{control:StudyControl;pockets?:Neighborhoods;compare:(s:Site)=>void}) {
  const {index}=useFinder()
  const [active,highlight]=useState<Pocket>()
  const m=useMemo(()=>c.rings.find(m=>m.study.range.unit==='mi'&&m.study.range.value===3)??
    (c.site&&c.engine?.measure({site:c.site,range:{unit:'mi',value:3}})),[c.site,c.engine,c.rings])
  const peers=useMemo(()=>m&&pockets&&matchMarkets(m,pockets),[m,pockets])
  function name(s:Pocket) {
    const region=index.byZip.get(s.zip)
    return s.town&&s.town.name!=='Chicago'?s.town.name:region?shortName(region):s.zip
  }
  const choose=(s:Pocket)=>compare({point:s.point,zip:s.zip,label:name(s)+' · '+s.zip})
  const mid=peers?.mid
  const diff=m?.ratio&&mid?Math.round((m.ratio/mid-1)*100):null
  return <div className="xp-peers">
    <div className="xp-subhead"><b>Similar neighborhoods</b><small>3 mi each</small></div>
    <p className="xp-info">Similar population, income, share of children and workplace mix. Tap a point to compare.</p>
    {peers&&m&&peers.choices.length>0?<>
      <div className="xp-peer-numbers">
        <span>Per office<b>{number(m.ratio!)}</b></span>
        <span>Peer median<b>{number(mid!)}</b></span>
        {m.fragile?<span>Here<b>{m.dots.length} offices</b></span>:<span>Difference<b>{diff!=null&&diff>0?'+':''}{diff}%</b></span>}
      </div>
      {!m.demand.medianIncome!.topCoded&&<Plot reading={m} {...peers} active={peers.matches.find(s=>s.sample===active)?.sample} highlight={highlight} name={name} choose={choose}/>}
      <p className="xp-caption">{peers.matches.length} comparable {peers.matches.length===1?'area':'areas'}. {m.fragile?'Few offices at this pin make the comparison sensitive.':'Higher ratios suggest lighter supply. Staffing and patient flows can change the picture.'}</p>
      <div className="xp-subhead"><b>Compare at three miles</b><Scale size={15}/></div>
      {peers.choices.map(({sample:s,why,distance})=><button key={s.id} onPointerEnter={()=>highlight(s)} onPointerLeave={()=>highlight(undefined)}
        onFocus={()=>highlight(s)} onBlur={()=>highlight(undefined)}
        onClick={()=>choose(s)}>
        <small><i/>{why} · {distance.toFixed(1)} mi away</small>
        <strong>{name(s)} <em>{s.zip}</em></strong><ChevronRight size={15}/>
        <span>{pay(s.income)} · {s.kids.toFixed(1)}% under 18 · {number(s.ratio!)} / office</span>
      </button>)}
    </>:<p className="xp-invite">{m?.gap||'No reliable matches this far from the pin. A dense city center or a heavily residential suburb can have few peers.'}</p>}
    <details className="xp-method"><summary>How places are matched</summary>
      <p>Three-mile population within 25%, median household income within 15%, and under-18 share within four percentage points. Compare similar workplace patterns using 2024 jobs per resident job. The groups are up to 0.5×, 0.5–2×, at least 2× and insufficient data.</p>
      <p>Keep one close match per other ZIP at least six miles away. Each needs 10 offices, at least 850 residents within ¾ mile, and broad directory coverage. Among these, look for differences that persist with one extra office and the survey margin. Adjacent samples may overlap.</p>
    </details>
  </div>
}
