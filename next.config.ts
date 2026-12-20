import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    '/api/land-use-tiles/*': ['./data/land-use/chicagoland-2023.pmtiles'],
    '/api/commute': ['./public/data/land-use/scope.geojson', './data/routing/chicago.bin.gz'],
    '/api/catchment': ['./data/routing/chicago.bin.gz'],
  },
  // Keep shared URLs useful as the directory replaces the old dashboards.
  async redirects() {
    return [
      { source: "/map", destination: "/directory?tab=map", permanent: false },
      { source: "/living-map", destination: "/directory?tab=map", permanent: false },
      { source: "/zips", destination: "/directory?tab=zips", permanent: false },
      { source: "/saved", destination: "/directory?tab=saved", permanent: false },
      { source: "/ownership", destination: "/directory?team=affiliation", permanent: false },
      { source: "/job-hunt", destination: "/directory?tab=saved", permanent: false },
      { source: "/acquisition", destination: "/buyability", permanent: false },
      { source: "/acquisition-scout", destination: "/buyability", permanent: false },
      { source: "/review-desk", destination: "/directory?tab=review", permanent: false },
      { source: "/pe-deals", destination: "/deal-flow", permanent: false },
      { source: "/evidence", destination: "/research", permanent: false },
      { source: "/research-notes", destination: "/directory?info=notes", permanent: false },
      { source: "/methodology", destination: "/directory?about=1", permanent: false },
    ];
  },
};

export default nextConfig;
