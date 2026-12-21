import { describe, expect, it } from 'vitest';
import { FULL_PIPELINE_TIMEOUT } from '@sittir/model/timeouts';
import { emitReadyModel } from '../../__tests__/helpers/emit-ready-model.ts';
import type { TypeExpression } from '../inputs/type-expression.ts';
import { emitTypesModules } from '../types.ts';

const FACTORY_TEXT_SITES = new Set<string>([
	'__slotHints__/SlotHint#0',
	'__slotHints__/Exclude#0',
	'__slotHints__/ListViewHint#0',
	'__inputHints__/NonEmptyArray#0',
	'accessor/accessor'
]);

function locations(type: TypeExpression, top: string, context: string): string[] {
	switch (type.kind) {
		case 'verbatimType':
			return [`${top}/${context}`];
		case 'genericType':
			return type.typeArguments.flatMap((argument, index) => locations(argument, top, `${type.name}#${index}`));
		case 'unionType':
		case 'intersectionType':
			return type.members.flatMap((member) => locations(member, top, context));
		case 'objectType':
			return type.members.flatMap((member) => locations(member.type, top, context));
		case 'tupleType':
			return type.elements.flatMap((element) => locations(element, top, context));
		case 'arrayType':
			return locations(type.element, top, context);
		case 'restType':
		case 'readonlyType':
		case 'parenthesizedType':
			return locations(type.type, top, context);
		case 'lookupType':
			return [type.type, type.indexType].flatMap((part) => locations(part, top, context));
		case 'functionType':
			return locations(type.returnType, top, 'accessor');
		default:
			return [];
	}
}

describe('the types module input', async () => {
	const grammars = ['rust', 'typescript'];
	const emitted = await Promise.all(
		grammars.map(async (grammar) => {
			const { nodeMap, generatedIdTables } = await emitReadyModel(grammar);
			return { grammar, items: emitTypesModules({ grammar, nodeMap, generatedIdTables }).types.items };
		})
	);

	it('carries a verbatim type only where the factory emitters write the type text', () => {
		const all = new Set<string>();
		for (const { items } of emitted) {
			const found = new Set(
				items.flatMap((item) =>
					item.kind === 'interface'
						? item.members.flatMap((member) => locations(member.type, typeof member.name === 'string' && member.name.startsWith('__') ? member.name : 'accessor', 'member'))
						: []
				)
			);
			expect([...found].filter((location) => !FACTORY_TEXT_SITES.has(location)).sort()).toEqual([]);
			for (const location of found) all.add(location);
		}
		expect([...all].sort()).toEqual([...FACTORY_TEXT_SITES].sort());
	});

	it('carries every interface and supertype union as an item of its own', () => {
		for (const { items } of emitted) {
			expect(items.filter((item) => item.kind === 'interface').length).toBeGreaterThan(0);
			const texts = items.flatMap((item) => (item.kind === 'verbatim' ? [item.text] : []));
			expect(texts.filter((text) => /^export interface \w+ \{\s*readonly \$type: TSKindId\./m.test(text))).toEqual([]);
			expect(texts.filter((text) => /^export type \w+ =\s*\n\s*\|/m.test(text))).toEqual([]);
		}
	});
}, FULL_PIPELINE_TIMEOUT);
