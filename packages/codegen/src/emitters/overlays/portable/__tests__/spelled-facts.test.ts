import type { Body } from '@semmetree/model/render-body';
import { describe, expect, it } from 'vitest';
import { type GrammarInput, readBindings, resolveRoutes } from '../../../../bindings/index.ts';
import { modelNode as node, modelSlot as slot } from '../../../../__tests__/helpers/slot-model.ts';
import { EMPTY_VOCABULARY } from '../../../../__tests__/helpers/vocabulary.ts';
import { portableSpellingOf } from '../spelled-facts.ts';

const MODEL = new Map(
	[
		node('decorated', [slot('decorators', ['decorator'], { multiple: true }), slot('definition', ['method'])]),
		node('decorator', [slot('path', ['dotted']), slot('arguments', ['call_arguments'], { required: false })]),
		node('dotted', [slot('qualifier', ['dotted'], { required: false }), slot('name', ['identifier'])]),
		node('call_arguments'),
		node('method'),
		node('identifier')
	].map((n) => [n.kind, n])
);

const BODIES: Readonly<Record<string, Body>> = {
	decorator: [
		{ kind: 'text', text: '@' },
		{ kind: 'slot', name: 'path' },
		{ kind: 'if', arms: [{ test: 'arguments', body: [{ kind: 'slot', name: 'arguments' }] }], fallback: undefined },
		{ kind: 'tokenSeam', text: '\n' }
	],
	dotted: [
		{ kind: 'if', arms: [{ test: 'qualifier', body: [{ kind: 'slot', name: 'qualifier' }, { kind: 'text', text: '.' }] }], fallback: undefined },
		{ kind: 'slot', name: 'name' }
	]
};

const ITEM_PATHS = ['(decorator) @attribute', '(decorator path: (_) @path)', '(decorator arguments: (_) @arguments)', '(dotted) @identifier.qualified', '(dotted qualifier: (_) @qualifier)', '(dotted name: (_) @name)'];

const spellingOf = async (decorator: string, predicates: string, bodies: Readonly<Record<string, Body>> = BODIES) => {
	const bindings = await readBindings([...ITEM_PATHS, `((decorated ${decorator} (method) @declaration.method.static) ${predicates})`].join('\n'));
	const input: GrammarInput = { grammar: 'g', bindings, model: MODEL, textTokens: new Set(), layoutSlots: [], vocabulary: EMPTY_VOCABULARY };
	const routes = resolveRoutes(input);
	return portableSpellingOf(routes.readEntries.get('method')![0]!, MODEL, routes, (kind) => bodies[kind]);
};

describe('portableSpellingOf', () => {
	it('leaves the fields a claim negates out of the item, and spells what the item holds in the slot its tests enter', async () => {
		expect(await spellingOf('(decorator !arguments path: (dotted !qualifier name: (identifier) @_d))', '(#eq? @_d "staticmethod")')).toEqual({
			item: { $path: 'attribute', path: { $path: 'identifier.qualified', name: 'staticmethod' } },
			text: ['staticmethod']
		});
	});

	it('spells a gated part whose slot the claim states', async () => {
		const spelled = await spellingOf('(decorator !arguments path: (dotted qualifier: (dotted !qualifier name: (identifier) @_m) name: (identifier) @_d))', '(#eq? @_m "typing") (#eq? @_d "override")');
		expect(spelled).toEqual({
			item: { $path: 'attribute', path: { $path: 'identifier.qualified', qualifier: { $path: 'identifier.qualified', name: 'typing' }, name: 'override' } },
			text: ['typing.override']
		});
	});

	it.each([
		['on the item', '(decorator path: (dotted !qualifier name: (identifier) @_d))', "decorator's arguments"],
		['on a node beneath it', '(decorator !arguments path: (dotted name: (identifier) @_d))', "dotted's qualifier"]
	])('refuses a claim that neither states nor negates a slot %s, which would build back without it', async (_where, decorator, unstated) => {
		await expect(spellingOf(decorator, '(#eq? @_d "staticmethod")')).rejects.toThrow(`its tests neither state nor negate ${unstated}, so an item that holds one would build back without it`);
	});

	it('refuses a gate that tests the kind a stated slot holds', async () => {
		const bodies = { ...BODIES, dotted: [{ kind: 'if' as const, arms: [{ test: 'name', kinds: ['identifier'], body: [{ kind: 'slot' as const, name: 'name' }] }], fallback: undefined }] };
		await expect(spellingOf('(decorator !arguments path: (dotted !qualifier name: (identifier) @_d))', '(#eq? @_d "staticmethod")', bodies)).rejects.toThrow("dotted's render body tests the kind its name holds");
	});
});
