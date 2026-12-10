# Open data connections: what we tested, what we built, what to connect next

December 2026 · Truth Map Analytics (`analytics-dashboard/`)

## Summary

The first analytics build only re-sliced Truth Map's own numbers. This round we joined Truth Map learners to five open data sources. All five are **live in the dashboard today**, called straight from the browser with no keys and no backend:

| Source | What it adds | Level | Status |
| --- | --- | --- | --- |
| **World Bank WDI** | Internet use, mobile subscriptions, electricity, youth unemployment, female NEET, GDP per person | Country, yearly | Live |
| **Gapminder** (small-waffle DDF API) | Population, GDP, life expectancy, median daily income, long time series | Country, yearly | Live |
| **KLMIS** (Kenya Labour Market Information System) | Vacancies by county, sector, occupation and skill; education and experience asked for; time to fill | Kenya county, live | Live |
| **IODA** (Georgia Tech) | Internet outage events and scores | Region (Kenya: 8 former provinces; Uganda: districts) | Live |
| **GDACS** (EC / UN) | Floods, droughts, cyclones, earthquakes, with alert level and location | Event, country | Live |

The most useful finding: **Kenya's learners and Kenya's jobs are in different places.** Busia, Turkana, Mandera, Garissa and Wajir hold many learners but almost no advertised vacancies. Nairobi, Kiambu, Kajiado and Kisumu have far more vacancies per learner. Nyandarua, Nyamira, Migori, Nandi, Kericho and Tharaka-Nithi are hiring but have no learners yet.

## How the reference sites do it, and what we copied

**Argos Atlas** aggregates many open sources into one view. The ideas we took:

- **One composite index with visible weights.** We built the **Priority Index** (0–100 per county) from six signals: never logged in, not enrolled, not completing, low female share, internet outages (IODA) and few local vacancies (KLMIS). Admins move the weight sliders, and missing signals are left out with the other weights rescaled.
- **Convergence.** A county is flagged when three or more signals are bad at once (signal ≥ 0.5). This flags places where one fix won't be enough.
- **Provenance on every number.** The new **Sources** tab lists each source with its status (ok / stale / error), last fetch, number of calls and records, refresh interval, licence and the exact endpoints called.
- **Country cards.** The Country Context tab has a card per country with the latest value and a sparkline for each indicator.
- **Estimates are labelled as estimates.** Forecasts show an 80% band. Smoothed ratios are marked with `*`, and hovering shows the raw value.

**Gapminder** turns long time series into motion. We built a reusable **animated bubble chart**: play, scrub through years, and click a bubble to draw its trail. It is used twice:

- **Countries 2000 → today:** GDP per person against internet use, sized by population.
- **Counties month by month:** cumulative registrations against enrolment rate.

**KLMIS** publishes a clean JSON API behind its dashboard (`/vacancies_intelligence_api/`), with these endpoints:

- `county-summary`
- `skills?county=`
- `by-sector`
- `by-occupation`
- `pressure`
- `job-quality`

Because the county names match ours after cleaning, the join takes one line.

## What the joins show (Kenya, live)

- **Supply vs demand quadrant.** Counties are split into three groups:
  - strong on both learners and jobs: Siaya, Nairobi, Mombasa, Nakuru, Kiambu, Kisumu, Kajiado;
  - demand ahead of learners: Baringo, Homa Bay, Machakos, Makueni, Kakamega, Nyeri and others;
  - hiring with no learners yet.
- **Entry bar.** 82% of advertised vacancies ask for post-secondary education. Most learners are teens and youth, so the pathway after the course matters more than the course alone.
- **Outages do not explain non-activation by themselves.** At province level, outage frequency and never-logged-in % correlate at about r = −0.3. Nairobi has the most outage events and also the best access. North-Eastern, Coast and Eastern combine frequent outages with more than 50% of learners never logging in, so offline-first content or SMS onboarding fits there.
- **Across countries,** each extra 10 points of national internet use goes with about +5 points of Truth Map activation (learner-weighted, 7 countries). Countries far below that line have a problem that connectivity does not explain.

## Method notes (read before quoting numbers)

- **Vacancies per learner is smoothed.** Raw ratios explode for small counties: 5 learners and 181 vacancies gives 3,620 per 100. Each county is pulled toward the national rate with 100 pseudo-learners (empirical Bayes) and ranked on a log scale.
- **IODA reports Kenya by former province,** so every county in a province shares the province's outage count. In Uganda, IODA regions are districts and join directly.
- **KLMIS is Kenya-only.** For other countries the Labour Market tab says so, and the Priority Index drops the demand signal.
- **Open-data answers are cached in the browser** (World Bank and Gapminder 24 h, KLMIS 1 h, GDACS 30 min, IODA 15 min). When a source is down, the last good copy is shown and marked stale.
- **County completion is an estimate,** as in the Truth Map.

## Ontology

The `tm:` ontology now models the open data as first-class objects, so the Turtle and JSON-LD exports carry it into GraphDB or Protégé.

**New classes:** Province, DataSource, DevelopmentIndicator, InternetOutage, Hazard, Vacancy, Sector, Skill.

**New properties:** `inProvince`, `hasVacancyDemand`, `inSector`, `demandsSkill`, `affectedByOutage`, `exposedTo`, `hasIndicator`, `fromSource`.

**New defined classes,** inferred by the reasoner:

- `ConnectivityConstrainedCounty`
- `HighDemandCounty`
- `ConvergenceCounty`

The ontology now has 31 classes plus 14 defined classes, 29 object properties and 22 data properties.

## Recommended next connections

These are ranked by how much each one would change decisions. **None of them has been tested yet:** check CORS, keys and terms before building.

1. **Youth population per county** (KNBS 2019 census tables, or WorldPop / UN WPP). Today we can say "13,706 learners" but not what share of 15–24 year-olds that is. A denominator turns every map into a coverage map and gives the Priority Index a "reach gap" signal. This is the highest-value gap.
2. **Mobile network coverage and speed** (Ookla open data tiles; ITU DataHub; GSMA coverage maps where licensed). IODA tells us when the internet goes down, not whether it was there to begin with. Coverage per county would separate "no signal" from "no onboarding". Ookla publishes Parquet files on AWS, so this probably needs a small backend job, not a browser call.
3. **Education baselines** (UNESCO UIS data API; Kenya MoE / KEMIS if accessible). Secondary completion and transition rates per country or county would show whether learners are in or out of school, which changes the outreach channel.
4. **KLMIS beyond vacancies.** Check whether KLMIS exposes training-provider (TVET) and labour-supply endpoints. Supply plus demand in one source would allow a true skills-gap measure per county.
5. **Weather and seasonality** (Open-Meteo, free and CORS-friendly). Rainy seasons and planting or harvest calendars may explain monthly registration dips better than outages.
6. **Conflict and displacement** (ACLED with a registered key; HDX HAPI). This matters for North-Eastern Kenya and the border districts, where many of the high-index counties sit.
7. **Our own platform logs.** Session device, bandwidth and time of day from the learning platform would turn the connectivity analysis from correlation into evidence. This is internal, but it is the strongest signal available.

## Where it lives

- **Code:**
  - `analytics-dashboard/js/external.js`: source clients, cache, provenance.
  - `js/adv-data.js`: joins, Priority Index, forecast, simulator.
  - `js/adv-views.js`: tabs, motion chart, Kenya map.
  - `data/kenya-counties.js`: 47 county boundaries.
- **Tabs:** Country Context · Labour Market · Connectivity & Hazards · Priority Index · Sources. The Cohorts tab also gains a forecast and a county motion chart.
