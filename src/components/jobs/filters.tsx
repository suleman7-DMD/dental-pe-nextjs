'use client'

import {useId} from 'react'
import {CarFront,ChevronDown,ChevronRight,RotateCcw} from 'lucide-react'
import {center} from '@/lib/opportunities/geography'
import {chooseFlag,defaultSettings,filters,practices,reasons,type Flag,type Settings,type Weights} from '@/lib/jobs/board'
import {Panel} from '../directory/panel'
import {useFinder} from '../opportunities/context'
import {jobKey} from '@/lib/jobs/map'

export function FlagChoice({flag}:{flag:Flag}) {
  const {board:{settings,change,results}}=useFinder()
  const n=results.ranked.filter(m=>m.flags[flag]).length
  const id=useId()
  const label=n+(n===1?' matching ad':' matching ads')
  return <button type="button" className="jc-chip" aria-pressed={settings.flags.includes(flag)}
    aria-label={filters[flag]} aria-describedby={id} data-empty={!n}
    onClick={()=>change({flags:chooseFlag(settings,flag)})}>{filters[flag]}<span aria-hidden="true">{n}</span><small className="sr-only" id={id}>{label}</small></button>
}
function Choices({title,flags}:{title:string;flags:Flag[]}) {
  return <fieldset><legend>{title}</legend>
    <div className="jc-row">{flags.map(id=><FlagChoice flag={id} key={id}/>)}</div>
  </fieldset>
}
export function JobFilters() {
  const {board:{settings:s,results,change,clear,count},close,prefs,index,show}=useFinder()
  const n=results.ranked.length
  const zips=index.regions.filter(r=>!!center(r.zip)).sort((a,b)=>a.zip.localeCompare(b.zip))
  const point=s.centerZip||prefs.home
  return <Panel title="Job filters" close={close} footer={<div className="jc-filter-footer">
    <button className="of-link" onClick={clear}><RotateCcw size={14}/>Reset filters{count?' ('+count+')':''}</button>
    <button className="of-primary" onClick={close}>{n===1?'Show 1 ad':n?'Show '+n+' ads':'Back to results'}</button>
  </div>}>
    <div className="jc-filters">
      <p className="jc-sub" role="status"><strong>{n} of {results.active.length} ads</strong> in your search. Counts show how many also meet each condition. Unknowns stay out.</p>
      <Choices title="Eligibility & support" flags={['class2027','grads','mentorship','site']}/>
      <Choices title="Work schedule" flags={['full','part','contract','weekdays']}/>
      <fieldset><legend>Practice &amp; growth</legend>
        <select aria-label="Practice setting" value={s.practice} onChange={e=>change({practice:e.target.value as Settings['practice']})}>
          {Object.entries(practices).map(([k,v])=><option key={k} value={k}>{v}</option>)}
        </select>
        <div className="jc-row"><FlagChoice flag="ownership"/><FlagChoice flag="paid"/></div>
        <small>A possible buy-in is different from a paid associate-to-owner track.</small>
      </fieldset>
      <fieldset><legend>Pay</legend>
        <div className="jc-row"><FlagChoice flag="guarantee"/></div>
        <div className="jc-fields">
          <label>Compare<select aria-label="Pay basis" value={s.basis} onChange={e=>change({basis:e.target.value as Settings['basis']})}>
            <option value="advertised">Advertised</option><option value="guaranteed">Guaranteed</option>
          </select></label>
          <label>At least ($)<input type="number" min={0} max={2000000} inputMode="decimal" value={s.minimum || ''} placeholder="Any"
            onChange={e=>change({minimum:Math.max(0,Math.min(2_000_000,Number(e.target.value)||0))})}/></label>
          <label>Per<select aria-label="Pay unit" value={s.unit} onChange={e=>change({unit:e.target.value as Settings['unit']})}>
            {['hour','day','week','month','year'].map(u=><option key={u} value={u}>{u}</option>)}
          </select></label>
        </div>
        <small>Uses the bottom of the stated range in the selected unit. Draws never count as guarantees. A guarantee with no amount can pass the first filter only.</small>
      </fieldset>
      <fieldset><legend>Drive &amp; distance</legend>
        <button className="jc-drive" onClick={()=>show('drive')}><CarFront size={17}/>
          {prefs.home?prefs.home+' · '+prefs.morning+' min out / '+prefs.evening+' back':'Set a home and drive limits'}<ChevronRight size={15}/></button>
        <div className="jc-fields jc-geo">
          <label>Radius center<select aria-label="Radius center" value={s.centerZip} onChange={e=>change({centerZip:e.target.value,radius:e.target.value||prefs.home?s.radius:0})}>
            <option value="">{prefs.home?'Home · '+prefs.home:'Choose ZIP'}</option>
            {zips.map(r=><option key={r.zip} value={r.zip}>{r.zip} · {r.name}</option>)}
          </select></label>
          <label>Within (mi)<input disabled={!point} type="number" min={0} max={100} step="any" inputMode="decimal" placeholder="Any" value={s.radius || ''}
            onChange={e=>change({radius:Math.min(100,Math.max(0,Number(e.target.value)||0))})}/></label>
        </div>
        <small>Radius uses straight-line miles from the ZIP reference point. Drive limits use separate static routes without traffic.</small>
      </fieldset>
      <Choices title="Activity & shortlist" flags={['recent','changed','confirmed','saved','uncontacted']}/>
      <small>Recently changed uses {s.period===1?'today':s.period?'the past '+s.period+' days':'all available history'}. Contact stages stay on this device.</small>
      <details className="jc-ranking">
        <summary>Adjust match priorities <ChevronDown size={15}/></summary>
        <p>Each documented signal adds the selected points. Your matching office preferences add one each. No deductions for unknowns. Ties use the latest change, then posting date.</p>
        {(Object.keys(reasons) as (keyof Weights)[]).map(k=>
          <label key={k}>{reasons[k]}<select value={s.weights[k]} onChange={e=>change({weights:{...s.weights,[k]:Number(e.target.value)}})}>
            <option value={0}>Off</option><option value={1}>+1</option><option value={2}>+2</option><option value={3}>+3</option>
          </select></label>)}
        <button className="of-link" onClick={()=>change({weights:defaultSettings.weights})}>Restore default priorities</button>
      </details>
      <fieldset><legend>Hiring Now map</legend>
        <label className="jc-check"><input type="checkbox" checked={s.context} onChange={e=>change({context:e.target.checked})}/> Show offices with unknown hiring</label>
        <div className="jc-map-key">{jobKey.map(k=><span key={k.label}><i style={{backgroundColor:k.color}}/>{k.label}</span>)}</div>
        <small>One color per office, in this order. Gray dots show offices without a current ad inside your area, practice and commute limits. Confirm vacancies directly.</small>
      </fieldset>
    </div>
  </Panel>
}
