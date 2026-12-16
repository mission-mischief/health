import 'dotenv/config';
import { AthenaClient, StartQueryExecutionCommand, GetQueryExecutionCommand, GetQueryResultsCommand } from '@aws-sdk/client-athena';
import { writeFileSync, mkdirSync } from 'fs';

const athena = new AthenaClient({ region: process.env.AWS_DEFAULT_REGION || 'us-east-1' });
const OUTPUT_BUCKET = process.env.ATHENA_OUTPUT_BUCKET;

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
  "Gold's Gym": 'gym', 'Crunch Fitness': 'gym', 'YMCA': 'gym'
};

const QUERY = `
SELECT
  id,
  names.primary AS name,
  brand.names.primary AS brand,
  categories.primary AS category,
  addresses[1].freeform AS address,
  addresses[1].locality AS city,
  addresses[1].region AS state,
  addresses[1].postcode AS zip,
  to_hex(cast(geometry AS varbinary)) AS geometry,
  websites[1] AS website,
  phones[1] AS phone
FROM overture.places
WHERE addresses[1].country = 'US'
AND brand.names.primary IN (
  'American Red Cross','Vitalant','OneBlood','Versiti',
  'Gulf Coast Regional Blood Center',
  'CVS','CVS Pharmacy','Walgreens','Rite Aid',
  'Planet Fitness','LA Fitness','24 Hour Fitness',
  'Anytime Fitness','Gold''s Gym','Crunch Fitness','YMCA'
)
`;

function parsePoint(geometry) {
  if (!geometry) return null;
  try {
    const buf = Buffer.from(geometry, 'hex');
    if (buf.length < 21) return null;
    const lng = buf.readDoubleLE(5);
    const lat = buf.readDoubleLE(13);
    if (!isFinite(lng) || !isFinite(lat)) return null;
    return { lng, lat };
  } catch { return null; }
}

function slugify(str) {
  return (str || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

async function waitForQuery(queryExecutionId) {
  while (true) {
    const { QueryExecution } = await athena.send(new GetQueryExecutionCommand({ QueryExecutionId: queryExecutionId }));
    const state = QueryExecution.Status.State;
    if (state === 'SUCCEEDED') return;
    if (state === 'FAILED' || state === 'CANCELLED') {
      throw new Error(`Query ${state}: ${QueryExecution.Status.StateChangeReason}`);
    }
    await new Promise(r => setTimeout(r, 3000));
  }
}

async function fetchAllResults(queryExecutionId) {
  const rows = [];
  let nextToken;
  let headers;

  do {
    const params = { QueryExecutionId: queryExecutionId, MaxResults: 1000 };
    if (nextToken) params.NextToken = nextToken;
    const result = await athena.send(new GetQueryResultsCommand(params));

    if (!headers) {
      headers = result.ResultSet.ResultSetMetadata.ColumnInfo.map(c => c.Name);
      result.ResultSet.Rows.slice(1).forEach(r => rows.push(r));
    } else {
      result.ResultSet.Rows.forEach(r => rows.push(r));
    }
    nextToken = result.NextToken;
  } while (nextToken);

  return { headers, rows };
}

function rowToObject(headers, row) {
  const obj = {};
  headers.forEach((h, i) => { obj[h] = row.Data[i]?.VarCharValue ?? null; });
  return obj;
}

async function main() {
  console.log('Starting Athena query...');

  const { QueryExecutionId } = await athena.send(new StartQueryExecutionCommand({
    QueryString: QUERY,
    ResultConfiguration: { OutputLocation: `s3://${OUTPUT_BUCKET}/athena-results/` }
  }));

  console.log(`Query ID: ${QueryExecutionId}`);
  await waitForQuery(QueryExecutionId);
  console.log('Query succeeded. Fetching results...');

  const { headers, rows } = await fetchAllResults(QueryExecutionId);
  console.log(`Fetched ${rows.length} rows`);

  const today = new Date().toISOString().slice(0, 10);

  const places = rows.map(row => {
    const r = rowToObject(headers, row);
    const brand = r.brand || '';
    const state = (r.state || '').replace(/^US-/, '');
    const coords = parsePoint(r.geometry);
    if (!coords) return null;

    const suffix = (r.id || '').slice(-6) || Math.random().toString(36).slice(2, 8);
    return {
      id: `health_${slugify(state)}_${slugify(r.city)}_${slugify(brand)}_${suffix}`,
      name: r.name || brand,
      brand,
      type: 'health',
      subtype: BRAND_SUBTYPES[brand] || 'other',
      address: r.address || null,
      city: r.city || null,
      state,
      zip: r.zip || null,
      lat: coords.lat,
      lng: coords.lng,
      website: r.website || null,
      phone: r.phone || null,
      verified: false,
      active: true,
      flagged: false,
      flagCount: 0,
      ratingAvg: null,
      ratingCount: 0,
      overtureId: r.id || null,
      lastUpdated: today
    };
  }).filter(Boolean);

  mkdirSync('data', { recursive: true });
  writeFileSync('data/health.json', JSON.stringify(places, null, 2));
  console.log(`Wrote ${places.length} places to data/health.json`);
}

main().catch(err => { console.error(err); process.exit(1); });
