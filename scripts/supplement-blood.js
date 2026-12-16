import 'dotenv/config';
import fetch from 'node-fetch';
import { readFileSync, writeFileSync } from 'fs';

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter'
];

const QUERY = `
[out:json][timeout:120];
area["ISO3166-1"="US"][admin_level=2]->.usa;
(
  node["amenity"="blood_donation"](area.usa);
  way["amenity"="blood_donation"](area.usa);
);
out center tags;
`;

function slugify(str) {
  return (str || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

async function main() {
  console.log('Querying Overpass for blood donation centers...');

  let res;
  for (const url of OVERPASS_ENDPOINTS) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        res = await fetch(url, {
          method: 'POST',
          body: `data=${encodeURIComponent(QUERY)}`,
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
        });
        if (res.ok) break;
        console.log(`Overpass attempt ${attempt} on ${url} failed (${res.status}), retrying in ${attempt * 15}s...`);
      } catch (err) {
        console.log(`Overpass attempt ${attempt} on ${url} errored (${err.code}), retrying in ${attempt * 15}s...`);
      }
      if (attempt < 3) await new Promise(r => setTimeout(r, attempt * 15000));
    }
    if (res?.ok) break;
    console.log(`All attempts failed for ${url}, trying next endpoint...`);
    res = null;
  }

  if (!res?.ok) throw new Error('All Overpass endpoints failed');
  const json = await res.json();

  const today = new Date().toISOString().slice(0, 10);
  const existing = JSON.parse(readFileSync('data/health.json', 'utf8'));
  const existingOsmIds = new Set(existing.map(p => p.overtureId).filter(Boolean));

  let added = 0;
  for (const el of json.elements) {
    const name = el.tags?.name || 'Blood Donation Center';
    const osmId = `osm_${el.type}_${el.id}`;
    if (existingOsmIds.has(osmId)) continue;

    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (!lat || !lng) continue;

    const state = (el.tags?.['addr:state'] || '').replace(/^US-/, '');
    const city = el.tags?.['addr:city'] || null;
    const suffix = String(el.id).slice(-6);

    existing.push({
      id: `health_${slugify(state)}_${slugify(city)}_blood_donation_${suffix}`,
      name,
      brand: null,
      type: 'health',
      subtype: 'blood_bank',
      address: el.tags?.['addr:street']
        ? `${el.tags['addr:housenumber'] || ''} ${el.tags['addr:street']}`.trim()
        : null,
      city,
      state,
      zip: el.tags?.['addr:postcode'] || null,
      lat,
      lng,
      website: el.tags?.website || null,
      phone: el.tags?.phone || null,
      verified: false,
      active: true,
      flagged: false,
      flagCount: 0,
      ratingAvg: null,
      ratingCount: 0,
      overtureId: osmId,
      lastUpdated: today
    });
    added++;
  }

  writeFileSync('data/health.json', JSON.stringify(existing, null, 2));
  console.log(`Added ${added} blood donation centers. Total: ${existing.length}`);
}

main().catch(err => { console.error(err); process.exit(1); });
