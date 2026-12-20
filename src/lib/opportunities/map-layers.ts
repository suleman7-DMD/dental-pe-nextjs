import type {ExpressionSpecification as Expr, Map as MapLibre, StyleSpecification, GeoJSONSource} from 'maplibre-gl'
import type {MapData} from './colors'
import {circleShape} from './geography'
import {areaColor} from './colors'
import type {Search} from './recommend'

export const L = {fill:'areas',line:'boundaries',selected:'target',dot:'practices',saved:'bookmarks',hit:'details',names:'names',focus:'current'}

export function mapStyle(style: StyleSpecification) {
  for (const layer of style.layers) {
    if (layer.type === 'background') layer.paint = {...layer.paint,'background-color':'#f5f5ef'}
    if (layer.type === 'fill') {
      const colors:Record<string,string> = {water:'#b6dced',landuse_residential:'#f2f1ea',landcover_wood:'#d2e7cd',park:'#d7eacf'}
      if (colors[layer.id]) layer.paint = {...layer.paint, 'fill-color':colors[layer.id]}
    }
    if (layer.type === 'line' && /highway_.*inner/.test(layer.id)) {
      layer.paint = {...layer.paint,'line-color':'#fffdf9'}
    }
    if (layer.type === 'line' && /highway_motorway.*casing/.test(layer.id)) {
      layer.paint = {...layer.paint,'line-color':'#e2cfac'}
    }
    if (layer.type === 'symbol' && layer.id.startsWith('label_')) {
      layer.paint = {...layer.paint,'text-color':'#425b64','text-halo-color':'#fff','text-halo-width':1.5}
    }
  }
  return style
}

const radius = (amount=0):Expr => ['interpolate',['linear'],['zoom'],
  ...[[6,1.6],[8,3.1],[10,4.1],[12.5,5.7],[16,8.2]].flatMap(([zoom,size]) => [zoom,
    ['+',amount,['case',['get','hot'],size+2.3,['get','quiet'],size*.72,['get','context'],size*(zoom<=10?.54:1),size]]])
] as Expr
const noIds:Expr = ['in',['get','id'],['literal',[]]]
export function createLayers(map: MapLibre, data: MapData) {
  const before = map.getStyle().layers.find(l => l.type === 'symbol')?.id
  map.addSource('area-shapes',{type:'geojson',data:'/data/chicago-zctas-2020.geojson',attribution:'U.S. Census Bureau'})
  map.addLayer({id:L.fill,type:'fill',source:'area-shapes',paint:{'fill-color':'#108875','fill-opacity':.01}},before)
  map.addLayer({id:L.line,type:'line',source:'area-shapes',paint:{'line-color':'#738f93','line-opacity':.28,'line-width':.6}},before)
  map.addLayer({id:L.selected,type:'line',source:'area-shapes',filter:['==',['get','zip'],''],
    paint:{'line-color':'#007362','line-width':2}},before)
  map.addSource('study-radius',{type:'geojson',data:circleShape('')})
  map.addLayer({id:'four-miles',type:'line',source:'study-radius',
    paint:{'line-color':'#2e2862','line-dasharray':[3,2],'line-width':2.4}},before)
  map.addSource('office-points',{type:'geojson',data:data.dots,promoteId:'id',maxzoom:17,buffer:64})
  map.addLayer({id:L.dot, type:'circle',source:'office-points',layout:{'circle-sort-key':['get','rank']},paint:{
    'circle-radius':radius(), 'circle-color':['case',['get','ring'],'#fff',['get','color']],
    'circle-stroke-color':['case',['get','ring'],['get','color'],'#ffffff'],
    'circle-stroke-width':['case',['get','ring'],2,['get','quiet'],.55,1],
    'circle-opacity':['case',['get','outside'],.48,['get','quiet'],.72,['get','context'],.76,.98],
    'circle-stroke-opacity':['case',['get','outside'],.35,.95],
  }})
  for (const id of [L.saved,L.focus]) map.addLayer({id,type:'circle',source:'office-points',filter:noIds,paint:{
    'circle-radius':radius(id === L.saved ? 3 : 6), 'circle-color':'#fff','circle-opacity':0,
    'circle-stroke-color':id === L.saved ? '#b77912' : '#102f3e','circle-stroke-width':id === L.saved ? 2 : 3,
  }})
  map.addLayer({id:L.hit,type:'circle',source:'office-points',layout:{'circle-sort-key':['get','rank']},
    paint:{'circle-radius':['interpolate',['linear'],['zoom'],7,5,11,9,14,15],'circle-opacity':0}})
  if (map.getStyle().glyphs) map.addLayer({id:L.names,type:'symbol',source:'office-points',minzoom:12.7,
    layout:{'text-field':['case',['>',['get','atPin'],1],['concat',['to-string',['get','atPin']],' offices here'],['get','name']],
      'text-font':['Noto Sans Bold'],'text-size':['interpolate',['linear'],['zoom'],13,11,16,13],
      'text-padding':5, 'text-max-width':13, 'text-variable-anchor':['left','right','top','bottom'],
      'text-radial-offset':1.2,'text-justify':'auto','symbol-sort-key':['-',['get','rank']]},
    paint:{'text-color':'#143c47','text-halo-color':'white','text-halo-width':2}})
}

export function paintAreas(map:MapLibre, search:Search, supply:boolean, active:string,jobs?:{zip:string;radius:number}) {
  const selected = active ? [active] : search.picks.map(r => r.zip)
  const emphasis:Expr = ['in',['get','zip'],['literal',selected]]
  const scope:Expr = ['in',['get','zip'],['literal',search.results.filter(r=>!jobs || r.matches.length).map(r => r.zip)]]
  map.setFilter(L.fill,scope)
  map.setFilter(L.line,scope)
  map.setFilter(L.selected,emphasis)
  const ring = supply && search.byZip.get(active)?.radius ? active : ''
  map.getSource<GeoJSONSource>('study-radius')?.setData(jobs?.radius?circleShape(jobs.zip,jobs.radius):circleShape(ring))
  map.setPaintProperty(L.selected,'line-width',active ? 2.4 : 1.6)
  map.setPaintProperty(L.fill,'fill-color', supply && search.results.length ?
    ['match',['get','zip'],...search.results.flatMap(r => [r.zip,areaColor(r)]),'#e4e6e2'] as unknown as Expr : '#008473')
  map.setPaintProperty(L.fill,'fill-opacity', supply ? .56 : ['case',emphasis,.15,jobs?.07:.006])
  map.setPaintProperty(L.line,'line-opacity',supply ? .45 : ['interpolate',['linear'],['zoom'],7,.04,10,.19,14,.35])
}

// Markers are offsets from real locations, joined to the original pin by a
// short line. Try more placements before dropping a label on a small screen.
export interface Point {x:number; y:number}
export interface Box {left:number; top:number; width:number; height:number}
export function placeTag(point:Point, size:{width:number; height:number}, bounds:Box, used:Box[], compact=false) {
  const {x,y} = point
  const {width:w,height:h} = size
  let winner:Box | undefined, best = Infinity
  // Reserve a middle row for an adjacent or coincident tag. This also
  // keeps the anchor itself visible between the top and bottom rows.
  for (const gap of [Math.ceil(h/2)+5,10,30,48,72,100]) {
    for (const [dx,dy] of [[-w/2,-h-gap],[-w/2,gap],[gap,-h/2],[-gap-w,-h/2],
      [-w+14,-h-gap],[-14,-h-gap],[-w+14,gap],[-14,gap]]) {
      const left = Math.max(bounds.left,Math.min(x+dx, bounds.left+bounds.width-w))
      const top = Math.max(bounds.top,Math.min(y+dy,bounds.top+bounds.height-h))
      const box = {left,top,width:w,height:h}
      if (used.some(b => left < b.left+b.width+4 && left+w+4 > b.left && top < b.top+b.height+4 && top+h+4 > b.top)) continue
      const distance = Math.hypot(Math.max(left-x,x-left-w,0),Math.max(top-y,y-top-h,0))
      const cost = Math.abs(10-distance) + gap*.25 + (distance<5 ? 30 : 0) + Math.abs(left+w/2-x)*.08 +
        (compact ? Math.abs(top+h/2-y)*.8 : 0)
      if (cost < best) {best=cost;winner=box}
    }
    if (winner && !compact) break
  }
  if (winner) used.push(winner)
  return winner
}
