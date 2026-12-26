import { tmpdir } from 'node:os';
import { expect, it } from 'vitest';
import { buildInstructions } from '../src/profile/build-instructions.ts';

it('says which checkout has no built packages', () => {
	expect(() => buildInstructions('python', { base: tmpdir(), other: tmpdir() })).toThrow(/packages\/python\/dist\/index\.js isn't there: build the packages of .* first/);
});

it.each([
	['pairs', 0],
	['pairs', NaN],
	['rounds', 0],
	['rounds', 1.5]
])('refuses %s %d', (name, count) => {
	expect(() => buildInstructions('python', { base: tmpdir(), other: tmpdir(), [name]: count })).toThrow(`${name} is ${count}: it must be a whole number of 1 or more`);
});
