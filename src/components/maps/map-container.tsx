"use client";

import { useRef, useCallback, type ReactNode } from "react";
import MapGL, { NavigationControl, type MapRef } from "react-map-gl/maplibre";
import "maplibre-gl/dist/maplibre-gl.css";
import { cn } from "@/lib/utils";

export interface MapContainerProps {
  center?: [number, number]; // [lat, lng]
  zoom?: number;
  height?: number;
  children?: ReactNode;
  className?: string;
  mapStyle?: string;
  onLoad?: () => void;
}

import { STREET_STYLE } from "@/lib/maps/basemap"

export function MapContainer({
  center = [41.8, -87.85],
  zoom = 9,
  height = 500,
  children,
  className,
  mapStyle = STREET_STYLE,
  onLoad,
}: MapContainerProps) {
  const mapRef = useRef<MapRef>(null);

  const handleLoad = useCallback(() => {
    onLoad?.();
  }, [onLoad]);

  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-[var(--border)]",
        className
      )}
      style={{ height }}
    >
      <MapGL
        ref={mapRef}
        initialViewState={{
          latitude: center[0],
          longitude: center[1],
          zoom,
        }}
        style={{ width: "100%", height: "100%" }}
        mapStyle={mapStyle}
        onLoad={handleLoad}
        attributionControl={{compact:true}}
      >
        <NavigationControl position="top-right" />
        {children}
      </MapGL>
    </div>
  );
}
