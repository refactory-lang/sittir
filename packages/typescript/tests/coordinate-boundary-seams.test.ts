import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { edited } from '../../common/tests/support/edited-render.ts';
import typescript from '../src/index.ts';

const ts = await createEngine(typescript);

describe('an untouched list in an edited node meets its braces as its template renders it', () => {
	it.each([
		['export type { UserType };\n', 'export type { UserType };'],
		['export type { UserType } from "./User.js";\n', 'export type { UserType } from "./User.js";'],
		["export type { A, B, C as D } from 'mymodule';\n", "export type { A, B, C as D } from 'mymodule';"],
		["export type { A } from './z.ts';\n", "export type { A } from './z.ts';"]
	])('keeps the spaces inside the braces of %j', (source, text) => {
		expect(ts.render(edited(ts, source, text).node as never).toString()).toBe(text);
	});
});
