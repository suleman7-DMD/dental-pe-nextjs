'use client'
import { STREET_STYLE } from '@/lib/maps/basemap'
import type maplibregl from 'maplibre-gl'

import { useMemo, useEffect, useRef } from 'react'
import { SectionHeader } from '@/components/data-display/section-header'
import { DataTable } from '@/components/data-display/data-table'
import type { Deal } from '@/lib/supabase/queries/deals'
import { escapeHtml } from '@/lib/utils/escape-html'

interface StateChoroplethProps {
  deals: Deal[]
}

export function StateChoropleth({ deals }: StateChoroplethProps) {
  const mapRef = useRef<HTMLDivElement>(null)

  const stateDeals = useMemo(() => {
    const counts = new Map<string, number>()
    for (const d of deals) {
      if (d.target_state) {
        counts.set(d.target_state, (counts.get(d.target_state) ?? 0) + 1)
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([state, count]) => ({ state, deals: count }))
  }, [deals])

  const top15 = useMemo(() => stateDeals.slice(0, 15), [stateDeals])

  const maxDeals = useMemo(() => {
    if (stateDeals.length === 0) return 1
    return stateDeals[0].deals
  }, [stateDeals])

  // Census cartographic boundaries use the standard two-letter postal code.
  useEffect(() => {
    if (!mapRef.current || stateDeals.length === 0) return

    let map: maplibregl.Map | null = null

    const init = async () => {
      const maplibregl = (await import('maplibre-gl')).default
      await import('maplibre-gl/dist/maplibre-gl.css')


      map = new maplibregl.Map({
        container: mapRef.current!,
        style: STREET_STYLE,
        center: [-98.5, 39.8],
        zoom: 3.5,
        attributionControl: {compact: true},
        interactive: true,
      })

      map.on('load', () => {
        if (!map) return

        // https://www2.census.gov/geo/tiger/GENZ2025/shp/cb_2025_us_state_20m.zip
        map.addSource('states', {type: 'geojson', data:'/data/states-2025.geojson', attribution:'U.S. Census Bureau 2025'})
        const colorExpression = [
          'interpolate', ['linear'],
          ['match', ['get', 'state'], ...stateDeals.flatMap(s => [s.state, s.deals]), 0],
          0, '#f7fbff',
          Math.max(1, maxDeals * 0.25), '#c6dbef',
          Math.max(2, maxDeals * 0.5), '#6baed6',
          Math.max(3, maxDeals * 0.75), '#2171b5',
          Math.max(4, maxDeals), '#084594',
        ] as unknown as maplibregl.ExpressionSpecification

        map.addLayer({
          id: 'state-fills',
          type: 'fill',
          source: 'states',
          paint: {
            'fill-color': colorExpression,
            'fill-opacity': 0.7,
          },
        })

        map.addLayer({
          id: 'state-borders',
          type: 'line',
          source: 'states',
          paint: {
            'line-color': '#D4D0C8',
            'line-width': 0.5,
          },
        })

        // Hover tooltip
        const popup = new maplibregl.Popup({
          closeButton: false,
          closeOnClick: false,
        })

        map.on('mousemove', 'state-fills', e => {
          if (!map || !e.features || e.features.length === 0) return
          map.getCanvas().style.cursor = 'pointer'
          const stateCode = e.features[0].properties?.state
          const dealCount = stateDeals.find(s => s.state === stateCode)?.deals ?? 0

          popup
            .setLngLat(e.lngLat)
            .setHTML(
              `<div style="font-family:system-ui;font-size:12px">
                <strong>${escapeHtml(stateCode ?? 'Unknown')}</strong>: ${dealCount} deal${dealCount !== 1 ? 's' : ''}
              </div>`
            )
            .addTo(map)
        })

        map.on('mouseleave', 'state-fills', () => {
          if (!map) return
          map.getCanvas().style.cursor = ''
          popup.remove()
        })
      })
    }

    init()

    return () => {
      if (map) map.remove()
    }
  }, [stateDeals, maxDeals])

  if (stateDeals.length === 0) return null

  const tableColumns = [
    { key: 'state', header: 'State' },
    { key: 'deals', header: 'Deals', align: 'right' as const },
  ]

  return (
    <div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Map */}
        <div className="md:col-span-2">
          <SectionHeader
            title="Deal Activity by State"
            helpText="Geographic heatmap of PE deal activity. Darker = more deals. States with heavy activity (FL, TX, CA) are consolidation hotspots."
          />
          <div className="mt-4">
            <div className="h-[400px] overflow-hidden rounded-xl border border-[#E2E6DB]">
              <div ref={mapRef} className="w-full h-full" />
            </div>
          </div>
        </div>

        {/* Top States table */}
        <div>
          <SectionHeader
            title="Top States"
            helpText="States ranked by total PE deal count. These are the most active acquisition markets."
          />
          <div className="mt-4">
            <DataTable
              data={top15 as unknown as Record<string, unknown>[]}
              columns={tableColumns}
              defaultSort="deals"
              defaultSortDir="desc"
              rowKey={(row) => String(row.state)}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
