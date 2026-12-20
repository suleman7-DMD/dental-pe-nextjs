'use client'

import {useState} from 'react'
import {ChevronDown,ChevronUp,Info,Layers,SlidersHorizontal,X,Shuffle} from 'lucide-react'
import {number} from '@/lib/directory/markets'
import {categories,lenses,matrices,palette,ramps,shades,type AdMap,type Bin,type Inventory,type Lens,type Reference,type Shade,type Traits} from '@/lib/explore/model'
import type {Skin} from '@/lib/explore/paint'
import {useFinder} from '../opportunities/context'

export function Color({bin}:{bin:Bin}) {
  const color=palette[bin.color][0]
  return <i className="xp-swatch" style={{borderColor:color,background:bin.ring?'transparent':color}}/>
}
export function Bands({bins,total,counts}:{bins:Bin[];total:number;counts?:Map<string,number>}) {
  return <span className="xp-bands" aria-hidden="true">{bins.map(b=>{
    const n=counts?counts.get(b.id):b.count
    return n && total?<i key={b.id} style={{flex:n,background:palette[b.color][0]}}/>:null
  })}</span>
}
const captions:Record<string,string>={fqhc:'FQHC',local_support:'Local DSO',dso:'Other DSO',shared:'Shared site',unique:'One building',
  solo:'Solo',roster4:'4+ names',roster2:'2–3 names',single:'One name',overlap:'FFS + plan',fee_for_service:'FFS',medicaid:'Medicaid',
  confirmed:'Confirmed',grad:'New grads',class:'2027',ad:'Other ad',jobs:'Careers',direct:'Direct',reviewed:'Reviewed',both:'Both',a:'A',b:'B',leadA:'A lead',leadB:'B lead'}
function MiniKey({data,lens}:{data:Inventory;lens:Lens}) {
  if(data.chosen)return <span className="xp-mini-key"><Color bin={data.chosen}/><span>Highlighted</span></span>
  const bins=data.bins.filter(b=>b.count && captions[b.id])
  const choices=lens==='practice'?['unique','shared','local_support'].flatMap(k=>bins.find(b=>b.id===k)??[]):bins.slice(0,3)
  return choices.length?<span className="xp-mini-key">{choices.map(b=><span key={b.id}><Color bin={b}/>{captions[b.id]}</span>)}</span>:null
}
const pairs:Traits[]=[
  ['fee_for_service','network'],['membership','out_of_network'],['independent','multi_dentist'],
  ['roster4','jobs'],['fqhc','sliding_fee'],['kids_medicaid','adult_medicaid'],['local_support','multi_site'],
  ['dentist_owned','dso'],['single_site','solo'],
]
function SelectTraits({traits,pair}:{traits:Traits;pair:(v:Traits)=>void}) {
  const {index}=useFinder()
  const choices=pairs.filter(t=>t.every(id=>{
    const n=index.counts.get(id)
    return n && n.lead+n.documented>0
  }))
  const next=choices[(choices.findIndex(x=>x.join()===traits.join())+1)%choices.length]
  return <div className="xp-traits">
    {traits.map((key,i)=><label key={i} className="xp-select"><b>{i?'B':'A'}</b>
      <select aria-label={i?'Second trait':'First trait'} value={key} onChange={e=>pair(i?[traits[0],e.target.value]:[e.target.value,traits[1]])}>
        {i===1 && <option value="">Single trait</option>}
        {(['practice','payment','plan'] as const).map((g,j)=><optgroup key={g} label={['Practice & team','Payment policies','Insurance products'][j]}>
          {index.options.filter(o=>o.group===g).map(o=><option disabled={traits[1-i]===o.id} key={o.id} value={o.id}>{o.label}</option>)}
        </optgroup>)}
      </select><ChevronDown size={14}/></label>)}
    {next && <button className="xp-link" onClick={()=>pair(next)}><Shuffle size={13}/>Try another pair</button>}
  </div>
}

const descriptions:Record<Lens,string>={
  practice:'Select a dot to trace shared websites. A shared domain alone cannot establish ownership.',
  fees:'Policies can overlap. Fee for service can coexist with in-network billing.',
  team:'Names on an office page can include visitors or omit staff. Confirm roles and days on site.',
  compare:'Rings are leads. Solid dots show documented traits. Unmarked offices may still qualify.',
  hiring:'One color per office. New grad ads can also appear under 2027. Rings are leads to check separately.',
  market:'The dashed circle covers four miles around the ZIP’s population center. Gray dots have less direct evidence.',
  drive:'',
}
function Scale({shade,bench}:{shade:Shade;bench:Reference}) {
  if(shade==='none')return null
  if(shade==='balance') return <div className="xp-matrix">
    {categories.map((text,i)=><span key={text}><i style={{background:matrices[i]}}/>{text}</span>)}
    <small>Higher starts at {number(bench.residents)} residents per office and {'$'+number(bench.income)} median household income.</small>
  </div>
  const ramp=shade==='heat'?{colors:['#332e96','#774acc','#e2549d','#ff8854','#ffe067'],labels:['Sparse','Dense']}:ramps[shade]
  return <div className="xp-ramp">
    <span style={{background:shade==='heat'?'linear-gradient(90deg,'+ramp.colors.join(',')+')':undefined}}>
      {shade!=='heat' && ramp.colors.map(c=><i style={{background:c}} key={c}/>)}
    </span>
    <div>{ramp.labels.map(s=><span key={s}>{s}</span>)}</div>
    {shade==='share' && <small>Highlighted dots ÷ mapped offices. ZIPs with 5+ dots and at least one match.</small>}
    {shade==='heat' && <small>Highlighted office concentration at this zoom.</small>}
  </div>
}
export function Legend({skin,inventory,bench,change,active,select,traits,pair,collapsed,toggle,jobNote,ads}:{
  skin:Skin;inventory:Inventory;bench:Reference;change:(p:Partial<Skin>)=>void
  active:string;select:(id:string)=>void;traits:Traits;pair:(t:Traits)=>void
  collapsed:boolean;toggle:()=>void;jobNote:string;ads:AdMap
}) {
  const {index,date,jobView}=useFinder()
  const [info,more]=useState(false)
  const {lens,shade}=skin
  const {bins,dots,chosen,lit}=inventory
  const count=chosen?number(lit)+' of '+number(dots.length):number(dots.length)
  const gradOffices=lens==='hiring'?[...ads].filter(([id,pairs])=>inventory.byId.has(id) && pairs.some(p=>p.listing.ad.newGrads==='yes')).length:0
  return <section aria-label="Map key" className="xp-key xp-glass" data-compact={collapsed}>
    <button className="xp-toggle" aria-label="Map key and layers" aria-expanded={!collapsed} onClick={toggle}>
      <span className="xp-glyph"><Layers size={17}/></span>
      <span><strong>{chosen && collapsed?chosen.label:lenses[lens].title}</strong>
        <small>{count} {collapsed?'· Map key':'mapped'}</small></span>
      {collapsed?<ChevronDown/>:<ChevronUp/>}
      {collapsed && <MiniKey data={inventory} lens={lens}/>}
    </button>
    {!collapsed && <div className="xp-key-body">
      {lens==='compare' && <SelectTraits traits={traits} pair={pair}/>}
      {lens==='hiring' && !jobNote && <div className="xp-latest">
        <button className="xp-link" onClick={()=>jobView(true)}>Daily Job Checks ›</button>
        <p>{ads.size} offices with current ads · {gradOffices} welcome new grads across colors.</p>
      </div>}
      <Bands bins={bins} total={dots.length}/>
      <div className="xp-bin-list" role="group" aria-label="Highlight a group">
        {bins.filter(b=>b.count || lens==='compare' && ['both','a','b'].includes(b.id)).map(b=>
          <button className="xp-bin" key={b.id} aria-pressed={active===b.id} disabled={!b.count} onClick={()=>select(active===b.id?'':b.id)} title={b.info}>
            <Color bin={b}/><span>{b.label}</span><b>{number(b.count)}</b>
          </button>)}
      </div>
      {chosen?<div className="xp-caption"><button className="xp-link" onClick={()=>select('')}><X size={13}/>Clear highlight</button>{chosen.info}</div>:
        <p className="xp-caption">{lens==='hiring' && jobNote?jobNote:descriptions[lens]}</p>}
      <div className="xp-shade">
        <label className="xp-select"><SlidersHorizontal size={14}/><select aria-label="Area shading" value={shade}
          onChange={e=>change({shade:e.target.value as Shade})}>
          {Object.entries(shades).map(([k,s])=><option key={k} value={k}>{s}</option>)}
        </select><ChevronDown size={14}/></label>
        <Scale shade={shade} bench={bench}/>
        {shade!=='none' && <label className="xp-opacity">Opacity
          <input min={10} max={95} type="range" value={Math.round(skin.opacity*100)} onChange={e=>change({opacity:Number(e.target.value)/100})}/>
        </label>}
      </div>
      <button className="xp-link xp-explain" aria-expanded={info} onClick={()=>more(!info)}><Info size={13}/>How to read this map</button>
      {info && <div className="xp-method">
        <p>One dot per mapped office, including nearby ZIPs. The first matching category wins, from top to bottom. Tap a row to highlight it. Compare traits to see overlap. Gold rings mark saved offices.</p>
        <p>Addresses may be approximate. At street zoom, shared pins fan out around the building. Select a dot to see the evidence.</p>
        <p>Shading uses Census ZIP areas and 2020–24 ACS estimates. Ratios count all listed general offices regardless of highlights. Blank areas can lack comparable data. A four-mile circle is centered on the ZIP’s population anchor.</p>
        <p>ZIP medians weight each area equally. Supply comparisons require enough offices, reliable population estimates and at least 95% nearby coverage. Income shading omits large margins of error.</p>
        <p>{number(index.rows.length)} listed · {number(index.rows.length-dots.length)} without pins{date?' · '+date:''}</p>
      </div>}
    </div>}
  </section>
}
