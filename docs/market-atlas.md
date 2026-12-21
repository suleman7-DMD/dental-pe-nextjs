# Exploring a potential practice site

Open [Romeoville](https://dental-pe-nextjs.vercel.app/?guide=60446). The ZIP guide still measures its four-mile circle from the population center. Start a point study there, select the analysis in a practice card, enter latitude and longitude, or press and hold on the map. A drag moves the pin without changing the radius. An exact street match in the directory uses the office pin. Other supported street addresses require the ZIP and use an estimated position. If all matching street estimates are more than a quarter mile from the directory pin, the search flags the discrepancy. Check the entrance on the map.

## Questions the guide can answer

- **Does the local picture survive a wider radius?** Compare 1, 3, 4 and 5 miles or enter 0.25–15 miles. The boundary chart recalculates at the same center. Select a bar to see which practices enter the circle. A drop in residents per office as you widen the area can expose competition beyond a ZIP line.
- **Would two candidate locations reach the same people?** Hold A with Compare, then choose B using the map, a search or a watched point. The overlap uses common block points and practice IDs. Adding the two populations would count some residents twice. Swapping A and B also switches the exclusive portions.
- **What is typical for a place like this?** Peers sets a common three-mile radius. It first matches on population within 25%, median household income within 15%, share under 18 within four percentage points and a similar workplace pattern. It keeps one close demographic fit per other ZIP, at least six miles away. The scatterplot opens a pair directly. The next two suggestions favor differences in supply that persist under a one-office and population-margin stress test. Neighboring samples can overlap one another.
- **How much capacity could be missing from the office count?** Supply shows reported office rosters, affiliations, specialty clues and a scenario slider. Access shows specific hours and plan evidence. Leads links to the offices or ads. Inspect the sources before counting a visiting dentist, paying for a site or assuming a practice is hiring.
- **Which areas merit a closer look?** Explore highlights opens Market tours. Switch the pattern or tap a numbered stop. Some tours deliberately test counterexamples, including sparse land, hidden competition, workplace concentrations and large reported teams. The comparison lens lets you read a different three-mile layer at the cursor. The map underneath retains its labeled scale.

## Measurement and uncertainty

Population comes from the [2020–2024 ACS tract inputs and 2020 block reference points](../public/data/catchments/metadata.json). The ten Illinois counties contain 124,453 populated or housing block points in 2,133 tracts. Each study assigns a point wholly to one side of the boundary. Straight-line distance uses the same local projection as the existing ZIP comparison, with 51.47 miles per degree longitude and 69.05 per degree latitude. It is an approximation. Density includes water and vacant land. A small pin movement can move an entire block across the boundary. New subdivisions may be poorly represented in 2020 weights.

For each tract, the share of block residents inside the boundary weights population and age totals. Block housing units weight households, income brackets and housing. The guide pools B19001 counts and interpolates the median within a bracket. A median in the open-ended bracket is shown as $200,000+. Age and income figures have coverage checks. The 90% population sampling margin is the square root of the sum of squared weighted tract margins. It excludes allocation, geocoding and directory errors. Local estimates are modeled and should be rounded for decisions.

All mapped general dental office locations count, including those hidden from a highlighted subset. The engine uses the current directory and its ZIP coverage. It withholds ratios at the Census coverage edge, below 95% population coverage, near unresolved office pins, with inadequate population data or a sampling margin above 20%, and with no mapped supply. A ratio based on fewer than ten offices or 5,000 residents is marked sensitive. The stress scenario subtracts the population margin and adds one office. Neither a high ratio nor a sparse map establishes unmet need.

The default regional layer uses overlapping four-mile samples. The local layers and geographic tours use three-mile samples on roughly half-mile spacing. Color interpolation is for display. The reading at the center uses the selected coordinates and raw block data. Typical values in tours are medians of eligible samples, distinct from the ZIP reference points. Supply comparisons require ten mapped offices per sample. Separately labeled low-density and hiring screens can study smaller counts. The shortlist favors geographically separated stops. It is a research aid with explicit criteria in [discovery.ts](../src/lib/explore/discovery.ts).

### Public context

- The [Illinois LODES files](https://lehd.ces.census.gov/data/lodes/LODES8/il/) and [LODES 8.5 documentation](https://lehd.ces.census.gov/data/lodes/LODES8/LODESTechDoc8.5.pdf) supply 2024 S000 JT01 primary jobs by workplace and residence. The block crosswalk retains employment on nonresidential blocks. The balance requires at least 1,000 jobs on each side and full geographic coverage. Peer groups are at most 0.5×, between 0.5× and 2×, at least 2×, and insufficient data. Workplace totals span industries. These privacy-protected figures cannot identify day visitors, actual attendance or dental utilization. Jobs never increase the residential count.
- [Census Vintage 2025 city and town estimates](https://www.census.gov/data/datasets/time-series/demo/popest/2020s-total-cities-and-towns.html) provide July 2020 through July 2025 municipal population estimates. The [Building Permits Survey](https://www.census.gov/construction/bps/methodology.html) supplies new residential units authorized in 2025. The build requires a unique place match, twelve months reported and agreement between reported and published unit counts. Unmatched data remain unknown. Authorizations can precede construction and occupancy by years. Municipal growth describes the whole place, including possible boundary changes. It is never applied as the local rate.
- [2025 TIGER/Line](https://www2.census.gov/geo/pdfs/maps-data/data/tiger/tgrshp2025/TGRSHP2025_TechDoc.pdf) supplies place and county boundaries and the [address ranges](https://www2.census.gov/geo/tiger/TIGER2025/ADDRFEAT/). Address search interpolates along a matching segment with the appropriate side and number parity. This is a street estimate. New roads, ambiguous segments, unusual numbering and addresses without a matching range can produce no result. A dropped point or coordinates work independently.
- [OpenStreetMap road data and assumptions](../data/routing/README.md) describe the separate drive boundary and commute calculations. Verify traffic, access, one-way streets and the final approach independently. Changing a departure time shifts the clock estimate without predicting congestion.

### Reading the practice evidence

A reported office roster can include visiting providers and duplicates across locations. The slider starts with one unit per office and adds a chosen fraction for each name beyond the first on a location roster. Unknown rosters receive only the baseline assumption. The result is a scenario, never an observed dentist count, clinical FTE estimate or ranking input. Federal identifiers linked to plan listings are a separate cross-check. Provider counts from different sources are never summed.

The schedule chart uses qualifying published hours from office notes. A missing slot can reflect an unclear schedule, holiday or unreviewed page. Office hours differ from clinical shifts and appointment availability. A network directory hit is a contact lead. A location statement about a specific product carries different weight. Verify enrollment and acceptance of new patients with the office. Independent, DSO support and equity labels require explicit evidence. A historical transition or opening does not imply an imminent sale, a provider’s age or current affiliation.

Job evidence comes from [Daily Job Checks](daily-jobs.md). The posting date, observation and verification are separate. A newly observed undated ad can be old. Some tours identify several offices advertising in one neighborhood. The same employer can recruit across branches. Confirm advertised pay, scheduling, supervision and equity terms directly.

## Personal data and refresh behavior

My brief takes a local comparison snapshot of public directory identifiers, points, evidence fingerprints and ad terms. It compares each complete refresh with the last review. Routine recheck dates are ignored. A failed, stale or partial feed pauses the affected comparison. Marking everything reviewed acknowledges the current edition. Unreviewed changes remain visible across reloads. A record entering or leaving the directory can reflect coverage or a correction. It does not prove an opening or closure.

History keeps a ZIP, optional public office ID and days explored. Hovering does not record a visit. Clearing history keeps watches and notes. Explicit watches keep the selected point, scale, label, note and any saved road boundary on this browser and origin. A changed practice pin leaves the saved location intact. Browser storage is local, unencrypted and lost if site data is cleared. Do not enter patient or sensitive personal details. A custom home stays in memory until cleared or reloaded. Directions and road-area requests send points to the app. The map service can see requested tiles. Address matching requests a partition of public ranges and never sends the typed street to a geocoder.

There is no background job or extra database to maintain for the brief. The existing edition, job receipt and correction checks supply the live data. Public office or job updates do not need a geography rebuild.

## Rebuild the public files

Use Node 24 and the repository lockfile. For a Census refresh, rebuild the existing block and ZIP inputs first and update their metadata together. The geographic builders check SHA-256 hashes. Review upstream changes and update pinned hashes only after validating the fields, coverage and vintage. The following uses a temporary directory outside the repository.

~~~sh
work=$(mktemp -d)
python3.13 -m venv "$work/env"
"$work/env/bin/python" -m pip install numpy==2.5.5 shapely==2.2.0 pyshp==3.2.0
npm run explore:geography
"$work/env/bin/python" scripts/build-market-context.py --cache "$work/census"
"$work/env/bin/python" scripts/build-address-ranges.py --cache "$work/streets"
npx tsx scripts/build-road-blocks.ts
~~~

The context script writes the block crosswalk, workplace counts, municipal series, sample lattice, routing scope and version manifest. A change in demand block order requires regenerating both the context and road links. Rebuilding street ranges is independent. Only the compressed shards and version manifest ship with the app. Data generation needs no user or office records. Inspect changes in the committed outputs, then rerun the tests.

~~~sh
npm test -- --maxWorkers=1
npx tsc --noEmit
npm run lint
npm run build
npm start -- --hostname 127.0.0.1 --port 3248
~~~

In another shell, use Playwright Chromium or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`. The optional accessibility checks require axe-core. The simulated review, recovery and audit flags only run against localhost. Recovery tests interrupt geography, street and ad reads in a separate disposable browser context.

~~~sh
node scripts/check-market-atlas.cjs http://127.0.0.1:3248 --previous-review --audit --recovery
BROWSER=webkit WIDTHS=1366,390 node scripts/check-market-atlas.cjs http://127.0.0.1:3248
node scripts/check-explore.cjs http://127.0.0.1:3248
node scripts/check-explore-access.cjs http://127.0.0.1:3248
~~~

The browser check opens an isolated profile. The point tests use fixed coordinates and vintage-specific population controls. They deliberately allow office counts and ad availability to change as the directory evolves. Review expectations when the Census edition changes.
