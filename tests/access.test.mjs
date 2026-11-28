import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as cedar from '@cedar-policy/cedar-wasm/nodejs';
import { decideAll, initialOptions } from '../src/lib/access.js';

const data = JSON.parse(await readFile(new URL('../src/lib/access-data.json', import.meta.url), 'utf8'));
const grid = matrix => Object.fromEntries(Object.entries(matrix).map(([person, row]) => [person, Object.values(row).map(cell => ({ allow: 'Y', forbid: 'F', none: '.', error: '!' })[cell.outcome]).join('')]));

// Columns: view 101, edit 101, edit 103, approve 201, approve 202, grant building_admin to Dave.
// This is the access matrix from the course (lesson 5.1), kept green through every module.
// The building_admin grant is a forbid for everyone who is not an organisation admin, so it reaches Bob, Nora and Ravi too.
const expected = { 1: 'YY.YFF', 2: '.....F', 3: 'YYYYYY', 4: 'Y.YF.F', 5: '.....F', 6: '.....F' };

test('the first view matches the course access matrix', () => {
  assert.equal(cedar.getCedarSDKVersion(), data.cedarVersion);
  assert.deepEqual(grid(data.initial), expected);
  assert.deepEqual(grid(decideAll(cedar, data, initialOptions)), expected);
});

test('revoking Alice closes her admin answers only', () => {
  const g = grid(decideAll(cedar, data, { ...initialOptions, revokeAlice: true }));
  assert.equal(g[1], '....FF');
  assert.deepEqual({ ...g, 1: expected[1] }, expected);
});

test('without the self-approval forbid, Alice approves her own inspection', () => {
  const g = grid(decideAll(cedar, data, { ...initialOptions, selfApproval: false }));
  assert.equal(g[1][4], 'Y');
});

test('an admin role does not let Dave approve his own inspection or promote himself', () => {
  const g = grid(decideAll(cedar, data, { ...initialOptions, daveAdmin: true }));
  assert.equal(g[4], 'YYYFYF');
});
