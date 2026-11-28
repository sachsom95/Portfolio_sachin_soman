// Builds src/lib/access-data.json from the Caretaker course export (authz-data.json).
// Usage: node scripts/build-access-data.mjs path/to/authz-data.json
// The first view of the access lab is computed here with the same Cedar version the page loads.
import { readFile, writeFile } from 'node:fs/promises';
import * as cedar from '@cedar-policy/cedar-wasm/nodejs';
import { decideAll, initialOptions, options, variantKey, compact } from '../src/lib/access.js';

const source = process.argv[2];
if (!source) throw new Error('Pass the path to the course export authz-data.json');
const exported = JSON.parse(await readFile(source, 'utf8'));
if (exported.cedarVersion !== cedar.getCedarSDKVersion()) throw new Error(`Export used Cedar ${exported.cedarVersion}, this site has ${cedar.getCedarSDKVersion()}`);

const data = { cedarVersion: exported.cedarVersion, schema: exported.schema, policies: exported.policies, entities: exported.entities };
const check = cedar.validate({ schema: data.schema, policies: { staticPolicies: data.policies } });
if (check.type !== 'success' || check.validationErrors.length) throw new Error(`Policies do not validate: ${JSON.stringify(check)}`);
data.initial = decideAll(cedar, data, initialOptions);
// Every combination of the lab switches, as compact rows, for the homepage teaser (which does not load the engine).
data.variants = {};
for (let n = 0; n < 2 ** options.length; n++) {
  const settings = Object.fromEntries(options.map((option, i) => [option.id, Boolean(n & (1 << i))]));
  data.variants[variantKey(settings)] = compact(decideAll(cedar, data, settings));
}

await writeFile(new URL('../src/lib/access-data.json', import.meta.url), `${JSON.stringify(data, null, 1)}\n`);
const cells = Object.values(data.initial).flatMap(row => Object.values(row));
console.log(`Wrote access-data.json: ${Object.keys(data.policies).length} policies, ${data.entities.length} entities, ${cells.filter(c => c.outcome === 'allow').length}/${cells.length} allowed.`);
