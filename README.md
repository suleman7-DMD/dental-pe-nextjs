# Chicagoland Dental

[Explore Chicagoland](https://dental-pe-nextjs.vercel.app/) · [Job and ownership finder](https://dental-pe-nextjs.vercel.app/?explore=0) · [Regional map](https://dental-pe-nextjs.vercel.app/map) · [Full directory](https://dental-pe-nextjs.vercel.app/directory) · [Compare ZIPs](https://dental-pe-nextjs.vercel.app/zips)

The homepage opens on a map of general dental offices across Chicagoland. **Explore highlights** suggests areas to investigate for work, possible equity and unusually high or low numbers of residents per office. Choose **Find a job** or **Scout ownership** for a shortlist of areas and specific offices. Confirm openings and ownership terms directly.

## Find a place to start

- **Find a job** favors evidence of a dentist role and more places to approach. **Scout ownership** looks for fewer listed offices relative to residents both locally and across ZIP lines. Its examples are practices to study. No sale is implied.
- Open **[Role leads](https://dental-pe-nextjs.vercel.app/?sheet=roles)** to see all the offices in your results that mention a dentist role. Choose **Associate**, **Lead dentist**, **Full-time** or **Part-time** when those descriptions are available. Make one a must-have to update the areas, offices and map.
- Open **[Quick searches](https://dental-pe-nextjs.vercel.app/?sheet=quick)** from the map legend or More tools. Start with new graduates and mentoring, a potential buy-in, independent teams, local brands with DSO support, the fee and network overlap or advertised workload. Counts reflect your other filters. Save the combination from **Saved**.
- Choose **Practice type** or **Insurance & fees** only if they matter to you. A preference moves matches up. A must-have requires evidence. Avoid removes known matches and keeps unknowns. Listings and indirect clues are labeled as leads.
- **Home & commute** compares two ZIPs. Change the outbound and return limits separately. Look at the unique options, the offices with time to spare and the ones newly in reach. **Area preferences** offers setting, household income, nearby coverage and stronger office evidence.
- Select a name on the map or a recommendation to explore its ZIP. Select the legend to change what individual dots mean. Highlighting a specific practice type, policy or plan previews matching areas and offices. End the preview or keep it as a preference. A shared pin opens its list of suites. Search by name, ZIP, city, neighborhood, address or phone with the search button or Ctrl/⌘ K.
- **Saved** keeps offices, private notes, outreach stage, named searches and areas on this browser and origin. Current preferences are automatic. A return visit offers the last office you viewed. After recording outreach, choose **Find new contacts** to skip those offices in job recommendations. Clearing site data removes this work. Do not enter patient information. The public office CSV omits personal notes.

See [how recommendations work](docs/opportunity-finder.md) for ordering, geography, coverage, uncertainty, privacy and repeatable browser checks.

See [Daily Job Checks](docs/daily-jobs.md) for the public employment contract, durable receipts, change history, privacy boundary and operator recovery.

## Explore the directory

- On **[Explore](https://dental-pe-nextjs.vercel.app/)**, each dot is a mapped office. Gold marks recently checked ads. A check can be recent even if the posting date is unknown. Pink marks a possible buy-in. A pink dot with a gold center has both. Tap for the office, evidence, save button or drive estimate. On the Practices map, lines connect offices sharing a website domain. Verify business relationships separately.
- The background compares four-mile areas. Warm colors mean more residents per mapped office. Cool colors mean fewer. Blank areas lack a supported comparison. Open **Layers** for ZIP shading, population bubbles, income, age, education and a heat map of highlighted offices. Zoom for office, ad and buy-in counts in view.
- Hover over a point or hold on a phone. Pin it and drag the center to move the **Area guide**. Study a practice, search a street address with ZIP or paste coordinates. Switch between 1, 3, 4, 5 or custom miles and modeled road boundaries. **Compare** holds the first point while you select another. **Peers** compares three-mile neighborhoods with similar demographics.
- A ZIP search still opens the familiar ZIP view. Try [Romeoville](https://dental-pe-nextjs.vercel.app/?guide=60446), then compare the ZIP center with an office on Weber Road. A point’s **ZIP** button takes you back to the area overview.
- **Explore highlights** leads to Market tours. Try Growth corridors, Same ZIP or Hiring clusters, or switch to ZIP highlights. The **Comparison lens** reveals a second three-mile map under a draggable circle. Open its reading to inspect the same point.
- **My brief** tracks changes since the last review on this browser. Use the bookmark in the Area guide to watch an exact boundary and keep private notes. Review previously visited ZIPs on the History map. See the [market guide](docs/market-atlas.md) for sources, coverage and refresh instructions.
- Select a dot color in **Layers** to highlight a group. **Filters** combines criteria and keeps surrounding offices visible. Each point takes the first matching color in legend order. **Compare traits** shows where two policies overlap. A hollow ring marks a lead. New evidence criteria and products appear on refresh.
- **Drive time** starts with an example. Drag both pins, tap a stop to place it, or tap an office for work. The estimates use local roads without traffic. Changing departure times changes the arrivals. The weekly total uses your selected days and an average month uses 52 weeks divided by 12. A custom home stays in the open finder until you clear it or reload. **Reachable** checks both directions for opportunities.

- **Directory** searches names, phone numbers, streets, cities and ZIPs. Open an office to see its sources, date, address, phone, directions, website and any supported observations. Use Filters to narrow the list.
- **[Detailed map tools](https://dental-pe-nextjs.vercel.app/directory?tab=map)** show individual offices with optional grouping and layers for residential areas, income, education or residents per listed office. The commute and drive-area tools use a [local road graph](data/routing/README.md). Times are model estimates without live traffic.
- **Compare ZIPs** shows the effect of geography and denominators. A gap can mean a missing office. Some ZIPs are mailing codes with no corresponding Census area. Treat small samples, residents per office and estimates near ZIP boundaries with care.
- **Saved office table** uses the same bookmarks, notes and job-search stages as the home screen.

The Explore browser checks use `node scripts/check-explore.cjs http://127.0.0.1:3248` against a running build. Set `OPPORTUNITY_FIXTURES` to the fixture directory with a trailing slash and add `--fixtures` to test fallback behavior locally. The local-only `check-explore-refresh.cjs` verifies edition changes and failed requests in an isolated browser. `check-explore-access.cjs` checks responsive layouts and uses axe-core in the local browser.

Explore includes the 269 watched ZIPs and six nearby ZIPs. Its population total covers residential areas with an estimate. The job and ownership finder defaults to the watched ZIPs and offers nearby coverage as an option. The **About** panel describes coverage and how to contribute evidence. The deal and research archive remains separate.

## Interpret the evidence

An office can have a practice website, a dated review, or corroborating public records. These describe the evidence available for a contact. They do not guarantee current operation, a live phone, a hiring decision or network status. Distinct offices at one address are especially worth checking.

Office facts and group statements have different scopes. A team page can describe a whole group. A one-person page does not prove sole ownership. A careers link is a place to check for jobs. An insurer directory entry may refer to a particular dentist and plan only. Confirm participation directly. Unsubstantiated revenue, staff, ownership, opening dates and editorial claims are excluded from the current directory.

Population and income use Census ACS 2020–24 estimates for ZIP Code Tabulation Areas. The ZIP employment comparison uses employer establishments in NAICS 621210, including specialty offices. These have a different scope from the directory. See [the reproducible Census build](scripts/build-zip-areas.py), [land use](docs/land-use-map.md) and the in-app layer notes for units and limitations.

## Maintain the app

The [pipeline repository](https://github.com/suleman7-DMD/dental-pe-tracker/tree/main/directory) handles source refreshes, entity resolution, reviews, public facts, audits and publication. The frontend reads a versioned edition and eligible newer corrections from Supabase. It validates the content hash and schema before displaying the data. Incomplete reads fail closed and an open browser keeps its last successful view. The foreground client rechecks the edition about every 15 seconds with conditional requests.

1. Use Node 24 and install packages with `npm ci`.
2. Configure `.env.local` with `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` for a project with the current directory schema, a published edition and review tables. Keep secret and service-role keys out of public variables. No map token is required for the default directory.
3. Run `npm run dev` to develop. For a release, run the checks below, then start the production server.

~~~sh
npm test -- --maxWorkers=1
npx tsc --noEmit
npm run build
npm start
~~~

In a second terminal, use Playwright Chromium or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to a local Chrome executable. Run the browser checks against a working server with a current release.

~~~sh
node scripts/check-opportunities.cjs http://localhost:3000
node scripts/check-market-atlas.cjs http://localhost:3000 --previous-review
node scripts/check-directory.cjs http://localhost:3000
node scripts/check-land-use-map.cjs http://localhost:3000
node scripts/check-socioeconomic-map.cjs http://localhost:3000
node scripts/check-catchment-map.cjs http://localhost:3000
node scripts/check-commute-planner.cjs http://localhost:3000
~~~

The project uses Next.js App Router, React, TypeScript, Supabase, TanStack Query and MapLibre. The finder lives in `src/components/opportunities` and `src/lib/opportunities`. The shared directory and maps live in `src/components/directory`, `src/lib/directory`, `src/app/api/directory-live`, `src/app/job-market/_components/practice-density-map.tsx` and `src/lib/maps`. The street map uses OpenFreeMap and OpenStreetMap contributors. Derived road data and its license are in `data/routing`.

Vercel deploys the frontend from the main branch. Publishing a new office edition does not require a frontend deployment when the schema is unchanged. Confirm the edition ID on the live API, open an office and check both a map layer and a road estimate after a release.
