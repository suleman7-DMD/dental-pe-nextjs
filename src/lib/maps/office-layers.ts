import type { Map as MapLibre, ExpressionSpecification } from 'maplibre-gl'
import { MAP_META, type MapState } from './directory-map'

export const SOURCE = 'offices'
export const L = {
  casing:'office-casing', dots:'office-dots', pulse:'office-pulse', selected:'office-selected',
  hit:'office-hit', count:'office-clusters', labels:'office-names', saved:'office-saved',
} as const
export const CLUSTER_ZOOM = 13
const STATUS_RANK: Record<MapState,number> = {
  unchecked:1,unresolved:2,confirmed:3,supported:1,reviewed:2,direct:3,
}
const STATUS_COLOR = ['match',['get','status'],...Object.entries(MAP_META).flatMap(([s,m]) => [s,m.color]),'#64748B'] as unknown as ExpressionSpecification
const single:ExpressionSpecification = ['!', ['has','point_count']]

export interface MapOffice {
  id:string
  lat:number
  lon:number
  name:string
  address:string
  cityZip:string
  phone:string | null
  status:MapState
  checkedAt:string | null
  approx:boolean
  precision:string
}

export function sharedCoordinates(rows:MapOffice[]) {
  const groups = new Map<string,MapOffice[]>()
  for (const row of rows) {
    const key = row.lon+','+row.lat
    if (!groups.has(key)) groups.set(key,[])
    groups.get(key)!.push(row)
  }
  return [...groups.values()].filter(group => group.length>1)
}

export function selectionTitle(rows:MapOffice[]) {
  if (rows.length <= 1) return 'Practice'
  const same = rows.every(o => o.lon===rows[0].lon && o.lat===rows[0].lat)
  return rows.length + (same ? ' offices at this pin' : ' offices nearby')
}

export function toFeatures(rows:MapOffice[]):GeoJSON.FeatureCollection {
  const shared = new Set(sharedCoordinates(rows).flatMap(group => group.map(o => o.id)))
  return {type:'FeatureCollection',features:rows.map(o => ({
    type:'Feature',geometry:{type:'Point',coordinates:[o.lon,o.lat]},
    properties:{id:o.id,status:o.status,rank:STATUS_RANK[o.status],name:o.name,address:o.address,
      city_zip:o.cityZip,approx:o.approx ? 1 : 0,shared:shared.has(o.id)},
  }))}
}

export function dotRadius(boost:number,extra=0): ExpressionSpecification {
  const hover = ['case',['boolean',['feature-state','hover'],false],1.35,1]
  const stops = [[7,1.65],[10,3.8],[12,5.5],[14,7],[17,9.5]]
  return ['interpolate',['linear'],['zoom'],...stops.flatMap(([z,r]) =>
    [z,['+',['*',r+boost,hover],extra]])] as unknown as ExpressionSpecification
}

// Render each distinct count once per map. Cluster numbers remain readable if
// an external font server is unavailable. Markers are anchored to the real
// points at street scale, even when many different suites share a coordinate.
export function clusterRadius(count:number) {
  return count<10 ? 13 : count<30 ? 15 : count<100 ? 17 : count<300 ? 20 : 22
}

function badge(count:number) {
  const radius = clusterRadius(count)
  const size = 2*(radius+5)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size*2
  const g=canvas.getContext('2d')!
  g.scale(2,2)
  g.translate(size/2,size/2)
  g.beginPath()
  g.fillStyle = '#173c5030'
  g.arc(0,0,radius+4,0,2*Math.PI)
  g.fill()
  g.beginPath()
  g.fillStyle = count<10 ? '#00877e' : count<30 ? '#00746d' : count<100 ? '#075d64' : '#133f52'
  g.arc(0,0,radius,0,2*Math.PI)
  g.fill()
  g.lineWidth = 1.8
  g.strokeStyle = '#fff'
  g.stroke()
  g.font = 'bold '+(count<10 ? 12 : count<100 ? 12.5 : 14)+'px system-ui,sans-serif'
  g.fillStyle = 'white'
  g.textBaseline = 'middle'
  g.textAlign = 'center'
  g.fillText(String(count),0,.6)
  return g.getImageData(0,0,canvas.width,canvas.height)
}

export function addOfficeLayers(map:MapLibre,rows:MapOffice[],text:boolean) {
  map.addSource(SOURCE,{type:'geojson',data:toFeatures(rows),promoteId:'id',cluster:false,
    clusterRadius:52,clusterMaxZoom:CLUSTER_ZOOM,clusterMinPoints:2})
  map.on('styleimagemissing',({id}) => {
    if (!/^office-count-\d{1,5}$/.test(id) || map.hasImage(id)) return
    map.addImage(id,badge(Number(id.slice(13))),{pixelRatio:2})
  })
  map.addLayer({id:L.pulse,type:'circle',source:SOURCE,filter:['in',['get','id'],['literal',[]]],
    paint:{'circle-radius':10,'circle-color':'rgba(0,0,0,0)','circle-stroke-color':STATUS_COLOR,'circle-stroke-width':3,'circle-stroke-opacity':.8}})
  map.addLayer({id:L.casing,type:'circle',source:SOURCE,filter:single,layout:{'circle-sort-key':['get','rank']},
    paint:{'circle-radius':dotRadius(0,3),'circle-color':'#193a50','circle-opacity':.2,'circle-blur':.22}})
  map.addLayer({id:L.dots,type:'circle',source:SOURCE,filter:single,layout:{'circle-sort-key':['get','rank']},
    paint:{'circle-radius':dotRadius(0),'circle-color':STATUS_COLOR,'circle-stroke-color':'#fff','circle-stroke-width':['interpolate',['linear'],['zoom'],7,.55,13,1.65]}})
  for (const id of [L.saved,L.selected]) {
    map.addLayer({id,type:'circle',source:SOURCE,filter:['in',['get','id'],['literal',[]]],
      paint:{'circle-radius':dotRadius(0,id===L.saved ? 3.5 : 6),'circle-color':'rgba(0,0,0,0)',
        'circle-stroke-color':id===L.saved ? '#de8200' : '#102e45','circle-stroke-width':2.5}})
  }
  map.addLayer({id:L.hit,type:'circle',source:SOURCE,filter:single,paint:{
    'circle-radius':['interpolate',['linear'],['zoom'],8,4,14,17],'circle-opacity':0}})
  map.addLayer({id:L.count,type:'symbol',source:SOURCE,filter:['has','point_count'],
    layout:{'icon-image':['concat','office-count-',['to-string',['get','point_count']]],
      'icon-allow-overlap':true,'icon-ignore-placement':false,'icon-padding':0,
      'symbol-sort-key':['get','point_count']}})
  if (text) {
    map.addLayer({id:L.labels,type:'symbol',source:SOURCE,minzoom:14.35,
      filter:['all',single,['==',['get','shared'],false]],
      layout:{'text-field':['get','name'],'text-font':['Noto Sans Bold'],'text-max-width':13,'text-line-height':1.15,
        'text-size':['interpolate',['linear'],['zoom'],14,11,17,13],
        'text-variable-anchor':['left','right','bottom','top'],'text-radial-offset':1.2,
        'text-justify':'auto','text-padding':5,'symbol-sort-key':['-',['get','rank']]},
      paint:{'text-color':'#17384c','text-halo-color':'#ffffff','text-halo-width':2}})
  }
}
