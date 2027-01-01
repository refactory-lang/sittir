import { describe, expect, it } from 'vitest';
import { callValue, dottedValue, memberValue, stringValue } from '@semmetree/codegen/value-expression';
import {
	Printed,
	printingFactoryMap,
	printingIrSurface,
	rebuildOf,
	engineBinding,
	type PrintContext
} from '../../src/emit/factory-source.ts';
import { printedAs, printedText, rebuiltText } from './expect-printed.ts';

const ctx: PrintContext = {
	grammar: 'test',
	engine: 'rs',
	surface: 'strict',
	slotNameOf: (_kind, slot) => slot,
	facts: {
		modelTypes: {},
		subtypes: {},
		slotRequired: {},
		slotMultiple: {},
		slotDefaults: {},
		slotsRefusingBare: {},
		bareAccepts: {},
		textLeavesThrough: {},
		forwardsTo: {},
		forwardsArguments: new Set<string>(),
		listDefaults: {},
		listElementKinds: {},
		hoistedKinds: new Set(),
		unitKinds: new Set<string>(),
		kindIdOfName: (kind) => ({ source_file: 1, function_item: 2, identifier: 3, comma: 4, arguments: 5 })[kind]
	},
	kindNameFromId: (id) =>
		({ 1: 'source_file', 2: 'function_item', 3: 'identifier', 4: 'comma', 5: 'arguments' })[id],
	memberNameOfId: (id) => ({ 1: 'SourceFile', 2: 'FunctionItem', 3: 'Identifier', 4: 'Comma', 5: 'Arguments' })[id],
	builderPathOf: (kind) => [{ source_file: 'sourceFile', function_item: 'functionItem' }[kind] ?? kind],
	delimiterArmOfId: (id) => ({ 8: 'Delimiter.Trailing' })[id]
};

describe('rebuildValue', () => {
	it('prints a catalog kind id as a member of the engine kinds', () => {
		expect(rebuiltText(4, ctx)).toBe('rs.kinds.Comma');
	});
	it('prints strings, booleans and arrays', () => {
		expect(rebuiltText('a"b', ctx)).toBe(`'a"b'`);
		expect(rebuiltText(true, ctx)).toBe('true');
		expect(rebuiltText([4, 'x'], ctx)).toBe("[rs.kinds.Comma, 'x']");
	});
	it('refuses to print a kind with no parser id, naming the kind', () => {
		expect(() => printingFactoryMap({ function_item: 'config' }, () => undefined, ctx)).toThrow(
			'emit-factory-source: function_item has no parser id'
		);
	});
	it('prints a printed marker as its source', () => {
		expect(rebuiltText(printedAs(3, "rs.build.identifier('f')"), ctx)).toBe("rs.build.identifier('f')");
	});
	it('prints a config as a strict call and omits undefined slots', () => {
		const map = printingFactoryMap(
			{ function_item: 'config', identifier: 'text' },
			(k) => ({ function_item: 2, identifier: 3 })[k],
			ctx
		);
		const printed = map.function_item!({ name: map.identifier!('main'), body: undefined });
		expect(printedText(printed)).toBe("rs.build.functionItem({ name: rs.build.identifier('main') })");
	});
	it('prints an alias envelope over a kind id as that kind id, not as text', () => {
		const aliasCtx: PrintContext = { ...ctx, aliasKinds: new Set(['wrapper']) };
		const map = printingFactoryMap({ wrapper: 'direct', bag: 'spread' }, (k) => ({ wrapper: 9, bag: 10 })[k], aliasCtx);
		const content = map.wrapper!(4);
		expect(printedText(content)).toBe('rs.kinds.Comma');
		expect(printedText(map.bag!(content))).toBe('rs.build.bag(rs.kinds.Comma)');
	});
	it('prints direct, spread and elements shapes', () => {
		const map = printingFactoryMap(
			{ wrapper: 'direct', bag: 'spread', arguments: 'elements', identifier: 'text' },
			(k) => ({ wrapper: 9, bag: 10, arguments: 5, identifier: 3 })[k],
			ctx
		);
		expect(printedText(map.wrapper!(map.identifier!('x')))).toBe("rs.build.wrapper(rs.build.identifier('x'))");
		expect(printedText(map.bag!(map.identifier!('x'), map.identifier!('y')))).toBe(
			"rs.build.bag(rs.build.identifier('x'), rs.build.identifier('y'))"
		);
		expect(printedText(map.arguments!({ delimiter: 8 }, map.identifier!('x')))).toBe(
			"rs.build.arguments({ delimiter: Delimiter.Trailing }, rs.build.identifier('x'))"
		);
		expect(printedText(map.arguments!(map.identifier!('x')))).toBe("rs.build.arguments(rs.build.identifier('x'))");
	});
	it('prints a keyword kind as its kind id, and a text kind with its text', () => {
		const map = printingFactoryMap(
			{ pass_statement: 'text', identifier: 'text' },
			(k) => ({ pass_statement: 11, identifier: 3 })[k],
			{
				...ctx,
				memberNameOfId: (id) => (id === 11 ? 'PassStatement' : ctx.memberNameOfId(id)),
				facts: { ...ctx.facts, unitKinds: new Set(['pass_statement']) }
			}
		);
		expect(printedText(map.pass_statement!('pass'))).toBe('rs.kinds.PassStatement');
		expect(printedText(map.identifier!('x'))).toBe("rs.build.identifier('x')");
	});
	it('prints a constant-shaped kind as its build entry, with no call', () => {
		const map = printingFactoryMap({ pass_statement: 'constant' }, (k) => ({ pass_statement: 11 })[k], ctx);
		expect(printedText(map.pass_statement!())).toBe('rs.build.pass_statement');
	});
	it('prints a mounted form with its given arguments and no trailing undefined', () => {
		const map = printingFactoryMap(
			{ visibility_modifier: 'config', visibility_modifier_public: 'direct', identifier: 'text' },
			(k) => ({ visibility_modifier: 6, visibility_modifier_public: 7, identifier: 3 })[k],
			ctx
		);
		const surface = printingIrSurface(
			map,
			{
				...ctx,
				builderPathOf: (kind) => (kind === 'visibility_modifier' ? ['visibilityModifier'] : ctx.builderPathOf(kind)),
				seats: {
					visibility_modifier: {
						modifier: { visibility_modifier_public: { kind: 'visibility_modifier_public', shape: 'arm', mount: 'public' } }
					}
				}
			}
		);
		const pub = (surface.entries.visibility_modifier as unknown as Record<string, (...a: unknown[]) => Printed>).public!;
		expect(printedText(pub(undefined))).toBe('rs.build.visibilityModifier.public()');
		expect(printedText(pub())).toBe('rs.build.visibilityModifier.public()');
		expect(printedText(pub(map.identifier!('x')))).toBe("rs.build.visibilityModifier.public(rs.build.identifier('x'))");
	});
	it('appends a node trivia call from the trivia the value carries', () => {
		const printed = printedAs(2, 'rs.build.functionItem({  })', 'function_item');
		printed.$_layout = { trivia: { leading: [printedAs(3, "rs.build.lineComment(' a')", 'line_comment')] } } as never;
		expect(rebuiltText(printed, ctx)).toBe("rs.build.functionItem({  }).$trivia.with({ leading: [rs.build.lineComment(' a')] })");
	});
});

describe('rebuildOf', () => {
	it('prints a leaf root through the validator dispatcher', () => {
		const artifacts = {
			factoryMap: printingFactoryMap({ identifier: 'text' }, (k) => ({ identifier: 3 })[k], ctx),
			factoryShapes: { identifier: 'text' as const },
			fieldAliasMap: {},
			factoryFields: {},
			factorySlots: {},
			polymorphVariants: {}
		};
		const value = rebuildOf(
			{ $type: 3, $text: 'main' },
			'identifier',
			artifacts,
			{ kindNameFromId: ctx.kindNameFromId, accessorOf: (typeId) => ({ kind: String(typeId), slots: [], accessors: {}, separator: false, nullary: false }) },
			ctx
		);
		expect(value).toEqual(callValue(memberValue(dottedValue('rs', 'build'), 'identifier'), stringValue('main')));
	});
});

describe('engineBinding', () => {
	it("names the engine after the grammar's first file type and keeps the grammar name for the descriptor", () => {
		expect(engineBinding('rust', ['rs'])).toEqual({ engine: 'rs', descriptor: 'rust' });
		expect(engineBinding('typescript', ['ts', 'tsx'])).toEqual({ engine: 'ts', descriptor: 'typescript' });
	});
	it('names the engine after the grammar when it declares no file type, and moves the descriptor aside', () => {
		expect(engineBinding('regex', [])).toEqual({ engine: 'regex', descriptor: 'regexLanguage' });
	});
	it('moves the descriptor aside when the file type is the grammar name', () => {
		expect(engineBinding('scm', ['scm'])).toEqual({ engine: 'scm', descriptor: 'scmLanguage' });
	});
});
