# The opportunity finder

[Open the finder](https://dental-pe-nextjs.vercel.app/?explore=0) to get starting areas and offices. A practice name opens its contact, specific evidence and a question to ask. Save directly from a card or map result. In Saved, add an outreach stage and a private note. The directory and finder share bookmarks by office ID.

## Explore and the area guide

The [homepage](https://dental-pe-nextjs.vercel.app/) covers the expanded directory. A pinned ZIP opens at `/?guide=60108` for Bloomingdale, for example. Only a deliberate selection goes into the link. Cursor previews, commute pins, saved offices and notes stay out of the URL. The job and ownership tools keep their own preferences.

The directory endpoint with `?nearby=1&atlas=1` projects office counts and four-mile supply from the same public response, including reviewed corrections. The client checks the revision, check time, ZIPs, roster and coverage before replacing the previous response. Job ads follow the separate daily feed. A failed or stale job check suppresses current ad claims. A buy-in mention describes a possible path, never a listing for sale.

The [location-specific Area guide](market-atlas.md) accepts an arbitrary map pin, an office, a street estimate or coordinates. It has separate precision, coverage and comparison rules. A point watch stores the selected boundary locally. The following rules apply to the original ZIP view and regional layer.

The default surface moves a four-mile circle in roughly half-mile steps. Each populated sample uses Census tract estimates allocated by block, plus all mapped offices within four miles. It needs at least 5,000 modeled residents, a sampling margin of at most 20%, at least 95% population coverage and ten mapped offices. Areas affected by missing office coordinates are suppressed. Colors are smoothed for readability. The ZIP guide uses the ZIP population center. The point guide recalculates at its pin. Office and area filters leave both denominators intact.

The guide compares local and surrounding ratios against their respective medians. A less competitive highlight must stay above both midpoints by more than 10% even after subtracting population margins and adding one office at each scale. A local cluster must be below both midpoints by more than 10% and remain below both after adding the margins. A reversal highlights point estimates on opposite sides by more than 10%. Office size, patient travel and unlisted supply can change the interpretation.

Run `npm run explore:geography` after updating the Census inputs and rebuilding the place context. Then follow the [market context rebuild](market-atlas.md#rebuild-the-public-files). It regenerates the population grid, modeled demographic shares and supplemental shoreline circles from the ten counties in the local catchment data. The latter account for water gaps without extending coverage into Indiana or Wisconsin. Office, evidence and ad updates do not require a geography build.

## What changes the answer

When the latest check is healthy, the first card offers up to three offices. **Save** keeps that exact ad and its office. **Details** opens the practice and its hiring history. Try the arrows or swipe for another pick. The gold marker follows the card on the map. **Daily Job Checks** opens the full list of changes, pay terms, evidence and filters. **Hiring Now** shows offices with recently verified advertisements. Verify the vacancy and start date directly.

Opening or saving a featured role counts once on the small progress ring. The ring reflects the current picks and resets on the Chicago calendar day. It never affects rankings. The browser stores only a date and public job IDs for this indicator. **Saved** shows the latest change for each role at bookmarked offices over the last seven days, regardless of current filters. The most recent office can reopen the specific role you reviewed. There is no personal sync.

- For an associate position, try **Find a job** without any filters. Open **Role leads** to see offices beyond the three starting areas. Choose **Associate** to see explicit associate positions, then **Make this a must-have** to update the recommendations. Check the work source before calling.
- For a team and billing preference, choose **Independent** and **Out of network**. Leave both as preferences to see partial matches or make each a must-have. Look at the first office's evidence for both. A general payment policy and a statement about one insurance product answer different questions.
- For community care, try **FQHC**. A designated look-alike is labeled separately. **FQHC or affiliation** combines federal sites with named support or group relationships. Including related leads broadens the search to clues such as a shared site or sliding fees. Neither establishes federal status or a DSO relationship. Some affiliated practices have a local brand.
- For a home decision, try **Multiple dentists here**, optionally include roster leads and compare two ZIPs in **Home & commute**. Check the number with direct evidence, open the offices unique to each home and change just the return limit. A five-minute cushion is a way to check sensitivity to the limits. Congestion and parking could take much longer.
- For a potential purchase or startup, switch to **Scout ownership**. Open a ZIP and inspect the dashed four-mile circle. Compare adjacent areas and the evidence behind the office count. Use **Market & evidence** for the remaining gaps. A high resident count per listed office can reflect missing listings, large practices or travel across the area. It cannot demonstrate unmet demand, profitability or availability for purchase.

## Evidence

The finder reads the public, versioned directory through the same live endpoint as the directory workspace. It requests the expanded edition once per load and applies the watched scope locally unless nearby ZIPs are selected. The client polls for changes with a scope-specific ETag. A failed refresh preserves the last good view with a warning. A published correction or expiry may change the recommendations.

Each location ID counts once. A building, website, employer, dentist and plan product are different units. Several suites can occupy the same pin. The map draws one dot per usable contact and opens the occupants of stacked pins. The color key applies its categories in the displayed order. The detail view can show multiple overlapping facts. Gray includes unknown evidence, with a separate outside-search category when applicable. The gold outline marks a saved office. Broad themes recolor the current search. Highlighting an individual characteristic temporarily narrows the area labels and list to supporting statements and related leads. Existing requirements still apply and the map initially keeps other dots visible for context. End preview restores the previous picks. You can instead make the highlighted trait a preference. If street tiles fail, local Census geometry and the office data are still usable. A canvas preview covers browsers without WebGL.

A source is evidence for its particular claim, date and scope. Practice-wide material can describe a group policy. Verify its application at the specific office. Office rosters may omit staff or include visiting dentists. One name is a lead for solo practice and two names are a lead for an owner and associate. These roles require explicit local evidence. An owner dentist may receive outside support. A statement about dentist ownership of individual offices does not establish who owns the group. A careers link may be for another occupation or branch. Dentist role mentions can expire or stay online after a role closes.

Fee for service is a billing method and can coexist with insurer participation. Plan directory entries are opt-in leads for a dentist, product and location. When only directory leads exist, the product choice shows the lead count and preselects the visibly labeled directory checkbox. Clear that checkbox to require an office statement. Specific in-network policies use dated, office-scoped `profile.planStatements` for a known product. A specific negative statement blocks an inconsistent listing and stays specific to that product. Competing office statements are withheld. All views and exports start from the same conflict-filtered public projection. None of these signals conveys payer mix, revenue, compensation or profitability.

Role leads count offices, so a site with multiple posts appears once. The finder uses one office-level work note for title, hours and requested experience. It chooses the strongest role evidence and breaks ties by the latest check date. A schedule has to appear alongside a dentist title. An explicit lead role and a named associate opening are distinct from the team currently on staff. Group hiring, standing applications and visiting clinicians cannot establish a branch opening. Some relevant descriptions have no recognizable title or schedule and stay in the broader list. “Checked” gives the review date, which may be later than the posting. Always check the employer’s page.

## Map colors and quick searches

Open [the map key](https://dental-pe-nextjs.vercel.app/?sheet=colors) to compare DSO support, mentoring, billing and evidence categories. Tap a characteristic to preview all supporting leads. Turn on **Matches only** to remove other pins, including other tenants at an identical point. **Require** adds a documented criterion and ends the preview. Both modes keep the area supply denominator intact. The fee-for-service overlap in the key uses the full selected geography, including unstudied practices in its denominator.

[Quick searches](https://dental-pe-nextjs.vercel.app/?sheet=quick) adds must-have criteria to the current search. A conflict with an exclusion disables the shortcut. The count can be zero while drive estimates are loading. You can edit the chips, switch off **Matches only** and use **Saved** to keep the result in your browser. Saving preserves the criteria and pin visibility. Counts refresh with the evidence.

| Search | What qualifies | Follow up |
| --- | --- | --- |
| New grads with mentoring | An office dentist ad welcomes graduates and describes mentoring | Check eligibility for your graduation year and shared clinical days |
| Mentoring to investigate | Includes practice-wide dentist programs, marked as leads | Ask which dentist supervises this branch |
| Future partnership | Specific ads or group programs that describe a path to equity | Ask which location, eligibility period and valuation method |
| Independent teams | An independence statement and multiple dentists at the office | Verify current schedules and management arrangements |
| Local brands with DSO support | A documented support relationship under a local name | Check legal employer and clinical decision rights |
| Fee for service + network | Both statements, with insurer listings alone excluded | Ask which plans and how collections are calculated |
| Clinical volume in an ad | A dentist role and advertised workload | Ask about the measurement period, patient allocation and assistant coverage |

Group mentoring and partnership programs never relax an existing requirement for a direct statement. A previously advertised graduate campaign remains history. **Hiring Now** uses its own checks for recent public ads. The directory observations can outlast an opening. A past role, CV file or requirements page alone does not count as an office role. An Illinois X-ray registration expires from the display after 120 days and supplies no estimate of chairs, patients or access to clinical training.

## Ranking

1. Apply the selected geography, household income limits, evidence requirements and individual drive caps. A must-have needs evidence. Avoid removes a known match. Related leads count for a criterion only when its checkbox is on. With positive preferences, offices with no hits are set aside. The cards distinguish documented, lead-supported and partial matches. A ZIP can still be opened to inspect all listed offices.
2. Order by the number of preferences met, breaking ties in favor of more direct statements. If shorter drives are preferred, the next comparison is combined travel time in ten-minute bands. Each ZIP takes the fit of its best matching office.
3. **Jobs** gives priority to distinct top-matching offices with recently checked ads that meet your job filters. Ties use the first office in your ad sort. Several ads at an office count once. If the feed is late or limited, that priority pauses. The finder then favors specific dentist roles, followed by any role evidence, the number of top matches if preferences are set, offices with a role or careers link, matching offices and team rosters. Branches can share an employer. Within a ZIP, checked ads come before directory mentions at the same preference and travel tier. The broader directory stays available when ads are scarce.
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

Run `node scripts/check-daily-picks.cjs http://127.0.0.1:3248` against a local production build with at least three verified offices. The test uses an empty browser profile and checks one-tap saves, map links, keyboard navigation, completion, reopening, the date boundary and filter counts. Set `BROWSER=webkit` to exercise phone layouts in WebKit. Run `node scripts/check-jobs-access.cjs http://127.0.0.1:3248` for automated accessibility and width checks on the same build.

Use the production build and a fresh browser context. The following local tests expect the two public handoff snapshots outside this repository. The fixture mode rejects remote hosts. Use `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to run system Chrome and set `CAPTURE_DIR=.next-qa/screens` for screenshots.

```sh
node scripts/check-opportunities.cjs http://localhost:3000 --fixtures
node scripts/check-opportunity-edges.cjs http://localhost:3000
node scripts/check-opportunities.cjs https://dental-pe-nextjs.vercel.app
```

The first and last runs time first visible office and first save, then check restored notes and status, saved areas, jobs versus ownership, combined preferences, home comparisons, changed return limits, search history, map interaction and request privacy. Times measure automation from a fresh navigation through a browser click or tap. They exclude human reading time. The edge suite exercises failure recovery, disabled WebGL and storage, strict empty results, shared suites, conflicting policy handling through the projected listings, rural coverage, keyboard use, responsive widths and automated axe checks. The unit suite additionally checks synthetic policy disagreements, record scope, map arithmetic and two-direction route parity.

Future decisions would benefit most from current, dated dentist requisitions with branch-specific contacts, explicit owner/associate roles, documented local support relationships, office-scoped product participation and measured chair utilization. These belong in the upstream directory. Missing data stays unknown until evidence arrives.

Use `node scripts/check-practice-search.cjs http://localhost:3000` with a current directory that includes mentorship and new graduate evidence. For an offline directory snapshot, set `OPPORTUNITY_FIXTURES` to the directory containing the expanded and watched public responses and pass `--fixtures` on localhost. The test calculates expected matches from the actual response. It checks both map modes, the quick link, combined filters, a single grouped source in the office summary, and saved searches after a reload. Set `BROWSER=webkit` or select Chromium using `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`.
