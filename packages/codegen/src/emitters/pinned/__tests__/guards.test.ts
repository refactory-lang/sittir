import { describe, expect, it } from 'vitest';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import { formatSource } from '../../../format-source.ts';
import type { IsEmitInput } from '../../inputs/guards.ts';
import { emitThroughPin } from './support.ts';

const written = async (input: IsEmitInput): Promise<string> => {
	const { text, diagnostics } = emitThroughPin('src/is.ts', input);
	expect(diagnostics).toEqual([]);
	return formatSource('src/is.ts', text!);
};

const empty: IsEmitInput = {
	narrowImport: false,
	seats: false,
	memberRows: [],
	structural: [],
	others: [],
	idSets: [],
	varied: false,
	kindConsts: [],
	formConsts: [],
	supertypeConsts: [],
	structuralTable: [],
	otherTable: []
};

const input: IsEmitInput = {
	narrowImport: true,
	seats: true,
	memberRows: [{ key: { id: 459 }, members: [{ member: 'Alpha' }, { member: 'Beta' }], set: { form: 'name', name: '_supertype_459_ids' } }],
	structural: [
		{ form: 'method', key: 'alpha', predicate: { form: 'kind', discriminant: { form: 'kinds', refs: [{ member: 'Alpha' }] } } },
		{ form: 'object', key: 'beta', predicate: { form: 'kind', discriminant: { form: 'number' } }, members: [{ form: 'method', name: 'constructor', predicate: { form: 'seated', refs: [{ member: 'Beta' }, { id: 7 }] } }] }
	],
	others: [{ form: 'method', key: '459', predicate: { form: 'narrow', discriminant: { form: 'members', key: { id: 459 } } } }],
	idSets: [{ name: '_supertype_459_ids', ids: [1, 2] }],
	varied: true,
	kindConsts: [{ name: '_kind_Alpha_guard', value: { form: 'kind', test: 'g', ref: { member: 'Alpha' } } }],
	formConsts: [],
	supertypeConsts: [{ name: '_supertype_x_guard', value: { form: 'tree', base: { form: 'id', id: 3 }, members: [{ name: 'alpha', value: { form: 'name', name: '_kind_Alpha_guard' } }] } }],
	structuralTable: [{ key: 'alpha', value: { form: 'name', name: '_kind_Alpha_guard' } }],
	otherTable: [{ key: '459', value: { form: 'set', set: '_supertype_459_ids' } }]
};

describe.skipIf(!isBootstrapped(bootstrapDir()))('the guards module through the pinned builders', () => {
	it('writes the membership tables, the guard interface and the runtime guards', async () => {
		const text = await written(input);
		expect(text).toContain("import { storedSlotRead } from '@sittir/common/language';");
		expect(text).toContain("import type { NarrowTo } from '@sittir/types';");
		expect(text).toMatch(/\[459\]:\s*\|?\s*TSKindId\.Alpha\s*\|\s*TSKindId\.Beta;/);
		expect(text).toContain("'constructor'");
		expect(text).toContain('const _supertype_459_ids = new Set<number>([1, 2]);');
		expect(text).toContain('const _kind_Alpha_guard = _g(TSKindId.Alpha);');
		expect(text).toContain('const _supertype_x_guard = _vg(_mg(3), { alpha: _kind_Alpha_guard });');
		expect(text).toMatch(/459: _sg\(_supertype_459_ids\)/);
		expect(text).toContain('function _at<');
		expect(text).toContain('export const is = guardsWith(holdsKinds);');
	});

	it('writes an empty guard as a set with no argument and spells each seat tail', async () => {
		const seat = (hoisted: boolean, stored?: string): IsEmitInput['kindConsts'][number]['value'] => ({
			form: 'seat',
			host: '_kind_Host_guard',
			seat: 'body',
			child: { form: 'name', name: '_kind_Child_guard' },
			hoisted,
			...(stored === undefined ? {} : { stored })
		});
		const text = await written({
			...empty,
			seats: true,
			supertypeConsts: [
				{ name: 'a', value: seat(false) },
				{ name: 'b', value: seat(true) },
				{ name: 'c', value: seat(false, 'held') },
				{ name: 'd', value: seat(true, 'held') }
			],
			otherTable: [{ key: 'none', value: { form: 'empty' } }]
		});
		expect(text).toContain("const a = _at(_kind_Host_guard, 'body', _kind_Child_guard);");
		expect(text).toContain("const b = _at(_kind_Host_guard, 'body', _kind_Child_guard, true);");
		expect(text).toContain("const c = _at(_kind_Host_guard, 'body', _kind_Child_guard, false, 'held');");
		expect(text).toContain("const d = _at(_kind_Host_guard, 'body', _kind_Child_guard, true, 'held');");
		expect(text).toContain('none: _sg(new Set<number>())');
	});

	it('writes the fixed runtime and no optional helper when there is nothing to guard', async () => {
		const text = await written(empty);
		expect(text).toContain('export function isMember(kind: number, type: number): boolean');
		expect(text).toContain('export function guardsWith(test: KindTest): IsGuards');
		expect(text).not.toContain('storedSlotRead');
		expect(text).not.toContain('NarrowTo');
		expect(text).not.toContain('function _vg');
		expect(text).not.toContain('function _at');
		expect(text).toMatch(/const _members = new Map<number, ReadonlySet<number>>\(\[\]\);/);
		expect(text).toContain('const _single = new Map<number, ReadonlySet<number>>();');
	});
});
