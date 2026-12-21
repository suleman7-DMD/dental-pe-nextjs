# Chicagoland road estimates

The interactive directory uses MapLibre GL JS and the [OpenFreeMap](https://openfreemap.org/) street map. The driving tools run against a separate Illinois road file on the application's own server. They need no map-service token. Pins are sent to the application's route handlers. The handlers do not write pin coordinates to a database or send them to a routing vendor in the default mode.

## Source and license

**chicago.bin.gz** is a derived database © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), made available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The complete database is available alongside this file. Its source is the [Illinois Geofabrik extract](https://download.geofabrik.de/north-america/us/illinois.html). The adjacent JSON records the precise data timestamp, checksum and counts. The office directory is independent of the road database.

**blocks.bin.gz** matches public Census block reference points to the same graph. This derived table is also available here under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/) © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The Census coordinates are public data. The table contains no user pins.

## Method

The builder retains public, drivable streets in the regional part of Illinois. It uses shared OpenStreetMap node IDs for intersections, including at overpasses, and respects tagged one-way roads, many access restrictions, tolls and simple turn restrictions with a single via node. It skips private drives and parking aisles. The app finds nearby connected streets within 500 m, favoring ordinary public roads over service roads and avoiding expressway snap points.

Each edge has a traversal time based on the lower of its tagged speed limit and an assumed speed for that class of road. The assumptions include 19 mph for residential streets, 29 mph for secondary roads and 57 mph for motorways. Intersections add 16 seconds at a tagged traffic signal, 4 seconds at a stop and 2 seconds at a yield sign. Sharp turns can add another 3.5 to 7 seconds. These are static screening assumptions. **No live or rush-hour traffic forecast is included.** Changes to the weekday change the date. Both directions are calculated separately, so one-way streets and restricted turns can change the route.

The opportunity finder sends a home ZIP or a custom point, toll preference and the public office pins to `POST /api/commute-screen`. A population-weighted reference point stands in for a ZIP. One bounded Dijkstra search follows the directed roads outwards. Another runs over incoming edges, charging the original turns, stops and restrictions in the direction of travel. The original ZIP screen searches up to 60 minutes. The interactive screen can stop at 30, 45 or 60 minutes. Results are returned in pin order. A null pair means no usable office snap. A null leg means a path within the horizon was unavailable. Filtering uses each direction separately and rounds up to whole minutes for display. Changing only the minute limits reuses the same travel times.

The precise two-pin planner posts its pins to `/api/commute` and uses A* to connect them. The drive-area tool searches the same directed network outward for 15 minutes, then interpolates travel times up to 320 m from reachable streets on a 160 m grid. It draws 10- and 15-minute contours and counts mapped offices and estimated residents within them. Expressways allow travel but do not generate destinations. Travel in the reverse direction may differ.

Explore’s point guide posts a study center to `/api/catchment`. It covers 5, 10, 15 and 20 minutes from the pin, toward it, or in both directions. In the last case each leg must fit the chosen time. Tolls are allowed. The shaded polygon is an interpolation. A separate check compares it with road times at individual linked offices and block points, identifying boundary disagreements. Blocks or offices without usable links remain unresolved. The route handlers return private responses and do not store the submitted pins. Watching an area is a separate opt-in action in browser storage.

Use the results for comparing areas. Construction, missing access restrictions, incomplete toll tags, travel outside Illinois, traffic congestion and the short trip from a road to a front door can materially change the result. Grid interpolation can cross a small barrier. Check another source before relying on a route for navigation.

## Rebuild

The [graph builder](https://github.com/suleman7-DMD/dental-pe-tracker/blob/main/directory/roads.py) needs Python, numpy, scipy and osmium. Run it with an Illinois PBF and the output path `data/routing/chicago.bin.gz` from the frontend root. Check the metadata, rerun the road tests, build the production application and verify both routes before deploying. Updating the office directory does not require rebuilding the roads.

After replacing the graph or the Census block data run `npx tsx scripts/build-road-blocks.ts`. The gzip file contains the graph and demand SHA-256 digests followed by one little-endian unsigned 32-bit node index per block. The all-ones value indicates a missing link. See the [market guide](../../docs/market-atlas.md#rebuild-the-public-files) for dependencies.
