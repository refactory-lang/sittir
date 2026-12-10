import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { regexCorpus } from './derive-regex-corpus.mjs';

const entry = (path, text) => ({ path, bytes: Buffer.byteLength(text), sha256: createHash('sha256').update(text).digest('hex') });

test('writes each pattern as a file of its own, in file order', () => {
  const { manifest, files } = regexCorpus({ name: 'next.js', commit: 'c' }, [
    { path: 'a.ts', texts: ['a+b', '[x-z]{2}'] },
    { path: 'b.ts', texts: [] }
  ]);
  assert.deepEqual(files, [
    { path: 'a.ts/0.regex', text: 'a+b' },
    { path: 'a.ts/1.regex', text: '[x-z]{2}' }
  ]);
  assert.deepEqual(manifest.files, [entry('a.ts/0.regex', 'a+b'), entry('a.ts/1.regex', '[x-z]{2}')]);
  assert.equal(manifest.name, 'next.js-regex');
  assert.equal(manifest.grammar, 'regex');
  assert.equal(manifest.commit, 'c');
  assert.deepEqual(manifest.derivedFrom, { name: 'next.js', commit: 'c' });
});
