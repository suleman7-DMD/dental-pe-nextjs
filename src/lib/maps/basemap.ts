import type { StyleSpecification } from 'maplibre-gl'

export const STREET_STYLE = 'https://tiles.openfreemap.org/styles/positron'

// The office and Census overlays belong to this application. They can still
// be explored when the street tile provider cannot supply its style.
export function regionalStyle(): StyleSpecification {
  return {
    version: 8,
    sources: {
      region: {type:'geojson', data:'/data/land-use/scope.geojson', attribution:'U.S. Census ZIP Code Tabulation Areas'},
    },
    layers: [
      {id:'base',type:'background',paint:{'background-color':'#E9EFEE'}},
      {id:'region',type:'fill',source:'region',paint:{'fill-color':'#FAFAF6'}},
      {id:'outline',type:'line',source:'region',paint:{'line-width':1.2,'line-color':'#B6CBC1'}},
    ],
  }
}

// Keep road names and building outlines visible behind the office layer.
// Do not alter the tile URLs, source attribution or available languages.
export function directoryColors(style:StyleSpecification) {
  const fill:Record<string,string> = {
    park:'#d9ebdb',water:'#b7d9ec',landuse_residential:'#f3f2ed',
    landcover_wood:'#d4e8da',building:'#e4e9eb',
  }
  for (const layer of style.layers) {
    if (layer.type === 'background') layer.paint = {...layer.paint,'background-color':'#f7f8f5'}
    if (layer.type === 'fill' && fill[layer.id]) {
      layer.paint = {...layer.paint,'fill-color':fill[layer.id]}
      if (layer.id==='building') layer.paint['fill-outline-color'] = '#c6d1d7'
    }
    if (layer.id==='waterway' && layer.type === 'line') layer.paint = {...layer.paint,'line-color':'#a2cde2'}
    if (layer.type === 'symbol' && layer.id.startsWith('label_')) {
      layer.paint = {...layer.paint,'text-color':'#4d6474','text-halo-color':'#ffffff','text-halo-width':1.3}
      if (/^label_(?:city|town|village)/.test(layer.id)) {
        // A fixed label directly on a city center often collides with the
        // largest office count. Let the map try the surrounding free space.
        const layout = layer.layout ?? {}
        delete layout['text-anchor']
        delete layout['text-offset']
        delete layout['icon-image']
        delete layout['icon-allow-overlap']
        delete layout['icon-optional']
        delete layout['icon-size']
        layout['text-variable-anchor'] = ['left','right','top','bottom','top-left','top-right','bottom-left','bottom-right']
        layout['text-radial-offset'] = ['interpolate',['linear'],['zoom'],7,2.3,10,1.75,14,.45]
        layout['text-justify'] = 'auto'
        layout['text-padding'] = 3
        if (layer.id.startsWith('label_city')) {
          layout['text-font'] = ['Noto Sans Bold']
          layer.paint['text-color'] = '#2b4b63'
        }
        layer.layout = layout
      }
    }
  }
  return style
}

export async function loadBasemap() {
  try {
    const response = await fetch(STREET_STYLE, { signal: AbortSignal.timeout(4800) })
    if (!response.ok) throw new Error('Street style unavailable')
    const style = await response.json() as StyleSpecification
    if (style.version !== 8 || !style.sources?.openmaptiles || !style.layers?.length) throw new Error('Unrecognized street style')
    return {style:directoryColors(style), reduced:false}
  } catch {
    return {style:regionalStyle(), reduced:true}
  }
}
