# missionmischief-health — Repo Roadmap & Handoff Notes

## What This Repo Is

Brand location data for Mission Mischief — health locations.
Blood banks, pharmacies, and gyms.
All health/body-adjacent missions live here.
Pulls from Overture Maps Places via AWS Athena. Serves via GitHub Pages.

Fetch URL:
```
https://mission-mischief.github.io/missionmischief-health/data/health.json
```

---

## Brands Covered

| Category | Brands |
|---|---|
| Blood Bank | American Red Cross, Vitalant, OneBlood, Versiti, Gulf Coast Regional Blood Center |
| Pharmacy | CVS, Walgreens, Rite Aid |
| Gym | Planet Fitness, LA Fitness, 24 Hour Fitness, Anytime Fitness, Gold's Gym, Crunch Fitness, YMCA |

---

## Missions That Use This Data

- M19 — Edward: Go to blood bank dressed as vampire, donate blood or time
- M20 — Bella: Donate blood or time at blood bank
- M47 — Mission Haiku: Read haiku dramatically (gym bulletin board)
- M48 — Ransom Note Haiku: Post magazine clipping haiku at gym

New missions unlocked by this data:
- Pharmacy mission — ask pharmacist for something that doesn't exist with complete sincerity
- Gym mission — do one rep of every machine, rate each one out loud

Confession templates:
```
M19: #ishowedupat[LOCATION]dressedlikeaVampireandtheyletmein
M20: #idonatedbloodat[LOCATION]andfeltlikeaheroforexactly10minutes
M48: #ipostedaransomnotehaikuonthebulletinboardat[LOCATION]
```

---

## Data Source

Overture Maps Places Dataset — same Athena setup as missionmischief-coffee.
See missionmischief-coffee ROADMAP.md for full Athena setup instructions.

**Note on blood banks:**
Blood donation centers are less consistently branded in Overture.
Supplement with Overpass query for `amenity=blood_donation` if Overture
coverage is thin for a given area.

Overpass supplement query:
```
[out:json][timeout:60];
area["ISO3166-1"="US"]->.usa;
(
  node["amenity"="blood_donation"](area.usa);
  way["amenity"="blood_donation"](area.usa);
);
out center tags;
```

---

## Repo Structure

```
missionmischief-health/
├── data/
│   └── health.json
├── scripts/
│   ├── fetch-health.js       # Overture Athena query
│   └── supplement-blood.js   # Overpass supplement for blood banks
├── .github/
│   └── workflows/
│       └── refresh.yml
└── ROADMAP.md
```

---

## The Athena Query

```sql
SELECT
  id,
  names.primary AS name,
  brand.name AS brand,
  categories.primary AS category,
  addresses.list[1].element.freeform AS address,
  addresses.list[1].element.locality AS city,
  addresses.list[1].element.region AS state,
  addresses.list[1].element.postcode AS zip,
  ST_X(ST_GeomFromBinary(geometry)) AS lng,
  ST_Y(ST_GeomFromBinary(geometry)) AS lat,
  websites.list[1].element AS website,
  phones.list[1].element AS phone
FROM overture.release__2025_01_22.place
WHERE addresses.list[1].element.country = 'US'
AND brand.name IN (
  'American Red Cross','Vitalant','OneBlood','Versiti',
  'Gulf Coast Regional Blood Center',
  'CVS','CVS Pharmacy','Walgreens','Rite Aid',
  'Planet Fitness','LA Fitness','24 Hour Fitness',
  'Anytime Fitness','Gold''s Gym','Crunch Fitness','YMCA'
)
```

---

## Brand → Subtype Mapping

```js
const BRAND_SUBTYPES = {
  'American Red Cross': 'blood_bank',
  'Vitalant': 'blood_bank',
  'OneBlood': 'blood_bank',
  'Versiti': 'blood_bank',
  'Gulf Coast Regional Blood Center': 'blood_bank',
  'CVS': 'pharmacy', 'CVS Pharmacy': 'pharmacy',
  'Walgreens': 'pharmacy', 'Rite Aid': 'pharmacy',
  'Planet Fitness': 'gym', 'LA Fitness': 'gym',
  '24 Hour Fitness': 'gym', 'Anytime Fitness': 'gym',
  'Gold\'s Gym': 'gym', 'Crunch Fitness': 'gym', 'YMCA': 'gym'
};
```

---

## Output Schema

```json
{
  "id": "health_ca_riverside_planetfitness_001",
  "name": "Planet Fitness",
  "brand": "Planet Fitness",
  "type": "health",
  "subtype": "gym",
  "address": "6225 Magnolia Ave",
  "city": "Riverside",
  "state": "CA",
  "zip": "92506",
  "lat": 33.9645,
  "lng": -117.3923,
  "website": "https://www.planetfitness.com",
  "phone": "(951) 555-0199",
  "verified": false,
  "active": true,
  "flagged": false,
  "flagCount": 0,
  "ratingAvg": null,
  "ratingCount": 0,
  "overtureId": "08f2a100...",
  "lastUpdated": "2025-01-01"
}
```

---

## GitHub Action — .github/workflows/refresh.yml

```yaml
name: Refresh Health Data

on:
  schedule:
    - cron: '0 5 1 */3 *'   # Quarterly — offset 3hrs from coffee repo
  workflow_dispatch:

jobs:
  refresh:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - name: Install dependencies
        run: npm install
      - name: Fetch health locations from Overture
        env:
          AWS_ACCESS_KEY_ID: ${{ secrets.AWS_ACCESS_KEY_ID }}
          AWS_SECRET_ACCESS_KEY: ${{ secrets.AWS_SECRET_ACCESS_KEY }}
          AWS_DEFAULT_REGION: us-east-1
          ATHENA_OUTPUT_BUCKET: ${{ secrets.ATHENA_OUTPUT_BUCKET }}
        run: node scripts/fetch-health.js
      - name: Supplement blood banks from Overpass
        run: node scripts/supplement-blood.js
      - name: Commit updated data
        run: |
          git config user.name "github-actions[bot]"
          git config user.email "github-actions[bot]@users.noreply.github.com"
          git add data/health.json
          git diff --staged --quiet || git commit -m "chore: refresh health data $(date -u +%Y-%m-%d)"
          git push
```

---

## package.json

```json
{
  "name": "missionmischief-health",
  "version": "1.0.0",
  "type": "module",
  "scripts": { "fetch": "node scripts/fetch-health.js" },
  "dependencies": {
    "@aws-sdk/client-athena": "^3.0.0",
    "@aws-sdk/client-s3": "^3.0.0",
    "node-fetch": "^3.3.2"
  }
}
```

---

## First Run Checklist

- [ ] Athena connection already set up (shared from coffee repo)
- [ ] Create repo under mission-mischief org
- [ ] Enable GitHub Pages + `.nojekyll` + `_config.yml`
- [ ] `npm install` + `npm run fetch` locally
- [ ] Run supplement-blood.js to fill gaps
- [ ] Commit and push `data/health.json`
- [ ] Add GitHub Action
- [ ] Confirm live at GitHub Pages URL

---

## Status
- [ ] Repo created
- [ ] Initial data seeded
- [ ] Blood bank supplement run
- [ ] GitHub Action running
- [ ] GitHub Pages live
