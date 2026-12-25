import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const rustTypes = () => readFileSync('packages/rust/src/types.ts', 'utf8');
const typesOf = (grammar: string): string => readFileSync(`packages/${grammar}/src/types.ts`, 'utf8');

function interfaceBlock(src: string, name: string): string {
	const start = src.indexOf(`export interface ${name} {`);
	return src.slice(start, src.indexOf('\n}\n', start));
}

describe('__slotHints__', () => {
	it('a config kind stamps each slot with the input its $with setter takes', () => {
		const fn = interfaceBlock(rustTypes(), 'FunctionItem');
		expect(fn).toContain('readonly __slotHints__?: {');
		expect(fn).toContain("readonly parameters: SlotHint<NonNullable<T.FunctionItem.Config>['parameters']>;");
		expect(fn).toContain("readonly visibilityModifier: SlotHint<NonNullable<T.FunctionItem.Config>['visibilityModifier'], true>;");
	});
	it('a slot that counts a repeated keyword stamps the kind of the keyword', () => {
		expect(interfaceBlock(typesOf('python'), 'ImportPrefix').replace(/\s+/g, ' ')).toContain('readonly $counted: { readonly dots: TSKindId.Dot; };');
		expect(interfaceBlock(rustTypes(), 'FunctionItem')).not.toContain('$counted');
	});
	it('a slot set with rest arguments stamps its rest type and says so', () => {
		expect(interfaceBlock(rustTypes(), 'TupleTypeElements')).toMatch(
			/readonly items: SlotHint<\s*NonEmptyArray<[^;]*>,\s*false,\s*true\s*>;/
		);
	});
	it('an elements seat stamps the config object of its group beside its rest type', () => {
		expect(interfaceBlock(rustTypes(), 'ParametersElements')).toMatch(
			/readonly items: SlotHint<\s*NonEmptyArray<[^;]*>,\s*false,\s*true,\s*T\.AttributedParameter\.Config\s*>;/
		);
	});
	it('a multiple slot whose storage is not verbatim is set with rest arguments too, typed off its config field', () => {
		expect(interfaceBlock(rustTypes(), 'Block').replace(/\s+/g, ' ')).toContain(
			"readonly statements: SlotHint< Extract<NonNullable<NonNullable<T.Block.Config>['statements']>, readonly unknown[]>[number][], true, true >;"
		);
	});
	it('a parameter branch stamps its plain-or-receiver choice and has no list view', () => {
		const ps = interfaceBlock(rustTypes(), 'Parameters').replace(/\s+/g, ' ');
		expect(ps).toContain('readonly elements: SlotHint<T.ParametersElements | T.ParametersElementsReceiver, true>;');
		expect(ps).not.toContain('$listView');
	});
	it('the ordinary list stamps its admitted items and delimiter options', () => {
		const list = interfaceBlock(rustTypes(), 'ParametersElements').replace(/\s+/g, ' ');
		expect(list).toContain('$listView: ListViewHint< T.AttributedParameter | T.Parameter | T.VariadicParameter | TSKindId.Underscore | T.Type, { delimiter?: Delimiter.None | Delimiter.Trailing | Delimiter.TrailingIfBroken; } >');
	});
	it('a list slot reads as the stored list node', () => {
		const ps = interfaceBlock(rustTypes(), 'Parameters').replace(/\s+/g, ' ');
		expect(ps).toContain('readonly elements: () => ParametersElements | ParametersElementsReceiver | undefined;');
	});
	it('a hoisted list slot stamps the build arguments of the list its setter builds, beside the wrapper its slot holds', () => {
		const fn = interfaceBlock(rustTypes(), 'FunctionItem').replace(/\s+/g, ' ');
		expect(fn).toContain("readonly parameters: SlotHint<NonNullable<T.FunctionItem.Config>['parameters']>;");
		expect(fn).toContain('readonly parameters: ListSlotHint<T.ParametersElements.BuildArgs | [] | [readonly []]>;');
		expect(fn).toContain('readonly whereClause: ListSlotHint<T.WhereClause.BuildArgs, true>;');
	});
	it('a slot holding two kinds that each build from items stamps no list slot, as neither is the one its items build', () => {
		for (const [grammar, kind, slot] of [
			['typescript', 'ForDeclarationFunctionScoped', 'declarators'],
			['regex', 'NonCapturingGroup', 'pattern']
		] as const) {
			const block = interfaceBlock(typesOf(grammar), kind).replace(/\s+/g, ' ');
			expect(block).toContain(`readonly ${slot}: () =>`);
			expect(block).not.toContain(`readonly ${slot}: ListSlotHint<`);
		}
	});
	it('a kind that is not a list stamps no $listView', () => {
		expect(interfaceBlock(rustTypes(), 'FunctionItem')).not.toContain('$listView');
	});
});
