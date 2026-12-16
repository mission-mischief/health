# missionmischief-health

Health location data for the Mission Mischief project — covering blood banks, pharmacies, and gyms across the US. Powers missions involving community health participation and general mischief at health-adjacent venues.

## What's Included

| Category | Brands |
|---|---|
| Blood Bank | American Red Cross, Vitalant, OneBlood, Versiti, Gulf Coast Regional Blood Center |
| Pharmacy | CVS, Walgreens, Rite Aid |
| Gym | Planet Fitness, LA Fitness, 24 Hour Fitness, Anytime Fitness, Gold's Gym, Crunch Fitness, YMCA |

## Data

Served via GitHub Pages:
```
https://mission-mischief.github.io/missionmischief-health/data/health.json
```

Refreshed quarterly via GitHub Actions.

## Data Sources

Location data is sourced from the **[Overture Maps Foundation](https://overturemaps.org/) Places dataset**, queried via AWS Athena. Overture Maps data is made available under the [CDLA Permissive 2.0](https://cdla.dev/permissive-2-0/) license.

Blood bank coverage is supplemented using **[OpenStreetMap](https://www.openstreetmap.org/)** data via the Overpass API. OpenStreetMap data is © OpenStreetMap contributors, available under the [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/).

## License

MIT © 2026 [Loyal9 LLC](https://loyal9.com)
