'use client'

import {ArrowLeft,ArrowUpRight,Bookmark,CarFront,Check,ChevronDown,ChevronRight,ChevronUp,Crosshair,Equal,Expand,MapPin,MousePointer2,Pin,PinOff,Scale,Sparkles,X} from 'lucide-react'
import {estimated} from '@/lib/directory/edition'
import {titles} from '@/lib/jobs/facts'
import {income,number} from '@/lib/directory/markets'
import {incomeRead,marketRead,standout,type AdMap,type Breakdown,type Dot,type Inventory,type Lens,type Reference,type Traits} from '@/lib/explore/model'
import type {Region} from '@/lib/opportunities/recommend'
import {useFinder} from '../opportunities/context'
import {Bands,Color} from './key'

const amount=(n:number,word:string)=>number(n)+' '+word+(n===1?'':'s')
function fact(local:Breakdown,lens:Lens,inventory:Inventory) {
  const n=(id:string)=>local.counts.get(id)||0
  const {mapped,lit,ads}=local
  if(!mapped)return 'There are no mapped offices in this ZIP.'
  if(inventory.chosen) {
    const share=Math.round(100*lit/mapped),fraction=Math.round(100*inventory.lit/inventory.dots.length)
    return number(lit)+' of '+number(mapped)+' dots here match “'+inventory.chosen.label+'”'+(mapped>=5?' ('+share+'% here, '+fraction+'% across the map).':'. Too few to compare shares.')
  }
  if(lens==='fees' && n('overlap')) return amount(n('overlap'),'office')+' with both a fee-for-service statement and network evidence. Check the plan before assuming cash-only billing.'
  if(lens==='hiring') return (ads?amount(ads,'office')+' with current ads. ':'No current matched ads here. ')+(n('jobs')?number(n('jobs'))+' more with careers pages to check.':'Verify availability directly.')
  if(lens==='team') return amount(mapped-n('unknown'),'office')+' with role or roster evidence. '+number(n('roster4'))+' show four or more names in the roster category.'
  if(lens==='compare') {
    const one=number(n('a')+n('b'))
    if(!inventory.bins.some(b=>b.id==='both'))return one+' with a documented match and '+number(n('leadA'))+' leads. Verify individual products and location.'
    return amount(n('both'),'office')+' with both documented. '+one+' with one documented. Missing evidence leaves the other trait open.'
  }
  if(lens==='practice') {
    const shared=local.region.offices.filter(r=>r.shared>1).length
    const buildings=local.region.offices.filter(r=>r.sharedBuilding>1).length
    if(shared || buildings)return amount(shared,'office')+' linked to sites also used at other buildings. '+number(buildings)+' in buildings with multiple listings. Check affiliations individually.'
    return 'No shared web domains found across buildings here. Ownership still needs a separate check.'
  }
  if(lens==='market')return number(local.region.stronger)+' of '+number(local.region.offices.length)+' office matches have direct or reviewed evidence.'
  return amount(lit,'dot')+' with a highlighted policy. Verify which plans apply at this location.'
}
function readings(r:Region,bench:Reference,compare?:Region) {
  const {market:m}=r
  const ref=compare?.market
  return [
    {label:'Offices',value:m.offices,baseline:ref?ref.offices:bench.offices},
    {label:'Population',value:m.population,baseline:ref?ref.population:bench.population},
    {label:'Residents / office',value:m.residents,baseline:ref?ref.residents:bench.residents},
    {label:'Median income',value:m.incomeAbove??m.income,baseline:ref?ref.incomeAbove??ref.income:bench.income,text:income(m),refText:ref?income(ref):income({income:bench.income})},
  ]
}
function Stats({r,bench,compare}:{r:Region;bench:Reference;compare?:Region}) {
  const values=readings(r,bench,compare)
  return <div className="xp-stats">
    {values.map(({label,value,baseline,text,refText})=>{
      const pct=value!=null && baseline?Math.min(100,value/baseline*50):undefined
      return <div key={label}>
        <span>{label}</span>
        <strong>{text||number(value)}</strong>
        <div className="xp-meter" aria-hidden="true">{pct!=null && <i style={{width:pct+'%'}}/>}</div>
        <small>vs {refText||number(baseline)}</small>
      </div>
    })}
  </div>
}
export function AreaGuide({inventory,local,bench,lens,locked,lock,compact,toggle,other,compare,zoom,offices,next,jobNote}:{
  inventory:Inventory;local:Breakdown;bench:Reference;lens:Lens;locked:boolean;lock:(value:boolean)=>void
  compact:boolean;toggle:()=>void;other?:Region;compare:(zip:string)=>void;zoom:()=>void;offices:()=>void;next?:()=>void;jobNote:string
}) {
  const {saveArea,journal}=useFinder()
  const r=local.region
  const saved=journal.value.areas.includes(r.zip)
  const title=r.name
  const pattern=standout(local,inventory)
  return <section className="xp-guide xp-glass" aria-label="Area guide" data-compact={compact}>
    <div className="xp-head">
      <button className="xp-heading" aria-expanded={!compact} aria-label="Area guide" onClick={toggle}>
        <span className="xp-kicker"><i/>{compact?title:'Area guide'}<span>· {r.zip}</span></span>
        {compact?<ChevronUp size={15}/>:<ChevronDown size={15}/>}
      </button>
      {compact && next && <button className="xp-link xp-compact-next" onClick={next}>Next area<ChevronRight size={14}/></button>}
      {!compact && <button className="xp-pin" aria-pressed={locked} onClick={()=>lock(!locked)} title={locked?'Follow cursor':'Hold this ZIP'}>
        {locked?<><PinOff size={13}/>Unpin</>:<><Pin size={13}/>Pin area</>}
      </button>}
      <button className="xp-icon" aria-label={(saved?'Unsave ':'Save ')+r.zip} title={saved?'Remove saved area':'Save area'} aria-pressed={saved}
        onClick={()=>saveArea(r.zip)}><Bookmark size={16} fill={saved?'currentColor':'none'}/></button>
    </div>
    {compact?<button className="xp-summary" onClick={toggle}><b>{r.market.offices} offices</b>
      <span>{number(r.market.residents)} residents / office</span><span>{income(r.market)}</span></button>:
      <div className="xp-guide-body" key={r.zip}>
        <div className="xp-name"><h2>{title}</h2>
          <button className="xp-icon" aria-label={'Zoom to '+r.zip} title="Zoom to area" onClick={zoom}><Expand size={15}/></button>
        </div>
        <div className="xp-vs">
          {other?<button className="xp-link" onClick={()=>compare('')}><Equal size={13}/>Comparing with {other.zip}<X size={13}/></button>:
            <span>Compared with ZIP medians</span>}
          <button className="xp-link" onClick={()=>compare(other?.zip===r.zip?'':r.zip)}><Scale size={13}/>{other?.zip===r.zip?'Cancel':'Compare'}</button>
        </div>
        <Stats r={r} bench={bench} compare={other}/>
        {other?.zip===r.zip && <p className="xp-invite">Move to another ZIP or tap it to compare with {r.zip}.</p>}
        <div className="xp-read">
          <div className="xp-kicker"><Sparkles size={14}/>What stands out</div>
          <p>{marketRead(r,bench)}</p>
          <p>{incomeRead(r,bench)}</p>
        </div>
        <div className="xp-local">
          <Bands bins={inventory.bins} total={local.mapped} counts={local.counts}/>
          {pattern && (lens==='practice'||lens==='fees'||lens==='team')?<p><b>{pattern.bin.label}</b> accounts for {pattern.n} of {local.mapped} dots here ({Math.round(100*pattern.here)}% vs {Math.round(100*pattern.elsewhere)}% elsewhere). Documentation varies by area.</p>:
            <p>{lens==='hiring' && jobNote?jobNote:fact(local,lens,inventory)}</p>}
        </div>
        <div className="xp-actions">
          <button className="xp-primary" disabled={!local.mapped} onClick={offices}>See {amount(local.mapped,'office')}<ChevronRight size={15}/></button>
          {next && <button className="xp-alt xp-mobile" onClick={next}>Next area<ChevronRight size={14}/></button>}
        </div>
        <details className="xp-method" key={r.zip}>
          <summary>Numbers & limits</summary>
          <p>Population {number(r.market.population)} ± {number(r.market.populationMargin)}. Median household income {income(r.market)} ± {number(r.market.incomeMargin)}. {number(r.density)} residents per square mile.</p>
          {r.radius && <p>Within four miles of the population center, {number(r.radius.supply)} mapped offices and about {number(r.radius.population)} residents. Directory coverage spans {Math.round(r.radius.coverage*100)}% of that population. {r.radius.ratio && 'Ratio '+number(r.radius.ratio)+' vs '+number(bench.reach)+' typical.'}</p>}
          <p>2020–24 Census ACS estimates, 90% margins. Medians give each ZIP equal weight. Supply benchmarks exclude thin samples. A listed office can have one or many dentists.</p>
          {!!r.market.reviews && <p>{amount(r.market.reviews,'unresolved record')} excluded. Local supply may change after review.</p>}
        </details>
      </div>}
  </section>
}

export function OfficeGuide({dots,chosen,choose,back,drive,zoom,ads,lens,traits,site,showSite}:{
  dots:Dot[];chosen?:Dot;choose:(id:string)=>void;back:()=>void;drive:(dot:Dot)=>void;zoom:(dot:Dot)=>void;ads:AdMap;lens:Lens;traits:Traits
  site?:{domain:string;offices:Dot[]};showSite:(dots:Dot[])=>void
}) {
  const {book,open,index}=useFinder()
  const row=chosen?.row
  const saved=row && book.ids.has(row.id)
  const facts=row && [...row.facts].filter(([id,f])=>f.kind==='documented' && !!index.byOption.has(id))
  const listings=row && ads.get(row.id)
  const ad=listings?.find(p=>chosen?.bin.id==='confirmed'?p.listing.ad.status==='confirmed_open':
    chosen?.bin.id==='class'?p.listing.ad.timing==='class2027':chosen?.bin.id==='grad'?p.listing.ad.newGrads==='yes':false)??listings?.[0]
  return <section aria-label="Explore offices" className="xp-guide xp-offices xp-glass">
    <div className="xp-head">
      <button className="xp-link" onClick={()=>row && dots.length>1?choose(''):back()}><ArrowLeft size={14}/>{row && dots.length>1?'Office list':lens==='drive'?'Drive planner':'Area guide'}</button>
      <button className="xp-icon" aria-label="Close offices" onClick={back}><X size={16}/></button>
    </div>
    {row && chosen?<div className="xp-guide-body" key={row.id}>
      <h2>{row.name}</h2><p className="xp-address">{row.office.address} · {row.office.city} {row.zip}</p>
      <p className="xp-bin-name"><Color bin={chosen.bin}/>{chosen.bin.label}</p>
      <p className="xp-info">{chosen.bin.info}</p>
      {lens==='practice' && site && <div className="xp-web">
        <button className="xp-link" onClick={()=>showSite(site.offices)}>Map {site.offices.length} offices sharing this site<ArrowUpRight size={14}/></button>
        <p>{site.domain} · Verify each affiliation.</p>
      </div>}
      {lens==='compare' && traits.filter(Boolean).map(id=>{
        const f=row.facts.get(id)
        return <p key={id} className="xp-info"><b>{index.byOption.get(id)?.label}</b> · {f?f.kind==='lead'?'Lead':'Documented':'Unknown'}</p>
      })}
      {ad && <p className="xp-ad">{ad.listing.ad.status==='confirmed_open'?'Employer-confirmed opening':'Current ad'} · {titles[ad.listing.ad.title]}</p>}
      {!!facts?.length && <div className="xp-tags">{facts.slice(0,6).map(([k])=><span key={k}>{index.byOption.get(k)?.label}</span>)}</div>}
      {estimated(row.office) && <p className="xp-info">Estimated map pin. Confirm the address.</p>}
      <div className="xp-actions">
        <button className="xp-primary" onClick={()=>open(row.id,ad?.listing.ad.id)}>Office profile<ArrowUpRight size={15}/></button>
        <button className="xp-alt" aria-pressed={saved} onClick={()=>book.toggle(row.id)}>{saved?<Check size={15}/>:<Bookmark size={15}/>}{saved?'Saved':'Save'}</button>
      </div>
      <div className="xp-actions">
        <button className="xp-link" onClick={()=>zoom(chosen)}><Crosshair size={14}/>Zoom to dot</button>
        <button className="xp-link" onClick={()=>drive(chosen)}><CarFront size={14}/>Drive here</button>
      </div>
    </div>:<div className="xp-guide-body">
      <h2>{amount(dots.length,'office')}</h2>
      <div className="xp-results">{dots.map(({row,bin})=><button key={row.id} onClick={()=>choose(row.id)}>
        <Color bin={bin}/><span><strong>{row.name}</strong><small>{row.office.address} · {row.zip}</small><small>{bin.label}</small></span><ChevronRight size={14}/>
      </button>)}</div>
    </div>}
  </section>
}
export function Stops({stops,current,go,locked}:{stops:Region[];current:string;go:(r:Region)=>void;locked:boolean}) {
  const i=stops.findIndex(r=>r.zip===current)
  return <div className="xp-discover xp-glass">
    <span>{locked?<MapPin size={15}/>:<MousePointer2 size={15}/>}{locked?'Area pinned':'Hover or tap a ZIP'}</span>
    {!!stops.length && <><i/>{stops.length>1 && <div>{stops.map((r,j)=><button key={r.zip} aria-label={'Visit '+r.name+' '+r.zip} title={r.name} aria-pressed={i===j} onClick={()=>go(r)}><i/></button>)}</div>}
      <button className="xp-link" onClick={()=>go(stops[(i+1)%stops.length])}>{i===-1?'Explore highlights':'Next area'}<ChevronRight size={15}/></button></>}
  </div>
}
