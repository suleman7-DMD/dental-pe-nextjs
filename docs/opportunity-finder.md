# The opportunity finder

[Open the finder](https://dental-pe-nextjs.vercel.app/) to get starting areas and offices. A practice name opens its contact, specific evidence and a question to ask. Save directly from a card or map result. In Saved, add an outreach stage and a private note. The directory and finder share bookmarks by office ID.

## What changes the answer

- For a first associate role, try **Find a job** without any filters. Check the most specific work source before calling. Compare the alternatives if the first role has closed.
- For a team and billing preference, choose **Independent** and **Out of network**. Leave both as preferences to see partial matches or make each a must-have. Look at the first office's evidence for both. A general payment policy and a statement about one insurance product answer different questions.
- For community care, try **FQHC**. A designated look-alike is labeled separately. **FQHC or affiliation** combines federal sites with named support or group relationships. Including related leads broadens the search to clues such as a shared site or sliding fees. Neither establishes federal status or a DSO relationship. Some affiliated practices have a local brand.
- For a home decision, try **Multiple dentists here**, optionally include roster leads and compare two ZIPs in **Home & commute**. Check the number with direct evidence, open the offices unique to each home and change just the return limit. A five-minute cushion is a way to check sensitivity to the limits. Congestion and parking could take much longer.
- For a potential purchase or startup, switch to **Scout ownership**. Open a ZIP and inspect the dashed four-mile circle. Compare adjacent areas and the evidence behind the office count. Use **Market & evidence** for the remaining gaps. A high resident count per listed office can reflect missing listings, large practices or travel across the area. It cannot demonstrate unmet demand, profitability or availability for purchase.

## Evidence

The finder reads the public, versioned directory through the same live endpoint as the directory workspace. It requests the expanded edition once per load and applies the watched scope locally unless nearby ZIPs are selected. The client polls for changes with a scope-specific ETag. A failed refresh preserves the last good view with a warning. A published correction or expiry may change the recommendations.

Each location ID counts once. A building, website, employer, dentist and plan product are different units. Several suites can occupy the same pin. The map draws one dot per usable contact and opens the occupants of stacked pins. The color key applies its categories in the displayed order. The detail view can show multiple overlapping facts. Gray includes unknown evidence, with a separate outside-search category when applicable. The gold outline marks a saved office. Broad themes recolor the current search. Highlighting an individual characteristic temporarily narrows the area labels and list to supporting statements and related leads. Existing requirements still apply and the map keeps other dots visible for context. End preview restores the previous picks. You can instead make the highlighted trait a preference. If street tiles fail, local Census geometry and the office data are still usable. A canvas preview covers browsers without WebGL.

A source is evidence for its particular claim, date and scope. Practice-wide material can describe a group policy. Verify its application at the specific office. Office rosters may omit staff or include visiting dentists. One name is a lead for solo practice and two names are a lead for an owner and associate. These roles require explicit local evidence. An owner dentist may receive outside support. A statement about dentist ownership of individual offices does not establish who owns the group. A careers link may be for another occupation or branch. Dentist role mentions can expire or stay online after a role closes.

Fee for service is a billing method and can coexist with insurer participation. Plan directory entries are opt-in leads for a dentist, product and location. When only directory leads exist, the product choice shows the lead count and preselects the visibly labeled directory checkbox. Clear that checkbox to require an office statement. Specific in-network policies use dated, office-scoped `profile.planStatements` for a known product. A specific negative statement blocks an inconsistent listing and stays specific to that product. Competing office statements are withheld. All views and exports start from the same conflict-filtered public projection. None of these signals conveys payer mix, revenue, compensation or profitability.

## Ranking

1. Apply the selected geography, household income limits, evidence requirements and individual drive caps. A must-have needs evidence. Avoid removes a known match. Related leads count for a criterion only when its checkbox is on. With positive preferences, offices with no hits are set aside. The cards distinguish documented, lead-supported and partial matches. A ZIP can still be opened to inspect all listed offices.
2. Order by the number of preferences met, breaking ties in favor of more direct statements. If shorter drives are preferred, the next comparison is combined travel time in ten-minute bands. Each ZIP takes the fit of its best matching office.
3. **Jobs** favors an area with at least one dentist role mention. With preferences, the number of top matches comes next. Ties go to more distinct offices with a work lead or careers link, more matching offices, then more office rosters with at least two names. A branch can share its employer with another branch. Within the ZIP, the finder prioritizes dentist role evidence, flags address conflicts and considers contact cautions, careers resources, corroboration and team information.
4. **Ownership** uses all offices in scope for supply, including those hidden by preferences. It compares residents per listed office in both the ZIP and the four-mile circle centered near the population centroid. In each geography it subtracts the population sampling margin and adds one hypothetical missing office. It ranks on the lower of the two resulting ratios. This is a sensitivity check. The cards show the unadjusted ratios. The typical four-mile value is the median across comparable ZIPs before preference filters. Circles can overlap. Within a ZIP, office history, capacity and billing information help pick examples to study.
5. To show alternatives, the first three try to keep distinct area names and six miles of separation within a preference-fit level, then fill nearby gaps. The full order remains available through More starting areas. The finder does not give a synthetic fit percentage or a probability of hiring.

Mailing ZIPs and areas without population estimates do not enter the rankings. Ownership rankings require 5,000 residents, 5 listed offices, 3 supported by office websites or individual review, 10 offices in the circle and population sampling margins at most 20% of each estimate. The circle must fit within the modeled counties and at least 95% of its estimated residents must be in covered ZIPs. These thresholds are conservative design choices. They do not validate completeness of a local office list. The app explains missing comparisons and still shows offices to research.

## Geography and travel

Area data use 2020–24 ACS estimates, 2020 ZCTAs and 2023 dental employer counts including specialists. Census margins address sampling only. Household income cutoffs use the point estimate with open-ended high-income estimates handled separately. Urban and suburban density use the app's 8,000 and 1,000 residents per land square mile cutoffs. “More rural” requires at least 20% of estimated 2020 residents outside Census urban boundaries. This describes a ZIP and its surroundings. It does not establish the character of an office's block. Chicago locator names show up to two city community areas containing at least 22% each of the ZIP's 2020 population.

The reference point is a populated 2020 Census block point near the population-weighted ZIP center. Circles use a local miles-per-degree approximation. As in the detailed catchment tool, each tract's ACS population is allocated in proportion to its 2020 block population, with sampling margins combined by root sum of squares across the included tract fractions. Later growth, boundary simplification and unmapped offices remain sources of uncertainty. The ZIP count includes unmapped offices. The circle count uses valid pins.

For reproducibility, run `python scripts/build-place-context.py` with Python 3.13, numpy 2.5, shapely 2.2 and pyshp 3.2. It reads the checked-in Census block anchors, tract totals, ZCTA shapes and modeled region. It caches three public inputs under the ignored `.next-geo` and writes `src/lib/opportunities/places.json`. It needs no directory access. The initial inputs and SHA-256 checksums are listed below.

| Source | Input checksum |
| --- | --- |
| [2024 ZCTA Gazetteer](https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2024_Gazetteer/2024_Gaz_zcta_national.zip) | `7b85c04a131672f58b38a950eb82855d5fd4054f0bd9bc3f69aa28897a714e3d` |
| [Chicago community areas](https://data.cityofchicago.org/d/igwz-8jzy) | `3468ac30bd813fa17d755b12a911a43c44f251465604bbe8e1ca1b1b540dca66` |
| [Census 2020 corrected urban areas at 1:500,000](https://www2.census.gov/geo/tiger/GENZ2020/shp/cb_2020_us_ua20_corrected_500k.zip) | `261489199f7c6038e009dcb9e7443cb7a8864f727b6f70ea10c5b155aa1da538` |

The [Illinois road model](../data/routing/README.md) treats each direction separately and uses no live traffic. A missing road connection or journey exceeding 60 minutes cannot pass a commute limit. The selected ZIP, toll choice and public destinations travel in a same-origin POST body. The finder does not request your street address. Search names, preferences, saved areas, stages and notes stay in local browser storage. The full directory uses the same office bookmarks. Clearing site data erases the local journal. Browser history may contain public area and office IDs. Never enter patient information.

## Browser checks

Use the production build and a fresh browser context. The following local tests expect the two public handoff snapshots outside this repository. The fixture mode rejects remote hosts. Use `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to run system Chrome and set `CAPTURE_DIR=.next-qa/screens` for screenshots.

```sh
node scripts/check-opportunities.cjs http://localhost:3000 --fixtures
node scripts/check-opportunity-edges.cjs http://localhost:3000
node scripts/check-opportunities.cjs https://dental-pe-nextjs.vercel.app
```

The first and last runs time first visible office and first save, then check restored notes and status, saved areas, jobs versus ownership, combined preferences, home comparisons, changed return limits, search history, map interaction and request privacy. Times measure automation from a fresh navigation through a browser click or tap. They exclude human reading time. The edge suite exercises failure recovery, disabled WebGL and storage, strict empty results, shared suites, conflicting policy handling through the projected listings, rural coverage, keyboard use, responsive widths and automated axe checks. The unit suite additionally checks synthetic policy disagreements, record scope, map arithmetic and two-direction route parity.

Future decisions would benefit most from current, dated dentist requisitions with branch-specific contacts, explicit owner/associate roles, documented local support relationships, office-scoped product participation and measured chair utilization. These belong in the upstream directory. Missing data stays unknown until evidence arrives.
