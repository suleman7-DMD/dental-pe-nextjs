# Chicagoland Dental

[Open the directory](https://dental-pe-nextjs.vercel.app) · [Open the map](https://dental-pe-nextjs.vercel.app/map) · [Compare ZIPs](https://dental-pe-nextjs.vercel.app/zips)

Find general dental offices, explore where they are and keep a short list for a job search. The unit of analysis is one patient-facing office. Different suites can share a building. Individual dentists, other branches of the same brand and plan directory listings are separate concepts.

## Explore the directory

- **Directory** searches names, phone numbers, streets, cities and ZIPs. Open an office to see its sources, date, address, phone, directions, website and any supported observations. Use Filters to narrow the list.
- **Map** shows these same offices. Click a numbered group to zoom, or open a shared pin for the individual offices. Try the layers for residential areas, income, education or residents per listed office. The commute and drive-area tools use a [local road graph](data/routing/README.md). Times are model estimates without live traffic.
- **Compare ZIPs** shows the effect of geography and denominators. A gap can mean a missing office. Some ZIPs are mailing codes with no corresponding Census area. Treat small samples, residents per office and estimates near ZIP boundaries with care.
- **Saved** keeps bookmarks, job-search stages and personal notes in local storage for this browser and origin. They are not synced. Clearing site data can remove them. Do not enter patient information. The public directory CSV omits personal notes.

The default area uses 269 watched ZIPs. An optional nearby area adds six ZIPs. The **About** panel describes coverage and how to contribute evidence. The former national dashboards have been retired from primary navigation. The deal and research archive remains separate.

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
node scripts/check-directory.cjs http://localhost:3000
node scripts/check-land-use-map.cjs http://localhost:3000
node scripts/check-socioeconomic-map.cjs http://localhost:3000
node scripts/check-catchment-map.cjs http://localhost:3000
node scripts/check-commute-planner.cjs http://localhost:3000
~~~

The project uses Next.js App Router, React, TypeScript, Supabase, TanStack Query and MapLibre. Main code lives in `src/components/directory`, `src/lib/directory`, `src/app/api/directory-live`, `src/app/job-market/_components/practice-density-map.tsx` and `src/lib/maps`. The street map uses OpenFreeMap and OpenStreetMap contributors. Derived road data and its license are in `data/routing`.

Vercel deploys the frontend from the main branch. Publishing a new office edition does not require a frontend deployment when the schema is unchanged. Confirm the edition ID on the live API, open an office and check both a map layer and a road estimate after a release.
