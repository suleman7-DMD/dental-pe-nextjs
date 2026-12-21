'use client'

import {useMemo,useState} from 'react'
import {ChevronDown,Info,Layers,SlidersHorizontal,X,Shuffle,ChevronRight,Check,Search,ListFilter} from 'lucide-react'
import {number} from '@/lib/directory/markets'
import {categories,lenses,matrices,palette,ramps,shades,type AdMap,type Bin,type Inventory,type Lens,type Reference,type Shade,type Traits} from '@/lib/explore/model'
import type {Skin} from '@/lib/explore/paint'
import {useFinder} from '../opportunities/context'
import {isLayer,layers} from '@/lib/explore/layers'
import {flowColors,stops} from '@/lib/explore/field'
import {bubbleLabels,type Bubble} from '@/lib/explore/annotations'
import {areaOptions,availableTraits,filterCount,quick,toggle as toggleItem,type Filters,type Quick} from '@/lib/explore/filters'

export function Color({bin}:{bin:Bin}) {
  const [dark,light]=palette[bin.color]
  return <i className="xp-swatch" data-ring={!!bin.ring} style={{'--dark':dark,'--light':light} as React.CSSProperties}/>
}
export function Bands({bins,total,counts}:{bins:Bin[];total:number;counts?:Map<string,number>}) {
  return <span className="xp-bands" aria-hidden="true">{bins.map(b=>{
    const n=counts?counts.get(b.id):b.count
    return n && total?<i key={b.id} style={{flex:n,'--dark':palette[b.color][0],'--light':palette[b.color][1]} as React.CSSProperties}/>:null
  })}</span>
}
const captions:Record<string,string>={fqhc:'FQHC',local_support:'Local DSO',dso:'Other DSO',shared:'Shared site',unique:'One building',
  equity:'Buy-in',path:'Group lead',transition:'Transition',independent:'Independent',supported:'DSO / FQHC',ownership:'Owner claim',
  sunday:'Sunday',extended:'Sat + evening',saturday:'Saturday',evening:'Evening',owner_associate:'Owner + assoc.',multi_dentist:'Multi-dentist',
  solo:'Solo',roster4:'4+ names',roster2:'2–3 names',single:'One name',overlap:'FFS + plan',fee_for_service:'FFS',medicaid:'Medicaid',
  confirmed:'Confirmed',grad:'New grads',class:'2027',ad:'Other ad',jobs:'Careers',direct:'Direct',reviewed:'Reviewed',both:'Both',a:'A',b:'B',leadA:'A lead',leadB:'B lead'}
function MiniKey({data,lens}:{data:Inventory;lens:Lens}) {
  if(data.chosen)return <span className="xp-mini-key"><Color bin={data.chosen}/><span>{data.chosen.label}</span></span>
  const bins=data.bins.filter(b=>b.count && captions[b.id])
  const choices=lens==='practice'?['unique','shared','local_support'].flatMap(k=>bins.find(b=>b.id===k)??[]):bins.slice(0,lens==='ownership'?6:3)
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
  overview:'Each dot is a general dental office. A gold center on a pink dot means both an ad and a possible buy-in.',
  practice:'Select a dot to trace shared websites. A shared domain alone cannot establish ownership.',
  ownership:'A solid pink dot means the practice mentions a buy-in. An open purple ring is a group program. Neither establishes that the office is for sale.',
  access:'The first matching category gets the dot. Compare traits to see overlapping hours and services.',
  fees:'Policies can overlap. Fee for service can coexist with in-network billing.',
  team:'Names on an office page can include visitors or omit staff. Confirm roles and days on site.',
  compare:'Rings are leads. Solid dots show documented traits. Unmarked offices may still qualify.',
  hiring:'One color per office. New grad ads can also appear under 2027. Rings are leads to check separately.',
  market:'The dashed circle covers four miles around the ZIP’s population center. Gray dots have less direct evidence.',
  drive:'',
}
function Scale({shade,bench,day,mini=false}:{shade:Shade;bench:Reference;day:boolean;mini?:boolean}) {
  if(shade==='none')return null
  if(isLayer(shade))return <div className="xp-ramp">
    <span style={{background:'linear-gradient(90deg,'+layers[shade].colors.join(',')+')'}}/>
    <div>{layers[shade].labels.map(s=><span key={s}>{s}</span>)}</div>
    {!mini&&<small>{shade==='localWork'?'2024 primary jobs here ÷ jobs held by residents. Census LODES. ':''}Overlapping three-mile areas. Color is smoothed. Use the 3 mi guide for point estimates.</small>}
  </div>
  if(shade==='flow')return <div className="xp-ramp xp-flow">
    <span style={{background:'linear-gradient(90deg,'+flowColors(day).join(',')+')'}}/>
    <div><span>900</span><span>2,100</span><span>4,700+</span></div>
    <div className="xp-poles"><strong>More competition</strong><strong>Less</strong></div>
    {!mini&&<small>A moving four-mile circle counts residents and all mapped offices. Blank areas have limited coverage or fewer than 10 offices. ZIP facts use a fixed center.</small>}
  </div>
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
    {!mini&&shade==='share' && <small>Highlighted dots ÷ mapped offices in ZIPs with 5+ dots.</small>}
    {!mini&&shade==='heat' && <small>Highlighted office concentration at this zoom.</small>}
  </div>
}
function Distribution({inventory,day,current,at}:{inventory:Inventory;day:boolean;current?:string;at?:number|null}) {
  const colors=flowColors(day)
  const buckets=Array.from({length:30},()=>0)
  function position(value:number) {
    const band=stops.findIndex(n=>value<n)
    if(band===0)return 0
    if(band<0)return 100
    return 100*(band-1+(value-stops[band-1])/(stops[band]-stops[band-1]))/(stops.length-1)
  }
  for(const {region} of inventory.byZip.values()) {
    if(!region.radius?.ratio||region.gap)continue
    const i=Math.min(buckets.length-1,Math.floor(buckets.length*position(region.radius.ratio)/100))
    buckets[i]++
  }
  const max=Math.max(1,...buckets)
  const mark=at===undefined?(current&&inventory.byZip.get(current)?.region.radius?.ratio):at
  if(max===1)return null
  return <div className="xp-distribution" aria-hidden="true" title={'Four-mile ratios around '+buckets.reduce((a,b)=>a+b,0)+' comparable ZIP centers. Taller bars mean more areas.'}>
    {buckets.map((n,i)=><i key={i} title={n+' comparable '+(n===1?'area':'areas')} style={{height:n?Math.max(3,n/max*100)+'%':0,background:colors[Math.round(i/(buckets.length-1)*(colors.length-1))]}}/>)}
    {!!mark&&<b style={{left:position(mark)+'%'}}/>}
  </div>
}
export function MiniLegend({skin,inventory,bench,open,current,at}:{skin:Skin;inventory:Inventory;bench:Reference;open:()=>void;current?:string;at?:number|null}) {
  const {shade,lens,day,bubbles}=skin
  return <button className="xp-mini xp-glass" onClick={open} aria-label="Show map legend">
    <div><strong>{shade==='none'?lenses[lens].title:shades[shade]}</strong><Info size={14}/></div>
    {shade==='flow'&&lens!=='ownership'&&<Distribution inventory={inventory} day={day} current={current} at={at}/>}
    <Scale shade={shade} bench={bench} day={day} mini/>
    {bubbles!=='none'&&<span className="xp-bubble-key">Circles · {bubbleLabels[bubbles]}</span>}
    {lens!=='overview'||inventory.chosen?<MiniKey data={inventory} lens={lens}/>:<span className="xp-dot-note"><i/>One dot per office</span>}
  </button>
}

export function Legend({skin,inventory,bench,change,active,select,traits,pair,toggle,jobNote,ads}:{
  skin:Skin;inventory:Inventory;bench:Reference;change:(p:Partial<Skin>)=>void
  active:string;select:(id:string)=>void;traits:Traits;pair:(t:Traits)=>void
  toggle:()=>void;jobNote:string;ads:AdMap
}) {
  const {index,date,jobView}=useFinder()
  const [info,more]=useState(false)
  const {lens,shade,day}=skin
  const {bins,dots,chosen,lit}=inventory
  const count=chosen || inventory.filtered?number(lit)+' of '+number(dots.length):number(dots.length)
  const gradOffices=lens==='hiring'?[...ads].filter(([id,pairs])=>inventory.byId.has(id) && pairs.some(p=>p.listing.ad.newGrads==='yes')).length:0
  return <section aria-label="Map key" className="xp-key xp-glass" data-compact="false">
    <div className="xp-head">
      <div className="xp-panel-name"><Layers size={17}/><strong>Map layers</strong></div>
      <button className="xp-icon" aria-label="Close layers" onClick={toggle}><X size={17}/></button>
    </div>
    <div className="xp-key-body">
      {lens==='compare' && <SelectTraits traits={traits} pair={pair}/>}
      {lens==='hiring' && !jobNote && <div className="xp-latest">
        <button className="xp-link" onClick={()=>jobView(true)}>Daily Job Checks <ChevronRight size={14}/></button>
        <p>{ads.size} offices with checked ads · {gradOffices} welcome new grads across colors.</p>
      </div>}
      <div className="xp-subhead"><b>{lenses[lens].title}</b><small>{count} mapped</small></div>
      <Bands bins={bins} total={dots.length} counts={inventory.available}/>
      <div className="xp-bin-list" role="group" aria-label="Highlight a group">
        {bins.filter(b=>b.count || lens==='compare'&&['both','a','b'].includes(b.id)).map(b=>
          <button className="xp-bin" key={b.id} aria-pressed={active===b.id} disabled={active!==b.id&&!inventory.available.has(b.id)} onClick={()=>select(active===b.id?'':b.id)} title={b.info}>
            <Color bin={b}/><span>{b.label}</span><b>{number(inventory.available.get(b.id)||0)}</b>
          </button>)}
      </div>
      {chosen?<div className="xp-caption"><button className="xp-link" onClick={()=>select('')}><X size={13}/>Clear highlight</button>{chosen.info}</div>:
        <p className="xp-caption">{lens==='hiring'&&jobNote?jobNote:descriptions[lens]}</p>}
      <div className="xp-shade">
        <div className="xp-subhead"><b>Area shading</b></div>
        <label className="xp-select"><SlidersHorizontal size={14}/><select aria-label="Area shading" value={shade}
          onChange={e=>change({shade:e.target.value as Shade})}>
          {Object.entries(shades).map(([k,s])=><option key={k} value={k}>{s}</option>)}
        </select><ChevronDown size={14}/></label>
        <Scale shade={shade} bench={bench} day={day}/>
        {shade!=='none' && <label className="xp-opacity">Opacity
          <input aria-label="Opacity" min={10} max={95} type="range" value={Math.round(skin.opacity*100)} onChange={e=>change({opacity:Number(e.target.value)/100})}/>
          <b>{Math.round(skin.opacity*100)}%</b></label>}
        <div className="xp-subhead"><b>Data bubbles</b></div>
        <label className="xp-select"><b>◉</b><select aria-label="Data bubbles" value={skin.bubbles}
          onChange={e=>change({bubbles:e.target.value as Bubble})}>
          {Object.entries(bubbleLabels).map(([k,s])=><option key={k} value={k}>{s}</option>)}
        </select><ChevronDown size={14}/></label>
        {skin.bubbles!=='none'&&<p className="xp-caption">Tap a bubble for its ZIP. Zoom to see more.</p>}
        <div className="xp-switches">
          {([['labels','Place labels'],['boundaries','ZIP outlines'],['callouts','Map highlights']] as const).map(([key,label])=>
            <button key={key} aria-pressed={skin[key]} onClick={()=>change({[key]:!skin[key]})}>{label}<i/></button>)}
        </div>
      </div>
      <button className="xp-link xp-explain" aria-expanded={info} onClick={()=>more(!info)}><Info size={13}/>How to read this map</button>
      {info && <div className="xp-method">
        <p>Each office gets the first matching dot color above. Choose a row to highlight it. Compare traits shows overlaps. Gold rings mark saved offices.</p>
        <p>Pins can be approximate. Shared locations fan out at street zoom. Website links alone can’t establish ownership.</p>
        <p>Shading uses Census ZIP areas and 2020–24 ACS estimates. The four-mile surface uses Census blocks sampled about every half mile. Office filters never change the resident ratios.</p>
        <p>ZIP medians weight each area equally. Supply comparisons require enough offices, reliable population estimates and at least 95% surrounding coverage.</p>
        <p>{number(index.rows.length)} listed · {number(index.rows.length-dots.length)} without pins{date?' · '+date:''}</p>
      </div>}
    </div>
  </section>
}

export function FilterPanel({value,set,close,inventory,jobNote,list,reset,clearGroup}:{
  value:Filters;set:(next:Filters)=>void;close:()=>void;inventory:Inventory;jobNote:string;list:()=>void
  reset:()=>void;clearGroup:()=>void
}) {
  const {index}=useFinder()
  const [q,search]=useState('')
  const update=(patch:Partial<Filters>)=>set({...value,...patch})
  const count=filterCount(value)
  const total=count || inventory.chosen?inventory.lit:inventory.dots.length
  const counts=useMemo(()=>availableTraits(inventory,value.leads),[inventory,value.leads])
  const options=index.options.filter(o=>!value.traits.includes(o.id) && o.label.toLowerCase().includes(q.trim().toLowerCase()))
  return <section className="xp-key xp-filters xp-glass" aria-label="Explore filters">
    <div className="xp-head">
      <div className="xp-panel-name"><ListFilter size={17}/><strong>Filters</strong></div>
      <button className="xp-link" onClick={()=>{reset();search('')}}>Reset</button>
      <button className="xp-icon" aria-label="Close filters" onClick={close}><X size={16}/></button>
    </div>
    <div className="xp-key-body">
      <p className="xp-caption">Highlight offices that match every selection. Other offices stay visible for context.</p>
      <div className="xp-checks">
        {inventory.chosen&&<button aria-pressed="true" onClick={clearGroup}><Color bin={inventory.chosen}/>{inventory.chosen.label}<X size={13}/></button>}
        {(Object.keys(quick) as Quick[]).map(k=>
        <button key={k} onClick={()=>update({quick:toggleItem(value.quick,k)})} aria-pressed={value.quick.includes(k)}>
          {value.quick.includes(k)&&<Check size={13}/>}{quick[k]}
        </button>)}</div>
      {jobNote&&<p className="xp-caption">{jobNote}</p>}
      <div className="xp-subhead"><b>Area</b></div>
      <label className="xp-select"><SlidersHorizontal size={14}/><select aria-label="Filter by area" value={value.area} onChange={e=>update({area:e.target.value as Filters['area']})}>
        {Object.entries(areaOptions).map(([k,s])=><option key={k} value={k}>{s}</option>)}
      </select><ChevronDown size={14}/></label>
      <div className="xp-subhead"><b>Office traits</b><small>{options.length} available</small></div>
      <div className="xp-switches"><button aria-pressed={value.leads} onClick={()=>update({leads:!value.leads})}>Include unconfirmed leads<i/></button></div>
      {!!value.traits.length&&<div className="xp-checks">{value.traits.map(k=>
        <button key={k} aria-pressed="true" onClick={()=>update({traits:toggleItem(value.traits,k)})}>
          {index.byOption.get(k)?.label??'Unavailable trait'}<X size={13}/>
        </button>)}</div>}
      <label className="xp-text-input"><Search size={15}/><input value={q} onChange={e=>search(e.target.value)} placeholder="Search traits and plans" aria-label="Find a trait" type="search"/></label>
      <div className="xp-bin-list">
        {options.map(o=>{
          const amount=counts.get(o.id)??0
          return <button className="xp-bin" key={o.id} title={o.help} onClick={()=>{update({traits:toggleItem(value.traits,o.id)});search('')}}>
            <span>{o.label}</span><b>{number(amount)}</b></button>
        })}
        {!options.length&&<p className="xp-caption">No other traits match this search.</p>}
      </div>
    </div>
    <div className="xp-panel-foot">
      <button className="xp-primary" onClick={close}>Show {number(total)} on map</button>
      <button className="xp-alt" onClick={list} disabled={!total}>List</button>
    </div>
  </section>
}
