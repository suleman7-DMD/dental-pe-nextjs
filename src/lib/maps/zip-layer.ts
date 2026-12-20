import type { Map as MapLibre, ExpressionSpecification } from 'maplibre-gl'
import { income, number, type Market } from '@/lib/directory/markets'
import { escapeHtml } from '@/lib/utils/escape-html'

export const ZIP = {source:'zip-areas', fill:'zip-shading',outline:'zip-selection',edge:'zip-boundaries'}
const ramp = ['#e2eefb','#b6cee4','#749dcc','#4967a6','#253b7a']
export const zipLegend = {
  title:'Residents per listed office',gradient:'linear-gradient(to right,'+ramp.join(',')+')',
  labels:['<1,500','3,000','6,000+'],
}

export function zipColor(m:Market) {
  if (m.residents == null) return '#d2d6d9'
  return ramp[m.residents<1500 ? 0 : m.residents<2500 ? 1 : m.residents<4000 ? 2 : m.residents<6000 ? 3 : 4]
}

export function zipPopup(m:Market) {
  return '<div class="omp"><strong>'+escapeHtml(m.city)+' · '+m.zip+'</strong>'+
    '<span>'+number(m.offices)+' listed '+(m.offices===1 ? 'office' : 'offices')+'</span>'+
    (m.residents ? '<span>'+number(m.residents)+' residents per office</span>' : '')+
    '<span class="omp-sub">Median household income '+income(m)+'</span></div>'
}

function setup(map:MapLibre) {
  const before = map.getStyle().layers.find(layer => layer.type==='symbol' || layer.id==='office-pulse')?.id
  map.addSource(ZIP.source,{type:'geojson',data:'/data/chicago-zctas-2020.geojson',
    attribution:'<a href="https://www.census.gov/programs-surveys/acs">U.S. Census ACS 2020–24</a> · ZCTA'})
  map.addLayer({id:ZIP.fill,type:'fill',source:ZIP.source,paint:{'fill-opacity':0}},before)
  map.addLayer({id:ZIP.edge,type:'line',source:ZIP.source,paint:{'line-opacity':0,
    'line-color':'#436289','line-width':.85}},before)
  map.addLayer({id:ZIP.outline,type:'line',source:ZIP.source,paint:{'line-opacity':.94,
    'line-color':'#125a77','line-width':2,'line-dasharray':[3,1.8]}},before)
}

export function paintZIPs(map:MapLibre,markets:Market[],selected:string,shading:boolean,strength:number) {
  if (!map.getSource(ZIP.source)) {
    if (!markets.length || !selected && !shading) return
    setup(map)
  }
  const focus:ExpressionSpecification = ['==',['get','zip'],selected]
  const include:ExpressionSpecification = ['in',['get','zip'],['literal',markets.map(z=>z.zip)]]
  map.setFilter(ZIP.fill,shading ? include : focus)
  map.setFilter(ZIP.edge,include)
  map.setFilter(ZIP.outline,focus)
  map.setPaintProperty(ZIP.fill,'fill-color',shading && markets.length
    ? ['match',['get','zip'],markets[0].zip,zipColor(markets[0]),...markets.slice(1).flatMap(m => [m.zip,zipColor(m)]),'#d2d6d9'] as ExpressionSpecification
    : '#2fa8bb')
  map.setPaintProperty(ZIP.fill,'fill-opacity',shading ? strength : .12)
  map.setPaintProperty(ZIP.edge,'line-opacity',shading ? .65 : 0)
}
