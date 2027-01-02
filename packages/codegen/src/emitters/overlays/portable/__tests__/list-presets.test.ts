import { describe, expect, it } from 'vitest';
import type { PortableBuildArm, PortableBuildTable, PortablePreset } from '@semmetree/model/portable-table';
import { uncoveredListPresets, type ListPresetInput } from '../list-presets.ts';

const route = (...keys: string[]): PortablePreset['steps'] => keys.map((key) => ({ key }));

const tableOf = (arm: Partial<PortableBuildArm>): PortableBuildTable =>
	({ paths: { getter: { arms: [{ kind: 1, presets: [], modifiers: {}, slots: [], when: [], ...arm }] } } }) as unknown as PortableBuildTable;

const input = (arm: Partial<PortableBuildArm>, claims: unknown = [], planned: readonly string[] = []): ListPresetInput => ({
	table: tableOf(arm),
	kindOf: (id) => (id === 1 ? 'method' : undefined),
	slotAt: (kind, key) =>
		kind === 'method' && key === 'parameters' ? { list: false, kinds: ['parameters'] } : kind === 'parameters' && key === 'items' ? { list: true, kinds: ['identifier'] } : undefined,
	textOfKind: (id) => (id === 7 ? 'static' : undefined),
	claimsAt: () => claims,
	modifierPlanned: (_kind, modifier) => planned.includes(modifier)
});

const self: PortablePreset = { steps: route('parameters', 'items'), text: 'self' };

describe('a preset whose route crosses a list', () => {
	it('is reported when nothing claims what it writes', () => {
		expect(uncoveredListPresets(input({ presets: [self] }))).toEqual(['getter (method) presets parameters.items text "self"']);
	});

	it('is covered by a claim testing the same text', () => {
		const claims = [{ up: 0, via: [], plan: { op: 'child', of: { op: 'eq', text: 'self' } } }];
		expect(uncoveredListPresets(input({ presets: [self] }, claims))).toEqual([]);
	});

	it('is covered by a claim testing the same kind, or that kind\'s text', () => {
		const preset: PortablePreset = { steps: route('parameters', 'items'), kind: 7 };
		expect(uncoveredListPresets(input({ presets: [preset] }, [{ plan: { op: 'is', types: [7] } }]))).toEqual([]);
		expect(uncoveredListPresets(input({ presets: [preset] }, [{ plan: { op: 'eq', text: 'static' } }]))).toEqual([]);
		expect(uncoveredListPresets(input({ presets: [preset] }, [{ plan: { op: 'is', types: [8] } }]))).toEqual(['getter (method) presets parameters.items kind 7']);
	});

	it('is not covered by a claim that rejects what it writes, or accepts it only as one of several alternatives', () => {
		const eq = { op: 'eq', text: 'self' };
		const other = { op: 'eq', text: 'other' };
		expect(uncoveredListPresets(input({ presets: [self] }, [{ plan: { op: 'not', of: eq } }]))).toHaveLength(1);
		expect(uncoveredListPresets(input({ presets: [self] }, [{ plan: { op: 'or', of: [other, eq] } }]))).toHaveLength(1);
		expect(uncoveredListPresets(input({ presets: [self] }, [{ plan: { op: 'or', of: [eq, eq] } }]))).toEqual([]);
		expect(uncoveredListPresets(input({ presets: [self] }, [{ plan: { op: 'and', of: [other, { op: 'child', of: eq }] } }]))).toEqual([]);
	});

	it('is covered, for a modifier\'s preset, by the modifier\'s own read plan', () => {
		const modifiers = { static: { presets: [{ steps: route('parameters', 'items'), kind: 7 }] } };
		expect(uncoveredListPresets(input({ modifiers }, [], ['static']))).toEqual([]);
		expect(uncoveredListPresets(input({ modifiers }))).toEqual(['getter (method) modifier static parameters.items kind 7']);
	});

	it('is not asked of a route with no list on it', () => {
		expect(uncoveredListPresets(input({ presets: [{ steps: route('parameters'), text: 'self' }] }))).toEqual([]);
	});
});
