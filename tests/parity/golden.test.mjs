import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CASES } from './cases.mjs';
import { runEngine, summarize } from './run.mjs';

const golden = JSON.parse(readFileSync(new URL('./golden.json', import.meta.url)));
for (const [name, steps] of Object.entries(CASES)) {
  test(`Parität GewitterRadar ${golden.reference.commit}: ${name}`, () => assert.deepEqual(summarize(runEngine(steps)), golden.cases[name]));
}
