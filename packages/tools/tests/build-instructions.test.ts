import { tmpdir } from 'node:os';
import { expect, it } from 'vitest';
import { buildInstructions } from '../src/profile/build-instructions.ts';

it('says which checkout has no built packages', () => {
	expect(() => buildInstructions('python', { base: tmpdir(), other: tmpdir() })).toThrow(/packages\/python\/dist\/index\.js isn't there: build the packages of .* first/);
});
