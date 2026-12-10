# Truth Map Analytics

A live analytics dashboard for the AI Teacher programme. It is the static `truth-map-dashboard.html` story dashboard rebuilt on **live data**: the same API, key, sign-in and calculations as the Truth Map (`truth-map-world.html`), plus an ontology layer and deeper charts.

## Run it

```bash
npm run dashboard:config        # once: writes ../truth-map-config.js from .env (shared with the Truth Map)
open analytics-dashboard/index.html
```

Webflow: `npm run analytics:cdn`, then follow the Truth Map Analytics section of [HOSTING.md](../HOSTING.md).

Or serve it at `http://localhost:8765/analytics-dashboard/`:

```bash
npm run analytics:serve
```

No build step and no npm packages: plain HTML, CSS and JavaScript. Chart.js, D3, d3-sankey and topojson load from CDNs.

## Where the data comes from

Every call goes to the same v1 endpoints the Truth Map uses (`DASHBOARD_API_BASE`):

| Endpoint | Used for |
| --- | --- |
| `/countries` | World map, country list, data quality |
| `/countries/courses` | Course picker |
| `/countries/course-breakdown` | Completion by course and age, the funnel's last step |
| `/countries/county-breakdown?groupBy=ageGroup` | Every county / age measure, risk model, interventions, County × Course matrix |
| `/countries/cohort-progress` | Cohorts tab (registration-month cohorts) |
| `/countries/assignment-scores` | Assessment tab |
| `/auth/login`, `/me` | Sign in and organisation filter |

**Live:** answers are cached in the browser the same way as the Truth Map (fresh for 5 to 30 minutes, shared cache). The dashboard re-queries the API every `refreshMinutes` (default 5), skipping the cache. **↻ Refresh** does the same on demand, and the badge shows when the last answer arrived.

Country spellings and county free text are cleaned with the Truth Map's rules (`js/normalize.js`), and the risk weights and the seven intervention rules are identical (`js/model.js`). So both dashboards show the same numbers.

## Tabs

Three groups, read left to right:

- **Our learners:** Overview · Reach · Activation · Gender · Courses · Age · Cohorts · Assessment · Dropout Risk · Interventions
- **Learners + the world:** Learners & Jobs (KLMIS) · Connectivity (IODA, GDACS) · Country Context (World Bank, Gapminder) · Priority Index · Ontology
- **About:** About (OpenStreetMap reference map, colour key, sources) · Data Quality · Sources

Every tab opens with one bold takeaway computed from the live data and a "→ so what" line (`js/verdicts.js`). Card explanations sit behind the ⓘ next to each title.

## Open data

Five open sources are joined to Truth Map learners. They are called from the browser with no keys, cached locally, and fall back to the last good copy when a source is down. See [CONNECTIONS.md](CONNECTIONS.md) for findings and recommended next connections.

| Source | Endpoint | Used for |
| --- | --- | --- |
| World Bank WDI | `api.worldbank.org/v2/country/…/indicator/…` | Country Context: country card, readiness radar, connectivity-vs-activation fit, comparison table |
| Gapminder | `small-waffle.gapminder.org/v3/fasttrack` | Country Context: animated wealth × connectivity chart |
| KLMIS (Kenya) | `labourmarket.go.ke/vacancies_intelligence_api/` | Labour Market tab; "few local vacancies" signal |
| IODA | `api.ioda.inetintel.cc.gatech.edu/v2/outages/…` | Connectivity tab; "internet outages" signal |
| GDACS | `gdacs.org/gdacsapi/api/events/geteventlist` | Connectivity tab: disaster timeline, map and alerts |

The **Priority Index** blends six signals with adjustable weights into a 0–100 score per county. **Convergence** flags counties with three or more adverse signals. The **what-if simulator** projects extra logins, enrolments and completions from onboarding and assignment drives.

## Ontology

`js/ontology.js` defines the **Truth Map Learning Ontology** (`tm:`, `https://oiedu.co.uk/ontology/truth-map#`):

- **TBox:** 31 classes (Country, County, Learner, Organisation, Course, Session, Enrollment, Completion, AgeGroup, Gender, CohortMonth, FunnelStage, RiskSignal, RiskBand, InterventionTrigger, Action…) and 14 defined classes, such as `HighRiskCounty ≡ County ⊓ ∃riskScore.[>45]` and `ConvergenceCounty`. The open-data extension adds Province, DataSource, DevelopmentIndicator, InternetOutage, Hazard, Vacancy, Sector and Skill. 29 object properties carry OWL characteristics (functional, transitive `precedes`, `inverseOf`, and the property chain `needsAction = firesTrigger ∘ recommends`). 22 datatype properties have their API lineage.
- **ABox:** individuals built from the live answers for the selected country and course.
- **Reasoner:** SWRL-style rules infer derived measures, risk bands, main drivers, triggers, defined-class membership, inverse and transitive edges, and property-chain actions. Each inferred triple records the rule that produced it.
- **Views:** schema diagram, force-directed knowledge graph with an inspector, reasoning Sankey, correlation matrix, relationship-chain health, a searchable inferred-facts table and data lineage.
- **Export:** Turtle (`.ttl`), JSON-LD and county CSV, for Protégé, GraphDB or any RDF tool.

## Admin: hide and show charts

1. Click **🔒 Admin** and enter the admin code (`DASHBOARD_ADMIN_PIN`, the same as the Truth Map).
2. Every tab, headline number and chart gets a **Hide / Show** button. Hidden items are dimmed for you and invisible to everyone else using this browser.
3. **Manage list…** shows everything in one place. **Save for everyone…** gives a `DASHBOARD_ANALYTICS_HIDDEN=` line. Put it in `.env`, run `npm run dashboard:config`, and share the new `truth-map-config.js`.

The PIN only deters casual users: it is readable in the config file.

## Files

| File | What it does |
| --- | --- |
| `index.html` | Layout: masthead, filters, tabs, cards, dialogs |
| `css/dashboard.css` | Styles (design tokens from `truth-map-dashboard.html`) |
| `js/config.js` | Defaults merged with `window.TRUTH_MAP_CONFIG` |
| `js/api.js` | Fetch, key header, sign-in token, stale-while-revalidate cache |
| `js/normalize.js` | Country aliases and county cleanup |
| `js/model.js` | Loaders, county/age rows, risk model, intervention rules, cohorts, assessment |
| `js/ontology.js` | TBox, ABox builder, reasoner, Turtle / JSON-LD export |
| `js/external.js` | Open-data clients (World Bank, Gapminder, KLMIS, IODA, GDACS), cache and provenance |
| `js/adv-data.js` | Joins, province roll-up, Priority Index, simulator, forecast |
| `js/adv-views.js` | Open-data tabs, Gapminder-style motion chart, Kenya county map |
| `data/kenya-counties.js` | Kenya county boundaries (47, with former province) |
| `js/charts.js` | Chart.js charts and tables for every tab |
| `js/diagrams.js` | D3: world map, treemaps, Sankeys, schema, knowledge graph, correlation matrix |
| `js/admin.js` | Admin mode, hide / show |
| `js/verdicts.js` | The one-line takeaway at the top of each tab |
| `js/about.js` | About tab: OpenStreetMap map, colour key, source list |
| `js/app.js` | Boot, filters, tabs, KPIs, live refresh, sign-in |

## Notes

- Cohort ranges longer than about 6 months can hit the API's 60-second limit for Kenya. The default is 6 months; the 12 and 24 month buttons may time out.
- Completion per county is an **estimate**: the API gives completion per course and age group, not per county. The dashboard weights each county by its own age mix, as the Truth Map does.
- Learners whose country value is a county name or "Unknown" are moved into their country by the Truth Map, but not here. They appear under Data Quality → "Country values not placed".
