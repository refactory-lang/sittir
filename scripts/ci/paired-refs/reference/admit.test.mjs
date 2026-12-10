import assert from 'node:assert/strict';
import { test } from 'node:test';
import { admits } from './admit.mjs';

test('typescript also needs oxfmt to format the file', () => {
  assert.equal(admits('typescript', { sittirErrors: 0, oxfmtErrors: 1 }), false);
  assert.equal(admits('typescript', { sittirErrors: 0, oxfmtErrors: 0 }), true);
});

test("every other grammar admits on sittir's parse alone", () => {
  assert.equal(admits('rust', { sittirErrors: 0 }), true);
  assert.equal(admits('rust', { sittirErrors: 2 }), false);
});
