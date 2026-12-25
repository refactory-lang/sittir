import { describe, expect, it } from 'vitest';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import { formatSource } from '../../../format-source.ts';
import type { ConstsEmitInput } from '../../inputs/consts-options.ts';
import { emitThroughPin } from './support.ts';

const written = async (input: ConstsEmitInput): Promise<string> => {
	const { text, diagnostics } = emitThroughPin('src/consts.ts', input);
	expect(diagnostics).toEqual([]);
	return formatSource('src/consts.ts', text!);
};

const input: ConstsEmitInput = {
	interiors: [
		{ kind: 'comment', regex: '^;(?<content>(?:[^\\x0A]*))$', slots: [{ name: 'content', propertyName: 'content' }] },
		{ kind: 'raw_string', regex: "^'(?<flag>x)?é\u0000\u001f(?<content>.*)$", slots: [{ name: 'flag', propertyName: 'flag', flag: true }, { name: 'content', propertyName: 'content' }] }
	],
	innerKinds: ['block', 'program'],
	bitflags: [
		{ name: 'Modifiers', kind: 'function_item', field: 'modifiers', none: true, members: [{ name: 'Async', shift: 0 }, { name: 'Unsafe', shift: 1 }] },
		{ name: 'Required', kind: 'param', field: 'flags', none: false, members: [{ name: 'Le', shift: 0 }, { name: 'Ge', shift: 1 }] }
	]
};

describe.skipIf(!isBootstrapped(bootstrapDir()))('the consts module through the pinned builders', () => {
	it('writes token interiors, inner sites and and bitflag enums', async () => {
		const text = await written(input);
		expect(text).toContain("import type { TokenInterior } from '@sittir/common/utils';");
		expect(text).toContain("comment: { regex: '^;(?<content>(?:[^\\\\x0A]*))$', slots: [{ name: 'content', propertyName: 'content' }] }");
		expect(text).toContain('\\u00e9\\u0000\\u001f');
		expect(text.split('').some((unit) => unit < ' ' && unit !== '\n' && unit !== '\t')).toBe(false);
		expect(text).toContain("{ name: 'flag', propertyName: 'flag', flag: true }");
		expect(text).toMatch(/\} as const satisfies \{\s*readonly \[kind: string\]: TokenInterior;?\s*\};/);
		expect(text).toContain("export const INNER_SITES: ReadonlySet<string> = new Set<string>(['block', 'program']);");
		expect(text).toMatch(/export enum Modifiers \{\s*None = 0,\s*Async = 1 << 0,\s*Unsafe = 1 << 1,?\s*\}/);
		expect(text).toMatch(/export enum Required \{\s*Le = 1 << 0,\s*Ge = 1 << 1,?\s*\}/);
	});

	it('writes no token interiors import when there are none', async () => {
		const text = await written({ interiors: [], innerKinds: ['program'], bitflags: [] });
		expect(text).not.toContain('TokenInterior');
		expect(text).toContain("new Set<string>(['program'])");
	});
});
