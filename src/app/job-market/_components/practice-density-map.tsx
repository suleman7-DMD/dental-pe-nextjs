'use client'
import { loadBasemap } from '@/lib/maps/basemap'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { estimated, geoLabel, lastEvidence, shortDate } from '@/lib/directory/edition'
import type maplibregl from 'maplibre-gl'
import { L, SOURCE, CLUSTER_ZOOM, addOfficeLayers, dotRadius, selectionTitle, sharedCoordinates, toFeatures, type MapOffice } from '@/lib/maps/office-layers'
import { ZIP, paintZIPs, zipLegend, zipPopup } from '@/lib/maps/zip-layer'
import { number, type Market } from '@/lib/directory/markets'
import './office-map.css'
import { ArrowUpRight, Bookmark, Car, ChevronRight, Layers, List, LocateFixed, Maximize2, Minimize2, Phone, X } from 'lucide-react'
import { getOfficeCoordinates } from '@/lib/utils/directory-visibility'
import { displayName } from '@/lib/census/display-name'
import { escapeHtml } from '@/lib/utils/escape-html'
import { changedStatuses, MAP_META, MAP_STATES, mapRoster, mapState, type MapState } from '@/lib/maps/directory-map'
import type { LiveOffice as Practice } from '@/lib/directory/live-directory'
import { POPULATION_BOUNDS, POPULATION_GRADIENT, POPULATION_LAYER_ID, POPULATION_LEGEND,
  POPULATION_MAX_ZOOM, POPULATION_MIN_ZOOM, POPULATION_SOURCE_ID } from '@/lib/maps/population-density'
import { acsNumber, formatSocioeconomicValue, socioeconomicColor, socioeconomicValue,
  SOCIOECONOMIC_DATA, SOCIOECONOMIC_LAYER, SOCIOECONOMIC_METRICS, SOCIOECONOMIC_SOURCE,
  type SocioeconomicMetric } from '@/lib/maps/socioeconomic'

import { attachLandUse, type LandUseStatus } from '@/lib/maps/land-use-layer'
import type { LandUseMode } from '@/lib/maps/land-use'
import { LandUseLegend } from '@/components/maps/land-use-legend'
import { CatchmentWorkbench } from '@/components/maps/catchment-workbench'
import type { CatchmentNode } from '@/lib/maps/catchment'
import { CommutePlanner } from '@/components/maps/commute-planner'

// ────────────────────────────────────────────────────────────────────────────
// Types
// ────────────────────────────────────────────────────────────────────────────

interface PracticeDensityMapProps {
  practices: Practice[]
  /** Catchment counts always use the complete live feed, before search/area filters. */
  allPractices?: Practice[]
  centerLat: number
  centerLon: number
  /** Live feed metadata, shown on the map so the dots' freshness is visible. */
  syncedAt?: string
  refreshing?: boolean
  stale?: boolean
  onOpenOffice?: (id: string) => void
  searchKey?: string
  markets?: Market[]
  pin?: string
  zip?: string
  onZip?: (zip:string)=>void
  savedIds?: Set<string>
  onSave?: (id:string)=>void
  providerResearch?: unknown
  researchFilter?: unknown
  onResearchFilterChange?: unknown
}
type Interactions = Pick<PracticeDensityMapProps,'markets'|'zip'|'pin'|'onZip'|'savedIds'|'onSave'>
type ContextLayer = 'none' | 'zips' | 'population' | 'landuse' | SocioeconomicMetric

const FRESH_MS = 90_000

const LAYER_OPTIONS: { id: ContextLayer; label: string; swatch: string }[] = [
  { id: 'none', label: 'Practices only', swatch: 'linear-gradient(135deg,#F4F3EE,#E4E2DA)' },
  { id:'zips', label:'Residents per office', swatch:zipLegend.gradient },
  { id: 'population', label: 'Population density', swatch: 'linear-gradient(to right,#5fafb9,#1e699b,#4b0f96,#f0468c,#ffdc32)' },
  { id: 'landuse', label: 'Land use · homes & landscape', swatch: 'linear-gradient(120deg,#b09ada 0%,#b09ada 35%,#86b9a6 35%,#86b9a6 65%,#e6ae67 65%,#7d91a5 100%)' },
  { id: 'income', label: SOCIOECONOMIC_METRICS.income.label, swatch: `linear-gradient(to right,${SOCIOECONOMIC_METRICS.income.colors.join(',')})` },
  { id: 'education', label: SOCIOECONOMIC_METRICS.education.label, swatch: `linear-gradient(to right,${SOCIOECONOMIC_METRICS.education.colors.join(',')})` },
]

function isTouchOnly() {
  return typeof window !== 'undefined' && !window.matchMedia('(hover: hover)').matches
}

// ────────────────────────────────────────────────────────────────────────────
// Inner map — every dot is rendered once; filters and styling run on the GPU
// so status toggles and live refreshes never rebuild the map.
// ────────────────────────────────────────────────────────────────────────────

function OfficeMap({
  offices, searchKey, centerLat, centerLon, fresh, onOpenPractice, syncedAt, refreshing, stale, newsCount, onDismissNews, studyRows,
  markets,zip='',pin,onZip,savedIds,onSave,
}: Interactions & {
  studyRows: Practice[]
  offices: MapOffice[]
  searchKey: string
  centerLat: number
  centerLon: number
  fresh: string[]
  onOpenPractice: (locationId: string) => void
  syncedAt?: string
  refreshing?: boolean
  stale?: boolean
  newsCount: number
  onDismissNews: () => void
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const [catchmentOpen,setCatchmentOpen] = useState(false)
  const [marketFocus,setMarketFocus] = useState('')
  const [zipFailed,setZipFailed] = useState(false)
  const officesRef = useRef(offices)
  officesRef.current = offices
  const hoverPopupRef = useRef<maplibregl.Popup | null>(null)
  const tractPopupRef = useRef<maplibregl.Popup | null>(null)
  const hoveredRef = useRef<string | null>(null)

  const [ready, setReady] = useState(false)
  const [reduced, setReduced] = useState(false)
  const [mapError, setMapError] = useState(false)
  const states: readonly MapState[] = studyRows.some(p => p.proof) || !studyRows.length
    ? MAP_STATES : ['confirmed', 'unresolved', 'unchecked']
  const [active, setActive] = useState<MapState[]>([...states])
  const [selection, setSelection] = useState<string[]>([])
  const [expanded, setExpanded] = useState(false)
  const [layerPanel, setLayerPanel] = useState(false)
  const [contextLayer, setContextLayer] = useState<ContextLayer>('none')
  const [landUseMode, setLandUseMode] = useState<LandUseMode>('full')
  const [landUseStatus, setLandUseStatus] = useState<LandUseStatus>('idle')
  const landUseRef = useRef<ReturnType<typeof attachLandUse> | null>(null)
  const landUseOn = contextLayer === 'landuse'
  const [strength, setStrength] = useState(0.5)
  const [showDots, setShowDots] = useState(true)
  const [groupDots, setGroupDots] = useState(false)
  const [populationStatus, setPopulationStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [acsStatus, setAcsStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [visibleIds, setVisibleIds] = useState<string[]>([])
  const [listOpen, setListOpen] = useState(false)
  const pickingRef = useRef(false)
  const [catchmentRequest, setCatchmentRequest] = useState<CatchmentNode | null>(null)
  const [commuteOpen, setCommuteOpen] = useState(false)
  const [commuteWork, setCommuteWork] = useState<CatchmentNode | null>(null)

  const populationOn = contextLayer === 'population'
  const metric: SocioeconomicMetric | null = contextLayer === 'income' || contextLayer === 'education' ? contextLayer : null
  const layerOn = contextLayer !== 'none'
  const shade = contextLayer==='zips'
  const focus = markets?.find(m => m.zip===(marketFocus || zip))
  const selectedArea = markets?.find(m => m.zip===zip)
  const presentation = useRef({ populationOn, metric, strength, landUseOn, landUseMode, markets, shade, zip })
  presentation.current = { populationOn, metric, strength, landUseOn, landUseMode, markets, shade, zip }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const layer = params.get('mapLayer')
    if (layer && LAYER_OPTIONS.some(o => o.id === layer)) setContextLayer(layer as ContextLayer)
    const mode = params.get('landUse')
    if (mode && ['homes', 'full', 'sites'].includes(mode)) setLandUseMode(mode as LandUseMode)
  }, [])
  function chooseContext(layer: ContextLayer, mode = landUseMode) {
    setContextLayer(layer); setLandUseMode(mode); setMarketFocus('')
    const url = new URL(window.location.href)
    url.searchParams.set('mapLayer', layer)
    if (layer === 'landuse') url.searchParams.set('landUse', mode)
    else url.searchParams.delete('landUse')
    window.history.replaceState(window.history.state, '', url)
  }

  const byId = useMemo(() => new Map(offices.map(o => [o.id, o])), [offices])
  const activeSet = useMemo(() => new Set(active), [active])
  const shown = useMemo(() => offices.filter(o => activeSet.has(o.status)),[offices,activeSet])
  const selectedOffices = selection.map(id => byId.get(id)).filter((o): o is MapOffice => !!o && activeSet.has(o.status))
  const visibleOffices = useMemo(() => visibleIds.map(id => byId.get(id)).filter((o): o is MapOffice => !!o && activeSet.has(o.status))
    .sort((a, b) => a.name.localeCompare(b.name)), [visibleIds, byId, activeSet])
  const counts = useMemo(() => {
    const counts = { direct: 0, reviewed: 0, supported: 0, confirmed: 0, unresolved: 0, unchecked: 0 }
    for (const office of offices) counts[office.status]++
    return counts
  }, [offices])
  const visibleCounts = useMemo(() => {
    const c = { direct: 0, reviewed: 0, supported: 0, confirmed: 0, unresolved: 0, unchecked: 0 }
    for (const id of visibleIds) { const o = byId.get(id); if (o) c[o.status]++ }
    return c
  }, [visibleIds, byId])
  const shownTotal = active.reduce((n, s) => n + counts[s], 0)

  const updateViewport = useCallback(() => {
    const map = mapRef.current
    if (!map) return
    const bounds = map.getBounds()
    if (!bounds) return
    setVisibleIds(officesRef.current.filter(o => bounds.contains([o.lon, o.lat])).map(o => o.id))
  }, [])

  const fitTo = useCallback((rows:MapOffice[], animate=true, bounds?:number[]) => {
    const map = mapRef.current
    if (!map || (!rows.length && !bounds)) return
    const duration = animate ? 470 : 0
    const lons = rows.map(o => o.lon), lats = rows.map(o => o.lat)
    if (bounds) {lons.push(bounds[0],bounds[2]);lats.push(bounds[1],bounds[3])}
    if (Math.min(...lons)===Math.max(...lons) && Math.min(...lats)===Math.max(...lats)) {
      map.easeTo({center:[lons[0],lats[0]],zoom:16,duration})
      return
    }
    const box = map.getContainer()
    const mobile = box.clientWidth < 690
    const pad = Math.min(mobile ? 26 : 44,Math.floor(Math.min(box.clientHeight,box.clientWidth)/9))
    map.fitBounds([[Math.min(...lons),Math.min(...lats)],[Math.max(...lons),Math.max(...lats)]],
      {padding:{top:pad+25,bottom:pad+38,left:pad,right:mobile?pad+20:72},maxZoom:16,duration})
  },[])

  // ── Create the map once per area ─────────────────────────────────────────
  useEffect(() => {
    if (!containerRef.current) return
    let map: maplibregl.Map | null = null
    let cancelled = false
    let populationFailed = false
    let acsFailed = false
    setReady(false); setMapError(false); setPopulationStatus('loading'); setAcsStatus('loading')

    const init = async () => {
      const maplibregl = (await import('maplibre-gl')).default
      await import('maplibre-gl/dist/maplibre-gl.css')
      const {style, reduced: degraded} = await loadBasemap()
      if (cancelled || !containerRef.current) return
      setReduced(degraded)

      map = new maplibregl.Map({
        container: containerRef.current,
        style,
        center: [centerLon, centerLat],
        zoom: 9, minZoom:5, maxZoom:19, renderWorldCopies:false,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
      })
      mapRef.current = map
      map.touchZoomRotate.disableRotation()
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right')
      map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right')

      map.on('error', e => {
        const sourceId = (e as unknown as { sourceId?: string }).sourceId
        const message = e.error?.message ?? ''
        if (sourceId===ZIP.source || message.includes('chicago-zctas-2020')) setZipFailed(true)
        if (sourceId === POPULATION_SOURCE_ID || message.includes('/api/population-tiles/')) {
          populationFailed = true
          if (!cancelled) setPopulationStatus('error')
        }
        if (sourceId === SOCIOECONOMIC_SOURCE || message.includes(SOCIOECONOMIC_DATA)) {
          acsFailed = true
          if (!cancelled) setAcsStatus('error')
        }
        if (sourceId === 'openmaptiles' || message.includes('tiles.openfreemap.org')) setReduced(true)
      })
      map.on('sourcedata', e => {
        if (e.sourceId === POPULATION_SOURCE_ID && e.isSourceLoaded && !populationFailed && !cancelled) setPopulationStatus('ready')
        if (e.sourceId === SOCIOECONOMIC_SOURCE && e.isSourceLoaded && !acsFailed && !cancelled) setAcsStatus('ready')
      })

      map.on('load', () => {
        if (!map) return
        const firstLabel = map.getStyle().layers.find(layer => layer.type === 'symbol')?.id
        const p = presentation.current

        // Context layers sit under basemap labels and far under the dots.
        map.addSource(POPULATION_SOURCE_ID, {
          type: 'raster', tiles: [`${window.location.origin}/api/population-tiles/{z}/{x}/{y}`],
          tileSize: 256, bounds: POPULATION_BOUNDS, minzoom: POPULATION_MIN_ZOOM, maxzoom: POPULATION_MAX_ZOOM,
          attribution: '<a href="https://www.worldpop.org/">WorldPop 2026</a> · <a href="https://citydensity.com/city/chicago-united-states">CityDensity tiles</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>',
        })
        map.addLayer({ id: POPULATION_LAYER_ID, type: 'raster', source: POPULATION_SOURCE_ID,
          layout: { visibility: p.populationOn ? 'visible' : 'none' },
          paint: { 'raster-opacity': p.strength, 'raster-resampling': 'linear' } }, firstLabel)
        map.addSource(SOCIOECONOMIC_SOURCE, { type: 'geojson', data: SOCIOECONOMIC_DATA,
          attribution: '<a href="https://www.census.gov/programs-surveys/acs">U.S. Census ACS 2020–2024</a> · <a href="https://www.arcgis.com/home/item.html?id=c9faa265b82848498bc0a8390c0afa65">Esri</a>' })
        map.addLayer({ id: SOCIOECONOMIC_LAYER, type: 'fill', source: SOCIOECONOMIC_SOURCE,
          layout: { visibility: p.metric ? 'visible' : 'none' },
          paint: { 'fill-color': socioeconomicColor(p.metric ?? 'income'), 'fill-opacity': p.strength, 'fill-outline-color': 'rgba(80,80,80,0.2)' } }, firstLabel)

        landUseRef.current = attachLandUse(map, maplibregl, value => { if (!cancelled) setLandUseStatus(value) }, L.hit)
        landUseRef.current.set({ mode: p.landUseOn ? p.landUseMode : null, opacity: p.strength })

        addOfficeLayers(map,officesRef.current,!!style.glyphs)
        const hoverPopup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 12, maxWidth: '260px', className: 'office-map-popup' })
        hoverPopupRef.current = hoverPopup
        const tractPopup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, maxWidth: '280px', className: 'office-map-popup' })
        tractPopupRef.current = tractPopup

        const setHover = (id: string | null) => {
          if (!map || hoveredRef.current === id) return
          if (hoveredRef.current) map.setFeatureState({ source: SOURCE, id: hoveredRef.current }, { hover: false })
          hoveredRef.current = id
          if (id) map.setFeatureState({ source: SOURCE, id }, { hover: true })
        }
        map.on('mousemove', L.hit, e => {
          if (!map || isTouchOnly() || !e.features?.[0]) return
          tractPopup.remove()
          map.getCanvas().style.cursor = 'pointer'
          const f = e.features[0], props = f.properties ?? {}
          setHover(String(props.id))
          const meta = MAP_META[props.status as MapState] ?? MAP_META.unchecked
          hoverPopup.setLngLat((f.geometry as GeoJSON.Point).coordinates as [number, number]).setHTML(
            `<div class="omp"><span class="omp-status" style="color:${meta.color}"><i style="background:${meta.color}"></i>${escapeHtml(meta.label)}</span>
            <strong>${escapeHtml(props.name)}</strong><span class="omp-sub">${escapeHtml(props.address)} · ${escapeHtml(props.city_zip)}</span></div>`).addTo(map)
        })
        map.on('mouseleave', L.hit, () => {
          if (!map) return
          map.getCanvas().style.cursor = ''
          setHover(null)
          hoverPopup.remove()
        })
        map.on('mousemove', SOCIOECONOMIC_LAYER, e => {
          const m = presentation.current.metric
          if (!map || !m || isTouchOnly() || !e.features?.[0] || map.queryRenderedFeatures(e.point, { layers: [L.hit] }).length) { tractPopup.remove(); return }
          const props = e.features[0].properties ?? {}
          const config = SOCIOECONOMIC_METRICS[m]
          const value = socioeconomicValue(props, m)
          const moe = value === null ? null : acsNumber(props[config.moe])
          const margin = moe === null ? 'Margin of error unavailable' : m === 'income'
            ? `±$${Math.round(moe).toLocaleString('en-US')} (90% MOE)` : `±${moe.toFixed(1)} pts (90% MOE)`
          tractPopup.setLngLat(e.lngLat).setHTML(`<div class="omp"><span class="omp-sub">${escapeHtml(props.NAME)} · ${escapeHtml(props.County)}</span>
            <strong>${escapeHtml(formatSocioeconomicValue(value, m))}</strong><span class="omp-sub">${escapeHtml(config.label)} · ${escapeHtml(margin)}</span></div>`).addTo(map)
        })
        map.on('mouseleave', SOCIOECONOMIC_LAYER, () => tractPopup.remove())
        map.on('movestart', () => { tractPopup.remove();hoverPopup.remove();setHover(null) })
        map.on('mouseenter', L.count, () => {
          if (!map || pickingRef.current) return
          map.getCanvas().style.cursor='pointer'
          hoverPopup.remove()
          tractPopup.remove()
        })
        map.on('mouseleave',L.count,() => { if (map) map.getCanvas().style.cursor='' })
        map.on('mousemove',e => {
          if (!map || !presentation.current.shade || !map.getLayer(ZIP.fill) || isTouchOnly()) return
          const hits=map.queryRenderedFeatures(e.point,{layers:[ZIP.fill,L.hit,L.count]})
          const hit=hits[0]
          const area = hit?.layer.id===ZIP.fill && presentation.current.markets?.find(m=>m.zip===hit.properties.zip)
          if (area) tractPopup.setLngLat(e.lngLat).setHTML(zipPopup(area)).addTo(map)
          else tractPopup.remove()
        })
        map.on('mouseout',()=>{tractPopup.remove();hoverPopup.remove()})

        // Tap/click selects every overlapping office rather than silently opening one.
        map.on('click', e => {
          if (!map) return
          hoverPopup.remove(); tractPopup.remove()
          if (pickingRef.current) return
          const layers=[L.hit,L.count,...(map.getLayer(L.labels) ? [L.labels] : [])]
          const hits=map.queryRenderedFeatures(e.point,{layers})
          const cluster=hits.find(f=>f.layer.id===L.count)
          if (cluster) {
            const source=map.getSource(SOURCE) as maplibregl.GeoJSONSource
            const center=(cluster.geometry as GeoJSON.Point).coordinates as [number,number]
            setSelection([]);setMarketFocus('');setListOpen(false)
            void source.getClusterExpansionZoom(cluster.properties.cluster_id).then(zoom => {
              if (cancelled || !map) return
              map.easeTo({center,zoom:zoom>CLUSTER_ZOOM ? 15.4 : Math.max(zoom+.3,map.getZoom()+1),duration:490})
            }).catch(()=>{ if (map && !cancelled) map.zoomIn() })
            return
          }
          if (presentation.current.shade && map.getLayer(ZIP.fill)) {
            const area = hits.length ? null : map.queryRenderedFeatures(e.point,{layers:[ZIP.fill]})[0]
            setMarketFocus(area?.properties.zip || '')
            if (area) {setSelection([]);setListOpen(false);return}
          }
          const ids = [...new Set(hits
            .map(f => { const [x, y] = (f.geometry as GeoJSON.Point).coordinates; const q = map!.project([x, y]); return { id: f.properties?.id, d: (q.x - e.point.x) ** 2 + (q.y - e.point.y) ** 2 } })
            .sort((a, b) => a.d - b.d).map(h => h.id).filter((id): id is string => typeof id === 'string' && !!id))]
          // A tap on a crowded cluster zooms in instead of listing dozens of offices.
          if (ids.length > 6 && map.getZoom() < 14) { setSelection([]); map.easeTo({ center: e.lngLat, zoom: Math.min(map.getZoom() + 2.5, 15), duration: 500 }); return }
          if (ids.length) {setListOpen(false);setLayerPanel(false)}
          if (ids.length === 1) {
            const entry=officesRef.current.find(p=>p.id===ids[0])
            if (entry) map.easeTo({center:[entry.lon,entry.lat],duration:300,
              offset:map.getContainer().clientWidth<640 ? [0,-map.getContainer().clientHeight*.19] : [0,0]})
          }
          setSelection(ids)
        })

        map.on('moveend', updateViewport)
        setReady(true)
        fitTo(officesRef.current,false,p.markets?.find(m => m.zip===p.zip)?.bounds)
        updateViewport()
      })
    }

    init().catch(() => { if (!cancelled) setMapError(true) })
    return () => {
      cancelled = true
      hoverPopupRef.current?.remove(); tractPopupRef.current?.remove()
      landUseRef.current?.destroy()
      landUseRef.current = null
      map?.remove()
      mapRef.current = null
      hoveredRef.current = null
    }
  }, [centerLat, centerLon, fitTo, updateViewport])

  // Keep the canvas sized to its box through expand/collapse and rotation.
  useEffect(() => {
    const el = containerRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => { mapRef.current?.resize(); updateViewport() })
    ro.observe(el)
    return () => ro.disconnect()
  }, [updateViewport])

  // ── Live data: swap the source in place ─────────────────────────────────
  useEffect(() => {
    const source = mapRef.current?.getSource(SOURCE) as maplibregl.GeoJSONSource | undefined
    if (!source) return
    // Cluster the actual selection. A paint-only filter would count hidden offices.
    source.setData(toFeatures(shown))
    hoveredRef.current = null
    updateViewport()
  }, [shown, ready, updateViewport])

  useEffect(() => {
    const source = mapRef.current?.getSource(SOURCE) as maplibregl.GeoJSONSource | undefined
    if (source && ready) source.setClusterOptions({cluster:groupDots && !catchmentOpen})
  },[ready,catchmentOpen,groupDots])

  useEffect(() => {
    const map=mapRef.current
    if (map && ready) paintZIPs(map,markets || [],marketFocus || zip,shade,strength)
  },[markets,ready,zip,marketFocus,shade,strength])

  // Follow deliberate searches. Background refreshes leave the viewport alone.
  useEffect(() => {
    if (!ready || catchmentOpen || commuteOpen) return
    const timeout = setTimeout(() => {
      const rows = officesRef.current
      const target = pin ? rows.find(o => o.id===pin) : rows.length===1 ? rows[0] : undefined
      setMarketFocus('')
      setSelection(target ? [target.id] : [])
      if (target) {
        const map=mapRef.current
        const offset:[number,number] = map && map.getContainer().clientWidth<640
          ? [0,-map.getContainer().clientHeight*.19] : [0,0]
        map?.easeTo({center:[target.lon,target.lat],zoom:16,offset,duration:430})
      } else fitTo(rows,true,selectedArea?.bounds)
    },210)
    return () => clearTimeout(timeout)
  },[ready,searchKey,fitTo,pin,selectedArea?.bounds,catchmentOpen,commuteOpen])

  // Keep the true coordinates for every suite. At street scale, surface
  // coincident offices with a keyboard-accessible count at their shared pin.
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map || !showDots) return
    const groups=sharedCoordinates(shown)
    const markers: maplibregl.Marker[] = []
    let cancelled = false
    function update() {
      for (const marker of markers) marker.getElement().style.display = (map?.getZoom() ?? 0) < CLUSTER_ZOOM+1 ? 'none' : 'block'
    }
    void import('maplibre-gl').then(({default: gl}) => {
      if (cancelled) return
      for (const group of groups) {
        if (group.length < 2) continue
        const first = group[0]
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'shared-office-pin'
        button.textContent = String(group.length)
        const street = first.address.split(',')[0]
        button.title = group.every(o => o.address.split(',')[0] === street)
          ? group.length + ' offices at ' + street : selectionTitle(group)
        button.setAttribute('aria-label',button.title)
        button.addEventListener('click', event => {
          if (pickingRef.current) return
          event.stopPropagation()
          hoverPopupRef.current?.remove()
          setListOpen(false);setLayerPanel(false)
          // Include pins hidden beneath this button at the current zoom.
          const center = map!.project([first.lon,first.lat])
          const nearby = map!.queryRenderedFeatures(center,{layers:[L.hit]})
            .map(f=>f.properties?.id).filter((id):id is string=>typeof id==='string' && !!id)
          map?.easeTo({center:[first.lon,first.lat],offset:map.getContainer().clientWidth<640
            ? [0,-map.getContainer().clientHeight*.2] : [0,0],duration:320})
          setSelection([...new Set([...group.map(o=>o.id),...nearby])])
        })
        markers.push(new gl.Marker({element:button}).setLngLat([first.lon, first.lat]).addTo(map))
      }
      update()
      map.on('zoomend',update)
    })
    return () => {
      cancelled = true
      map.off('zoomend',update)
      markers.forEach(m => m.remove())
    }
  }, [ready, shown, showDots])

  // ── Status filter, selection and dot styling ─────────────────────────────
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    map.setFilter(L.selected,['in',['get','id'],['literal',selection]])
    map.setFilter(L.pulse,['in',['get','id'],['literal',fresh]])
    map.setFilter(L.saved,['in',['get','id'],['literal',Array.from(savedIds || [])]])
    for (const id of Object.values(L)) {
      if (map.getLayer(id)) map.setLayoutProperty(id,'visibility',showDots ? 'visible' : 'none')
    }
    const boost = layerOn ? 1 : 0
    map.setPaintProperty(L.dots,'circle-radius',dotRadius(boost))
    map.setPaintProperty(L.casing,'circle-opacity',layerOn ? .45 : .23)
    map.setPaintProperty(L.selected,'circle-radius',dotRadius(boost,6))
    if (!showDots) {setSelection([]);hoverPopupRef.current?.remove()}
  },[selection,fresh,showDots,layerOn,ready,savedIds])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    map.setLayoutProperty(POPULATION_LAYER_ID, 'visibility', populationOn ? 'visible' : 'none')
    map.setPaintProperty(POPULATION_LAYER_ID, 'raster-opacity', strength)
    map.setLayoutProperty(SOCIOECONOMIC_LAYER, 'visibility', metric ? 'visible' : 'none')
    map.setPaintProperty(SOCIOECONOMIC_LAYER, 'fill-opacity', strength)
    if (metric) map.setPaintProperty(SOCIOECONOMIC_LAYER, 'fill-color', socioeconomicColor(metric))
    landUseRef.current?.set({ mode: landUseOn ? landUseMode : null, opacity: strength })
    hoverPopupRef.current?.remove()
    tractPopupRef.current?.remove()
  }, [populationOn, metric, strength, ready, landUseOn, landUseMode])

  // ── Pulse offices whose status just changed in the live feed ────────────
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || !fresh.length || !showDots || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let frame = 0
    const tick = (t: number) => {
      const phase = (t % 1800) / 1800
      if (map.getLayer(L.pulse)) {
        map.setPaintProperty(L.pulse, 'circle-radius', ['interpolate', ['linear'], ['zoom'], 8, 6 + phase * 16, 14, 10 + phase * 22])
        map.setPaintProperty(L.pulse, 'circle-stroke-opacity', 0.85 * (1 - phase))
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [fresh, ready, showDots])

  // Drop a selection whose office disappeared from the live feed.
  useEffect(() => {
    setSelection(ids => { const next = ids.filter(id => byId.has(id)); return next.length === ids.length ? ids : next })
  }, [byId])

  useEffect(() => {
    if (!expanded) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setExpanded(false) }
    window.addEventListener('keydown', escape)
    return () => { document.body.style.overflow = previous; window.removeEventListener('keydown', escape) }
  }, [expanded])

  const toggleState = (s: MapState) => setActive(current => {
    if (current.includes(s)) return current.length === 1 ? [...states] : current.filter(x => x !== s)
    return states.filter(x => x === s || current.includes(x))
  })
  const soloState = (s: MapState) => setActive(current => current.length === 1 && current[0] === s ? [...states] : [s])
  const focusOffice = (o: MapOffice) => {
    setSelection([o.id])
    mapRef.current?.easeTo({ center: [o.lon, o.lat], zoom: Math.max(mapRef.current.getZoom(), 15.6), offset:window.innerWidth<640 ? [0,-mapRef.current.getContainer().clientHeight*.2] : [0,0], duration: 500 })
  }
  const freshOffices = fresh.map(id => byId.get(id)).filter((o): o is MapOffice => !!o)
  const legend = shade ? zipLegend : populationOn
    ? { title: 'People / sq mi', gradient: POPULATION_GRADIENT, labels: POPULATION_LEGEND.filter((_, i) => i % 2 === 0).map((s, i, a) => s.perSquareMile === 0 ? '0' : `${(s.perSquareMile / 1000).toFixed(0)}k${i === a.length - 1 ? '+' : ''}`) }
    : metric ? { title: metric === 'income' ? 'Median household income' : 'Adults with a bachelor’s+', gradient: `linear-gradient(to right, ${SOCIOECONOMIC_METRICS[metric].colors.join(',')})`, labels: [SOCIOECONOMIC_METRICS[metric].labels[0], SOCIOECONOMIC_METRICS[metric].labels[2], SOCIOECONOMIC_METRICS[metric].labels[4]] }
    : null
  const layerLoading = (populationOn && populationStatus === 'loading') || (metric && acsStatus === 'loading')
  const layerFailed = (shade && zipFailed) || (populationOn && populationStatus === 'error') || (metric && acsStatus === 'error')
  const synced = syncedAt ? new Date(syncedAt) : null

  const overlayCard = 'map-overlay rounded-2xl border border-black/5 bg-white shadow-lg'
  return (
    <div className={expanded ? 'map-frame map-full':'map-frame'} data-study={catchmentOpen || commuteOpen}
      data-selection={!!selectedOffices.length} data-list={listOpen} data-layer={layerOn}>
      <div className="map-body">
        {/* MapLibre forces position:relative on its container, so it fills a positioned wrapper. */}
        <div className="absolute inset-0"><div ref={containerRef} className="h-full w-full" style={{ width: '100%', height: '100%' }} aria-label="Interactive practice map" /></div>

        {!ready && !mapError && <div role="status" className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#EEF1EB] text-sm text-[#52625A]">
          <span className="h-8 w-8 animate-spin rounded-full border-2 border-[#C9D3C7] border-t-[#253C34]" />Loading map…</div>}
        {reduced && !mapError && <div role="status" className="pointer-events-none absolute bottom-20 left-3 z-10 rounded-lg bg-white/95 p-2 text-xs text-[#805F22]">Some street details are unavailable. Office positions are unchanged.</div>}
        {mapError && <div role="alert" className="absolute inset-0 z-10 flex items-center justify-center bg-[#EEF1EB] p-8 text-center text-sm text-[#7A4B12]">
          Interactive map unavailable in this browser. Try a browser with WebGL enabled, or use the List view.</div>}

        {ready && <CatchmentWorkbench map={mapRef.current} rows={studyRows} requestedNode={catchmentRequest}
          syncedAt={syncedAt} stale={stale} onPickingChange={value => { pickingRef.current = value }}
          onActive={setCatchmentOpen} suspended={commuteOpen} onCommute={node => { setCommuteWork(node); setCommuteOpen(true) }}
          onOpen={() => { setSelection([]); setListOpen(false); setLayerPanel(false); setCommuteOpen(false) }}
          onHomes={() => { chooseContext('landuse', 'homes'); setLayerPanel(false) }} />}
        {ready && <CommutePlanner map={mapRef.current} active={commuteOpen} initialWork={commuteWork}
          onClose={() => setCommuteOpen(false)} onPickingChange={value => { pickingRef.current = value }} />}

        <div className="map-controls">
          <div role="group" aria-label="Map status filters" className="map-key">
            {states.map(s => {
              const on = activeSet.has(s)
              return <button key={s} type="button" onClick={() => toggleState(s)} onDoubleClick={() => soloState(s)}
                aria-pressed={on} title={MAP_META[s].description+' Double-click for this group only.'}>
                <i style={{background:on ? MAP_META[s].color : 'transparent',borderColor:MAP_META[s].color}}/>
                {MAP_META[s].short}<span>{number(counts[s])}</span>
              </button>
            })}
          </div>
          <div className="map-tools">
            <button type="button" aria-label="Map layers" title="Map layers" aria-expanded={layerPanel}
              aria-pressed={layerOn} onClick={() => {setLayerPanel(v => !v);setListOpen(false);setSelection([])}}><Layers/></button>
            <button type="button" aria-label="Commute planner" title="Plan a commute" aria-pressed={commuteOpen}
              onClick={() => {setCommuteOpen(v => !v);setSelection([]);setListOpen(false);setLayerPanel(false)}}><Car/></button>
            <button type="button" aria-label="Fit all dots" title="Fit results" disabled={!ready || (!shown.length && !selectedArea?.bounds)}
              onClick={() => {fitTo(shown,true,selectedArea?.bounds);setSelection([])}}><LocateFixed/></button>
            <button type="button" aria-label={expanded ? 'Exit full screen map' : 'Full screen map'} title={expanded ? 'Exit full screen' : 'Full screen'}
              aria-pressed={expanded} onClick={() => setExpanded(v => !v)}>{expanded ? <Minimize2/> : <Maximize2/>}</button>
          </div>
        </div>
        {!catchmentOpen && !commuteOpen && !selectedOffices.length && !listOpen && <>
          <button type="button" aria-label="Practices in view" title={synced ? 'Last synced '+synced.toLocaleTimeString() : 'Practices in view'}
            className="map-in-view" onClick={() => {setListOpen(true);setLayerPanel(false);setSelection([])}}>
            <List/>{showDots ? number(visibleOffices.length)+' in view' : 'Office list'}
            {stale && <span>Offline</span>}{refreshing && !stale && <span>Updating</span>}
          </button>
          {focus && onZip && <button className="map-market" onClick={() => onZip(focus.zip)}>
            <strong>{focus.city} · {focus.zip}<ArrowUpRight/></strong>
            <span>{number(focus.offices)} listed {focus.offices===1?'office':'offices'}</span>
            {focus.residents && <span>{number(focus.residents)} residents per office</span>}
          </button>}
          {layerOn && legend && !layerPanel && <button className="map-scale" onClick={() => setLayerPanel(true)}>
            {legend.title}<i style={{background:legend.gradient}}/>
            <span>{legend.labels.map(l => <small key={l}>{l}</small>)}</span>
          </button>}
        </>}

        {/* Layers panel */}
        <section aria-label="Map layers" className={`${layerPanel ? '' : 'hidden'} ${overlayCard} absolute inset-x-0 bottom-0 z-40 max-h-[72%] overflow-y-auto overscroll-contain rounded-b-none bg-white p-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:inset-x-auto sm:bottom-auto sm:right-[68px] sm:top-3 sm:max-h-[calc(100%-60px)] sm:w-[330px] sm:rounded-2xl`}>
          <div className="mb-2 flex items-center justify-between"><h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#6B706A]">Map layer</h3>
            <button type="button" aria-label="Close layers" onClick={() => setLayerPanel(false)} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#F1F4EF]"><X className="h-4 w-4" /></button></div>
          <div role="radiogroup" aria-label="Map layer" className="grid grid-cols-2 gap-2">
            {LAYER_OPTIONS.map(o => <button key={o.id} type="button" role="radio" aria-checked={contextLayer === o.id} onClick={() => chooseContext(o.id)}
              className={`flex flex-col gap-1.5 rounded-xl border p-2 text-left text-[11.5px] font-medium leading-tight text-[#1F2A24] transition ${contextLayer === o.id ? 'border-[#253C34] ring-1 ring-[#253C34]' : 'border-[#E3E7E0] hover:border-[#C5CDC2]'}`}>
              <span className="h-9 w-full rounded-lg" style={{ background: o.swatch }} />{o.label}</button>)}
          </div>
          {landUseOn && <div className="mt-3"><LandUseLegend mode={landUseMode} onModeChange={mode => chooseContext('landuse', mode)} status={landUseStatus} onRetry={() => landUseRef.current?.retry()} /></div>}
          {legend && <div className="mt-3"><p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#6B706A]">{legend.title}</p>
            <div className="h-2 rounded-full" style={{ background: legend.gradient }} />
            <div className="mt-0.5 flex justify-between text-[10px] tabular-nums text-[#6B706A]">{legend.labels.map(l => <span key={l}>{l}</span>)}</div>
            {layerLoading && <p className="mt-1 text-[10px] text-[#6B706A]">Loading layer…</p>}
            {layerFailed && <p role="alert" className="mt-1 text-[10px] text-[#B42318]">Layer unavailable. Reload to retry.</p>}</div>}
          {layerOn && <label className="mt-3 flex items-center gap-3 text-xs text-[#52625A]">Layer strength
            <input aria-label="Layer strength" className="min-w-0 flex-1 accent-[#253C34]" type="range" min="15" max="85" step="5" value={Math.round(strength * 100)} onChange={e => setStrength(Number(e.target.value) / 100)} />
            <span className="w-8 text-right tabular-nums">{Math.round(strength * 100)}%</span></label>}
          <p className="mt-3 text-xs leading-5 text-slate-600">One dot per office. Zoom in or tap a shared pin to check individual suites.</p>
          <label className="mt-3 flex min-h-11 items-center justify-between gap-3 rounded-xl bg-[#F4F6F2] px-3 text-xs font-medium text-[#253C34]">Show practice dots
            <input type="checkbox" className="h-5 w-5 accent-[#253C34]" checked={showDots} onChange={e => setShowDots(e.target.checked)} /></label>
          {showDots && !catchmentOpen && <label className="mt-1 flex min-h-11 items-center justify-between gap-3 rounded-xl bg-[#F4F6F2] px-3 text-xs font-medium text-[#253C34]">Group nearby dots into counts
            <input type="checkbox" className="h-5 w-5 accent-[#253C34]" checked={groupDots} onChange={e => setGroupDots(e.target.checked)} /></label>}
          <div className="mt-3 space-y-1.5 text-[11px] leading-relaxed text-[#6B706A]">
            {shade && <p>Estimated residents per listed office across each ZIP. Gray means unavailable. A higher ratio can also reflect missing offices or commuters. Tap an area to see its numbers.</p>}
            {populationOn && <>
              <p>WorldPop 2026 modeled population on a 100-metre grid, rendered by CityDensity. Light areas may have incomplete data. The layer extends beyond tracked ZIPs.</p>
              <p><a className="underline" href="https://citydensity.com/city/chicago-united-states" target="_blank" rel="noopener noreferrer">CityDensity</a> · <a className="underline" href="https://www.worldpop.org/faq/" target="_blank" rel="noopener noreferrer">WorldPop · CC BY 4.0</a></p>
            </>}
            {metric && <>
              <p>{SOCIOECONOMIC_METRICS[metric].unit}. Illinois census-tract estimates (ACS 2020–2024). Gray areas lack estimates.</p>
              <p><a className="underline" href={SOCIOECONOMIC_METRICS[metric].source} target="_blank" rel="noopener noreferrer">Census ACS via Esri</a> · <a className="underline" href="/data/chicagoland-acs-2024.metadata.json" target="_blank" rel="noopener noreferrer">Snapshot provenance</a></p>
            </>}
            <p>These layers describe areas. This is not a saturation score. Office counts alone cannot establish demand, insurance coverage or profitability.</p>
            <details>
              <summary className="cursor-pointer py-1 font-medium">Why some practices have no dot</summary>
              <p>Offices can stay in the list while a missing or changed street address awaits matching coordinates. No ZIP-center placeholders are used. Street estimates are labeled on the office card.</p>
            </details>
          </div>
        </section>

        {/* Selected offices — bottom sheet on phones, card on desktop */}
        {showDots && !!selectedOffices.length && <section aria-label="Selected map practices" className={`${overlayCard} absolute inset-x-0 bottom-0 z-40 max-h-[58%] overflow-y-auto overscroll-contain rounded-b-none bg-white pb-[max(12px,env(safe-area-inset-bottom))] sm:inset-x-auto sm:bottom-3 sm:left-3 sm:max-h-[60%] sm:w-[360px] sm:rounded-2xl sm:pb-2`}>
          <span className="mx-auto mt-2 block h-1 w-10 rounded-full bg-[#D5DAD2] sm:hidden" aria-hidden />
          <div className="sticky top-0 z-10 flex items-center justify-between bg-white px-4 pt-1">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#6B706A]">{selectionTitle(selectedOffices)}</h3>
            <button type="button" aria-label="Close practice preview" onClick={() => setSelection([])} className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full hover:bg-[#F1F4EF]"><X className="h-4 w-4" /></button>
          </div>
          {selectedOffices.length > 1 ? <div className="divide-y divide-[#EDF0EA] px-2 pb-1">
            {selectedOffices.map(o => <button type="button" key={o.id} onClick={() => setSelection([o.id])} className="flex min-h-14 w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-[#F6F8F4]">
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: MAP_META[o.status].color, boxShadow: '0 0 0 1.5px #fff, 0 0 0 3px rgba(14,26,21,.3)' }} />
              <span className="min-w-0 flex-1"><strong className="block truncate text-[13px] font-semibold text-[#1F2A24]">{o.name}</strong><span className="block truncate text-[11px] text-[#6B706A]">{o.address} · {MAP_META[o.status].short}</span></span>
              <ChevronRight className="h-4 w-4 shrink-0 text-[#9AA098]" />
            </button>)}
          </div> : selectedOffices.map(o => <article key={o.id} className="mx-4 space-y-1.5 pb-2">
            <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ color: MAP_META[o.status].color, background: `${MAP_META[o.status].color}1A` }}>
              <span className="h-2 w-2 rounded-full" style={{ background: MAP_META[o.status].color }} />{MAP_META[o.status].label}</span>
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-base font-semibold leading-snug text-[#162f40]">{o.name}</h4>
              {onSave && <button className="dir-icon dir-bookmark" type="button" aria-pressed={!!savedIds?.has(o.id)}
                aria-label={(savedIds?.has(o.id)?'Unsave ':'Save ')+o.name} onClick={() => onSave(o.id)}>
                <Bookmark fill={savedIds?.has(o.id)?'currentColor':'none'}/></button>}
            </div>
            <p className="text-xs text-[#5F665F]">{o.address} · {o.cityZip}</p>
            <p className="text-[11px] text-[#7A8079]">Latest source {shortDate(o.checkedAt)} · {o.precision}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" onClick={() => { setCatchmentRequest({ name: o.name, lon: o.lon, lat: o.lat }); setSelection([]) }} className="flex min-h-11 items-center gap-1.5 rounded-xl border border-[#DCE1D9] px-3 text-xs font-medium text-[#253C34]">Drive time</button>
              <button type="button" onClick={() => onOpenPractice(o.id)} className="order-first flex min-h-11 items-center gap-1.5 rounded-xl bg-[#006e66] px-4 text-sm font-medium text-white hover:bg-[#1D302A]">Open practice <ArrowUpRight className="h-4 w-4" /></button>
              {o.phone && <a href={`tel:${o.phone.replace(/[^\d+]/g, '')}`} className="flex min-h-11 items-center gap-1.5 rounded-xl border border-[#DCE1D9] px-4 text-sm font-medium text-[#253C34]"><Phone className="h-4 w-4" />Call</a>}
            </div>
          </article>)}
        </section>}

        {/* Practices in view — side panel on desktop, bottom sheet on phones */}
        {listOpen && <section aria-label="Practices in this map area" className={`${overlayCard} absolute inset-x-0 bottom-0 z-40 flex max-h-[62%] flex-col rounded-b-none bg-white pb-[env(safe-area-inset-bottom)] sm:inset-x-auto sm:bottom-9 sm:right-[68px] sm:top-3 sm:max-h-none sm:w-[340px] sm:rounded-2xl`}>
          <span className="mx-auto mt-2 block h-1 w-10 shrink-0 rounded-full bg-[#D5DAD2] sm:hidden" aria-hidden />
          <div className="flex shrink-0 items-center justify-between px-4 pt-1 sm:pt-2">
            <div><h3 className="text-[13px] font-semibold text-[#1F2A24]">{visibleOffices.length.toLocaleString()} practices in view</h3>
              <p className="mt-0.5 flex flex-wrap gap-x-3 text-[11px] tabular-nums text-[#6B706A]">{states.filter(s => activeSet.has(s)).map(s => <span key={s} className="flex items-center gap-1 whitespace-nowrap"><span className="h-1.5 w-1.5 rounded-full" style={{ background: MAP_META[s].color }} />{visibleCounts[s].toLocaleString()} {MAP_META[s].short.toLowerCase()}</span>)}</p></div>
            <button type="button" aria-label="Close practice list" onClick={() => setListOpen(false)} className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full hover:bg-[#F1F4EF]"><X className="h-4 w-4" /></button>
          </div>
          <div className="min-h-0 flex-1 divide-y divide-[#EDF0EA] overflow-y-auto overscroll-contain px-2 pb-2">
            {visibleOffices.slice(0, 300).map(o => <button type="button" key={o.id} onClick={() => { focusOffice(o); if (window.innerWidth < 640) setListOpen(false) }} className={`flex min-h-14 w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-[#F6F8F4] ${selection.includes(o.id) ? 'bg-[#EEF3EC]' : ''}`}>
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: MAP_META[o.status].color, boxShadow: '0 0 0 1.5px #fff, 0 0 0 3px rgba(14,26,21,.3)' }} />
              <span className="min-w-0 flex-1"><strong className="block truncate text-[13px] font-semibold text-[#1F2A24]">{o.name}</strong><span className="block truncate text-[11px] text-[#6B706A]">{o.address} · {o.cityZip}</span></span>
            </button>)}
            {visibleOffices.length > 300 && <p className="py-3 text-center text-[11px] text-[#6B706A]">Showing 300 of {visibleOffices.length.toLocaleString()} — zoom in or search to narrow.</p>}
            {!visibleOffices.length && <p className="py-8 text-center text-xs text-[#6B706A]">No practices in this part of the map.</p>}
          </div>
        </section>}

        {/* Live change toast */}
        {newsCount > 0 && <div role="status" className="pointer-events-none absolute inset-x-0 top-[50px] z-30 flex justify-start px-2 sm:top-[76px] sm:justify-center sm:px-3">
          <div className="pointer-events-auto flex items-center gap-2 rounded-full bg-[#1F2A24] py-1.5 pl-3.5 pr-1.5 text-xs text-white shadow-lg">
            <span className="h-2 w-2 rounded-full bg-[#12A150]" style={{ animation: 'omp-live 2s infinite' }} />
            {newsCount.toLocaleString()} {newsCount === 1 ? 'office' : 'offices'} just updated
            {freshOffices.length > 0 && <button type="button" onClick={() => fitTo(freshOffices)} className="rounded-full bg-white/15 px-3 py-1.5 font-medium hover:bg-white/25">Show</button>}
            <button type="button" aria-label="Dismiss update notice" onClick={onDismissNews} className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-white/15"><X className="h-3.5 w-3.5" /></button>
          </div>
        </div>}

        {ready && !offices.length && <p className="pointer-events-none absolute inset-x-8 top-1/3 z-20 rounded-2xl bg-white/95 p-4 text-center text-sm text-[#52625A] shadow">No mapped offices match. Try another ZIP or clear the filters.</p>}
        {ready && offices.length > 0 && !shownTotal && <p className="pointer-events-none absolute inset-x-8 top-1/3 z-20 rounded-2xl bg-white/95 p-4 text-center text-sm text-[#52625A] shadow">No mapped offices in the selected evidence groups.</p>}
      </div>

    </div>
  )
}

// ────────────────────────────────────────────────────────────────────────────
// Office check status and coordinates are independent gates. Every listed,
// non-removed office with usable coordinates gets exactly one dot.
// ────────────────────────────────────────────────────────────────────────────

export function PracticeDensityMap({ practices, allPractices, centerLat, centerLon, syncedAt, refreshing, stale, onOpenOffice, searchKey = '', markets, zip, pin, onZip, onSave, savedIds}: PracticeDensityMapProps) {
  const roster = useMemo(() => mapRoster(practices), [practices])
  const built = useMemo<MapOffice[]>(() => roster.mapped.flatMap(p => {
    const c = getOfficeCoordinates(p)
    if (!c || !p.location_id) return []
    return [{ id: p.location_id, lat: c.lat, lon: c.lon, name: displayName(p), address: p.address ?? 'Address not on file',
      cityZip: [p.city, p.zip].filter(Boolean).join(' '), phone: p.phone ?? null, status: mapState(p),
      checkedAt: lastEvidence(p), approx: estimated(p), precision: geoLabel(p) }]
  }), [roster])
  // Keep the same array while the content is identical, so a re-render or an
  // unchanged live refresh never re-uploads the dots to the map.
  const key = useMemo(() => built.map(o => `${o.id}|${o.status}|${o.lat}|${o.lon}|${o.name}|${o.address}|${o.phone}|${o.checkedAt}|${o.precision}`).join('\n'), [built])
  const [stable, setStable] = useState({ key, rows: built })
  if (stable.key !== key) setStable({ key, rows: built })
  const offices = stable.key === key ? stable.rows : built

  // Detect offices whose check status changed between live refreshes.
  const previous = useRef<Map<string, MapState>>(new Map())
  const [fresh, setFresh] = useState<Record<string, number>>({})
  const [newsCount, setNewsCount] = useState(0)
  useEffect(() => {
    const next = new Map(offices.map(o => [o.id, o.status]))
    const changed = changedStatuses(previous.current, next)
    previous.current = next
    if (!changed.length) return
    const now = Date.now()
    setFresh(f => ({ ...f, ...Object.fromEntries(changed.map(id => [id, now])) }))
    setNewsCount(n => n + changed.length)
  }, [offices])
  useEffect(() => {
    const times = Object.values(fresh)
    if (!times.length) return
    const t = setTimeout(() => {
      const cutoff = Date.now() - FRESH_MS
      setFresh(f => Object.fromEntries(Object.entries(f).filter(([, at]) => at > cutoff)))
    }, Math.max(1000, Math.min(...times) + FRESH_MS - Date.now()))
    return () => clearTimeout(t)
  }, [fresh])
  const freshIds = useMemo(() => Object.keys(fresh), [fresh])
  useEffect(() => { if (!freshIds.length) setNewsCount(0) }, [freshIds.length])

  return <section aria-label="Live directory map" data-mapped-count={offices.length} className="map-surface">
    <OfficeMap offices={offices} searchKey={searchKey} centerLat={centerLat} centerLon={centerLon} fresh={freshIds}
      studyRows={allPractices ?? practices} markets={markets} zip={zip} pin={pin}
      onZip={onZip} onSave={onSave} savedIds={savedIds}
      syncedAt={syncedAt} refreshing={refreshing} stale={stale} newsCount={newsCount} onDismissNews={() => setNewsCount(0)}
      onOpenPractice={onOpenOffice ?? (id => window.location.assign('/practice/' + encodeURIComponent(id)))} />
    <p role="status" className="sr-only">{offices.length.toLocaleString()} mapped of {roster.listed.length.toLocaleString()} listed.
      {' '}{roster.missing.toLocaleString()} have no usable stored coordinates. {roster.moved.toLocaleString()} have a corrected street address awaiting matching coordinates.
      {' '}{roster.geocoded.toLocaleString()} are estimates.
      {!!roster.counts.unchecked && ' The map includes every category by default, including records not yet checked.'}
      {' '}Removed records never appear.</p>
  </section>
}
