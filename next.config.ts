import type { NextConfig } from "next";
import geography from "./src/lib/explore/market-version.json";
import streets from "./src/lib/explore/streets-version.json";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    '/api/land-use-tiles/*': ['./data/land-use/chicagoland-2023.pmtiles'],
    '/api/commute': ['./public/data/land-use/scope.geojson', './data/routing/chicago.bin.gz'],
    '/api/commute-screen': ['./data/routing/chicago.bin.gz'],
    '/api/catchment': ['./data/routing/chicago.bin.gz', './data/routing/blocks.bin.gz'],
  },
  // Only the exact versioned public URLs get a long browser lifetime.
  // Unversioned directory maps and all live APIs retain their own policy.
  async headers() {
    return [
      ["catchments/demand.json", geography.demand],
      ["market-context-v1.json", geography.context],
      ...streets.versions.map((hash, index) => [`streets-2025/${index}.gz`, hash]),
    ].map(([name, digest]) => ({
      source: "/data/" + name,
      has: [{ type: "query" as const, key: "v", value: digest.slice(0, 12) }],
      headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
    }));
  },
  // Keep shared URLs useful as the directory replaces the old dashboards.
  async redirects() {
    return [
      // Bookmarked directory filters and advanced map states predate the
      // finder. Preserve their original semantics and all query parameters.
      ...["zip", "pin", "q", "city", "nearby"].map(key => ({
        source: "/map", has: [{type:"query" as const, key}], destination: "/directory?tab=map", permanent:false,
      })),
      ...["tab", "q", "zip", "city", "pin", "saved", "stage", "nearby", "location", "compare", "about",
        "unlisted", "unavailable", "fees", "team", "work", "care", "lang", "tech", "plan", "grade", "info", "web"].map(key => ({
        source: "/", has:[{type:"query" as const, key}], destination:"/directory", permanent:false,
      })),
      { source: "/map", destination: "/?map=1", permanent: false },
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
