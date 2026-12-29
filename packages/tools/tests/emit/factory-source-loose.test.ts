import { describe, expect, it } from 'vitest';
import {
	Printed,
	printingFactoryMap,
	type ModelFacts,
	type PrintContext
} from '../../src/emit/factory-source.ts';
import { withSeatKind } from '../../src/validate/common.ts';
import { expectPrinted, printedAs, printedText, rebuiltText } from './expect-printed.ts';

const attributed = <C extends Record<string, unknown>>(config: C): C => withSeatKind(config, 'attributed');
const holder = <C extends Record<string, unknown>>(config: C): C => withSeatKind(config, 'holder');

const ids: Record<string, number> = {
	function_item: 2,
	identifier: 3,
	comma: 4,
	arguments: 5,
	wrapper: 9,
	other: 10,
	block: 11,
	call_expression: 12,
	elements: 13,
	holder: 14,
	choice: 15,
	pair: 16,
	args: 17,
	attributed: 18,
	field_identifier: 19,
	holder2: 20,
	sized: 21,
	size: 22
};
const names = Object.fromEntries(Object.entries(ids).map(([k, v]) => [v, k]));
const camel = (kind: string): string => kind.replace(/_([a-z])/g, (_m, c: string) => c.toUpperCase());
const pascal = (kind: string): string => camel(kind).replace(/^[a-z]/, (c) => c.toUpperCase());

const shapes = {
	function_item: 'config',
	identifier: 'text',
	arguments: 'elements',
	elements: 'elements',
	wrapper: 'forwarded',
	other: 'forwarded',
	block: 'config',
	call_expression: 'config',
	holder: 'config',
	choice: 'config',
	pair: 'config',
	args: 'elements',
	attributed: 'config',
	field_identifier: 'text',
	holder2: 'config',
	sized: 'config'
} as const;

const facts: ModelFacts = {
	modelTypes: {
		identifier: 'pattern',
		comma: 'punctuation',
		function_item: 'branch',
		block: 'branch',
		call_expression: 'branch',
		wrapper: 'envelope',
		other: 'envelope',
		arguments: 'list',
		elements: 'list',
		holder: 'branch',
		choice: 'branch',
		pair: 'branch',
		args: 'list',
		attributed: 'branch',
		field_identifier: 'pattern',
		holder2: 'branch',
		sized: 'branch',
		size: 'enum'
	},
	subtypes: {},
	slotRequired: { attributed: { attrs: false, expression: true } },
	slotMultiple: { block: { statements: true } },
	slotsRefusingBare: {},
	slotDefaults: { choice: { value: 'arguments' } },
	bareAccepts: {
		wrapper: ['identifier', 'comma'],
		other: ['identifier'],
		arguments: ['identifier'],
		args: ['attributed', 'identifier', 'field_identifier'],
		attributed: ['identifier', 'field_identifier']
	},
	textLeavesThrough: {},
	forwardsTo: { wrapper: 'identifier', other: 'identifier' },
	forwardsArguments: new Set(['wrapper', 'other']),
	listDefaults: { arguments: 'Delimiter.None', elements: 'Delimiter.None', args: 'Delimiter.None' },
	listElementKinds: { arguments: ['identifier'], elements: ['identifier'], args: ['attributed'] },
	hoistedKinds: new Set(),
	unitKinds: new Set(['comma']),
	kindIdOfName: (kind) => ids[kind]
};

const ctx: PrintContext = {
	grammar: 'test',
	engine: 'rs',
	surface: 'loose',
	nested: 'calls',
	slotNameOf: (_kind, slot) => slot,
	kindNameFromId: (id) => names[id],
	memberNameOfId: (id) => (names[id] === undefined ? undefined : pascal(names[id]!)),
	builderPathOf: (kind) => [camel(kind)],
	delimiterArmOfId: (id) => ({ 7: 'Delimiter.None', 8: 'Delimiter.Trailing' })[id],
	slotKinds: {
		function_item: { name: ['identifier'], body: ['block'], params: ['arguments'] },
		call_expression: { function: ['identifier', 'call_expression'], arguments: ['arguments'] },
		block: { statements: ['call_expression', 'wrapper'] },
		wrapper: { inner: ['identifier'] },
		other: { inner: ['identifier'] },
		holder: { item: ['wrapper'] },
		choice: { value: ['arguments', 'elements'] },
		pair: { item: ['wrapper', 'other'] },
		attributed: { attrs: ['identifier'], expression: ['identifier'] },
		holder2: { args: ['args'] },
		sized: { item: ['wrapper', 'size'] }
	},
	textLeafKinds: new Set(['identifier', 'field_identifier']),
	leafPatterns: { identifier: /^[a-z]+$/, field_identifier: /^[a-z]+$/ },
	enumKinds: new Set(['size']),
	seats: { args: { '*': { attributed: { kind: 'attributed', shape: 'elements' } } } },
	facts
};

const mapFor = (context: PrintContext) => printingFactoryMap(shapes, (k) => ids[k], context);

describe('loose surface printing', () => {
	const map = mapFor(ctx);
	it('spells the bundle call, a text leaf bare at a one-pattern slot, and an empty config as a bare call', () => {
		expect(printedText(map.function_item!({ name: map.identifier!('main') }))).toBe("rs.build.functionItem({ name: 'main' })");
		expect(printedText(map.call_expression!({ function: map.identifier!('foo') }))).toBe(
			"rs.build.callExpression({ function: 'foo' })"
		);
		expect(printedText(map.block!({}))).toBe('rs.build.block()');
	});
	it('spells a list envelope as its bare element or array when its options are the declared default, each element loosened at the element slot', () => {
		expect(printedText(map.function_item!({ params: map.arguments!(map.identifier!('x')) }))).toBe(
			"rs.build.functionItem({ params: 'x' })"
		);
		expect(printedText(map.function_item!({ params: map.arguments!({ delimiter: 7 }, map.identifier!('x')) }))).toBe(
			"rs.build.functionItem({ params: 'x' })"
		);
		expect(printedText(map.function_item!({ params: map.arguments!(map.identifier!('x'), map.identifier!('y')) }))).toBe(
			"rs.build.functionItem({ params: ['x', 'y'] })"
		);
		expect(printedText(map.function_item!({ params: map.arguments!({ delimiter: 8 }, map.identifier!('x')) }))).toBe(
			"rs.build.functionItem({ params: rs.build.arguments({ delimiter: Delimiter.Trailing }, 'x') })"
		);
	});
	it('spells the declared default list bare at a two-list slot and names the other', () => {
		expect(printedText(map.choice!({ value: map.arguments!(map.identifier!('x')) }))).toBe("rs.build.choice({ value: 'x' })");
		expect(printedText(map.choice!({ value: map.elements!(map.identifier!('x')) }))).toBe(
			"rs.build.choice({ value: rs.build.elements('x') })"
		);
	});
	it('drops a single-slot wrapper the slot alone admits, down to the bare text it holds', () => {
		expect(printedText(map.holder!({ item: map.wrapper!(map.identifier!('x')) }))).toBe("rs.build.holder({ item: 'x' })");
		expect(printedText(map.block!({ statements: [map.wrapper!(map.identifier!('x'))] }))).toBe(
			"rs.build.block({ statements: [rs.build.identifier('x')] })"
		);
	});
	it('keeps a wrapper two arms would claim, loosening only its interior', () => {
		expect(printedText(map.pair!({ item: map.wrapper!(map.identifier!('x')) }))).toBe(
			"rs.build.pair({ item: rs.build.wrapper('x') })"
		);
	});
	it('writes the trivia of a leaf it holds through a draft of the holder', () => {
		const leaf = map.identifier!('main') as Printed;
		leaf.$_layout = { trivia: { leading: [printedAs(3, "rs.build.lineComment(' a')", 'line_comment')] } } as never;
		expect(printedText(map.function_item!({ name: leaf }))).toBe(
			"rs.build.functionItem({ name: rs.build.identifier('main') }).$withEdits((draft) => draft.name.$trivia.with({ leading: [rs.build.lineComment(' a')] }))"
		);
	});
	it('keeps a wrapper whose inner kind an alias of the slot already admits by id', () => {
		const aliased = mapFor({
			...ctx,
			slotKinds: { ...ctx.slotKinds, holder: { item: ['wrapper', 'alias'] } },
			facts: {
				...facts,
				modelTypes: { ...facts.modelTypes, alias: 'pattern' },
				kindIdOfName: (k) => (k === 'alias' ? 3 : ids[k])
			}
		});
		expect(printedText(aliased.holder!({ item: map.wrapper!(map.identifier!('x')) }))).toBe(
			"rs.build.holder({ item: rs.build.wrapper('x') })"
		);
	});
	it('drops a wrapper around a kind-id leaf when the wrapper alone takes it, and keeps it beside an enum the slot admits', () => {
		expect(printedText(map.holder!({ item: map.wrapper!(4) }))).toBe('rs.build.holder({ item: rs.kinds.Comma })');
		expect(printedText(map.sized!({ item: map.wrapper!(4) }))).toBe('rs.build.sized({ item: rs.build.wrapper(rs.kinds.Comma) })');
	});
	it("loosens the elements of a bare array against the list's element slot", () => {
		expect(printedText(map.holder2!({ args: map.args!(attributed({ expression: map.identifier!('x') })) }))).toBe(
			"rs.build.holder2({ args: 'x' })"
		);
		expect(
			printedText(
				map.holder2!({
					args: map.args!(attributed({ expression: map.identifier!('x') }), attributed({ expression: map.identifier!('y') }))
				})
			)
		).toBe("rs.build.holder2({ args: ['x', 'y'] })");
	});
	it("loosens the slots of a seat config that sets more than its required slot, and names its kind where the element slot also takes the hoisted value bare", () => {
		expect(
			printedText(map.holder2!({ args: map.args!(attributed({ attrs: map.identifier!('a'), expression: map.identifier!('x') })) }))
		).toBe("rs.build.holder2({ args: [{ $type: rs.kinds.Attributed, attrs: 'a', expression: 'x' }] })");
	});
	it("names the seat's kind on a config that sits beside a hoisted bare element", () => {
		expect(
			printedText(
				map.holder2!({
					args: map.args!(attributed({ attrs: map.identifier!('a'), expression: map.identifier!('x') }), attributed({ expression: map.identifier!('y') }))
				})
			)
		).toBe("rs.build.holder2({ args: [{ $type: rs.kinds.Attributed, attrs: 'a', expression: 'x' }, 'y'] })");
	});
	it("leaves a seat config untagged where its seat has no required slot to hoist", () => {
		const unhoisted = mapFor({ ...ctx, facts: { ...facts, slotRequired: { attributed: { attrs: false, expression: false } } } });
		expect(
			printedText(unhoisted.holder2!({ args: unhoisted.args!(attributed({ attrs: unhoisted.identifier!('a'), expression: unhoisted.identifier!('x') })) }))
		).toBe("rs.build.holder2({ args: [{ attrs: 'a', expression: 'x' }] })");
	});
	it("tests a text under a transparent wrapper against the wrapper's content slot before the transitive set", () => {
		// `field_identifier` collides with `identifier` transitively, but the
		// content slot admits `identifier` alone, which is where the runtime resolves.
		expect(printedText(map.holder2!({ args: map.args!({ delimiter: 8 }, attributed({ expression: map.identifier!('x') })) }))).toBe(
			"rs.build.holder2({ args: rs.build.args({ delimiter: Delimiter.Trailing }, 'x') })"
		);
	});
	it("drops a tuple seat's options bag when it restates the list default", () => {
		const seated = mapFor({
			...ctx,
			seats: { function_item: { params: { arguments: { kind: 'arguments', shape: 'tuple' } } } }
		});
		expect(printedText(seated.function_item!({ params: [{ delimiter: 7 }, map.identifier!('x')] }))).toBe(
			"rs.build.functionItem({ params: [rs.build.identifier('x')] })"
		);
		expect(printedText(seated.function_item!({ params: [{ delimiter: 8 }, map.identifier!('x')] }))).toBe(
			"rs.build.functionItem({ params: [{ delimiter: Delimiter.Trailing }, rs.build.identifier('x')] })"
		);
	});
	it("hoists a seated element that sets only the seat's required slot", () => {
		const seated = mapFor({
			...ctx,
			seats: { arguments: { '*': { holder: { kind: 'holder', shape: 'elements' } } } },
			facts: { ...facts, slotRequired: { holder: { item: true } } }
		});
		expect(printedText(seated.arguments!(holder({ item: map.identifier!('x') })))).toBe("rs.build.arguments(rs.build.identifier('x'))");
		expect(printedText(seated.arguments!(holder({ item: map.identifier!('x'), other: true })))).toBe(
			"rs.build.arguments({ $type: rs.kinds.Holder, item: 'x', other: true })"
		);
	});
	it('spreads a child list only when the canonical forwarding fact names it', () => {
		const absorbing = mapFor({ ...ctx, facts: { ...facts, forwardsTo: { wrapper: 'elements' } } });
		expect(printedText(absorbing.wrapper!(absorbing.elements!(map.identifier!('x'), map.identifier!('y'))))).toBe(
			"rs.build.wrapper('x', 'y')"
		);
	});
	it('keeps a seated list node when a direct choice owner does not forward to it', () => {
		const choice = printingFactoryMap({ ...shapes, wrapper: 'direct' }, (kind) => ids[kind], {
			...ctx,
			facts: { ...facts, forwardsTo: {} }
		});
		expect(printedText(choice.wrapper!(choice.elements!(map.identifier!('x'))))).toBe("rs.build.wrapper(rs.build.elements('x'))");
	});
	it('prints a read leaf bare where the slot admits one pattern kind', () => {
		expect(rebuiltText(map.function_item!({ name: { $type: 3, $text: 'main' } }), ctx)).toBe(
			"rs.build.functionItem({ name: 'main' })"
		);
	});
});

describe('loose surface printing with nested configs', () => {
	const map = mapFor({ ...ctx, nested: 'configs' });
	it('prints a nested compound as a keyless config at a one-kind slot and a keyed one elsewhere', () => {
		expect(printedText(map.function_item!({ body: map.block!({ statements: [map.identifier!('x')] }) }))).toBe(
			"rs.build.functionItem({ body: { statements: [rs.build.identifier('x')] } })"
		);
		// One branch kind beside a leaf kind still names the config's kind on its own.
		expect(printedText(map.call_expression!({ function: map.call_expression!({ function: map.identifier!('f') }) }))).toBe(
			"rs.build.callExpression({ function: { function: 'f' } })"
		);
		expect(printedText(map.block!({ statements: [map.call_expression!({ function: map.identifier!('f') })] }))).toBe(
			"rs.build.block({ statements: [{ $type: rs.kinds.CallExpression, function: 'f' }] })"
		);
		expect(printedText(map.function_item!({ body: map.block!({}) }))).toBe('rs.build.functionItem({ body: {  } })');
	});
});

describe('hoisted routes, on both surfaces', () => {
	const owning = { ...facts, forwardsTo: { ...facts.forwardsTo, wrapper: 'elements' } };
	const strict = mapFor({ ...ctx, surface: 'strict', facts: owning });
	const loose = mapFor({ ...ctx, facts: owning });

	it('an owner takes the arguments of the list it forwards to', () => {
		expect(printedText(strict.wrapper!(strict.elements!(strict.identifier!('x'), strict.identifier!('y'))))).toBe(
			"rs.build.wrapper(rs.build.identifier('x'), rs.build.identifier('y'))"
		);
		expect(printedText(loose.wrapper!(loose.elements!(loose.identifier!('x'), loose.identifier!('y'))))).toBe(
			"rs.build.wrapper('x', 'y')"
		);
	});
	it("a list's options bag that restates its default delimiter is dropped", () => {
		expect(printedText(strict.elements!({ delimiter: 7 }, strict.identifier!('x')))).toBe(
			"rs.build.elements(rs.build.identifier('x'))"
		);
		expect(printedText(strict.elements!({ delimiter: 8 }, strict.identifier!('x')))).toBe(
			"rs.build.elements({ delimiter: Delimiter.Trailing }, rs.build.identifier('x'))"
		);
	});
	it("a seated element that sets only the seat's required slot is that slot's value, on the strict surface too", () => {
		const seated = mapFor({
			...ctx,
			surface: 'strict',
			seats: { arguments: { '*': { holder: { kind: 'holder', shape: 'elements' } } } },
			facts: { ...facts, slotRequired: { holder: { item: true } } }
		});
		expect(printedText(seated.arguments!(holder({ item: seated.identifier!('x') })))).toBe(
			"rs.build.arguments(rs.build.identifier('x'))"
		);
	});
	it('an owner keeps its list call when the list carries trivia of its own', () => {
		const list = expectPrinted(strict.elements!(strict.identifier!('x')));
		list.$_layout = { trivia: { leading: [{ $type: 3, $text: 'c' }] } } as never;
		expect(printedText(strict.wrapper!(list))).toMatch(/^rs\.build\.wrapper\(rs\.build\.elements\(/);
	});
	it('an owner takes a seat config element of its list', () => {
		const seated = mapFor({
			...ctx,
			surface: 'strict',
			seats: { elements: { '*': { attributed: { kind: 'attributed', shape: 'elements' } } } },
			facts: owning
		});
		const list = seated.elements!(attributed({ attrs: seated.identifier!('a'), expression: seated.identifier!('x') }));
		expect(printedText(seated.wrapper!(list))).toMatch(/^rs\.build\.wrapper\(\{/);
	});
	it('a loose owner takes the options its list has to pass', () => {
		expect(printedText(loose.wrapper!(loose.elements!({ delimiter: 8 }, loose.identifier!('x'))))).toBe(
			"rs.build.wrapper({ delimiter: Delimiter.Trailing }, 'x')"
		);
	});
	it('an empty list is never spelled as a bare array', () => {
		const built = loose.choice!({ value: loose.arguments!() });
		expect(printedText(built)).toBe('rs.build.choice({ value: rs.build.arguments() })');
	});
});


describe('the trivia of the leaves a list or holder holds', () => {
	const commented = (map: ReturnType<typeof mapFor>, text: string): Printed => {
		const leaf = map.identifier!(text) as Printed;
		leaf.$_layout = { trivia: { leading: [printedAs(3, "rs.build.lineComment(' a')", 'line_comment')] } } as never;
		return leaf;
	};
	const listed = {
		...ctx.slotKinds,
		elements: { items: ['identifier', 'attributed'] },
		arguments: { items: ['identifier'] }
	};

	it("is written at the leaf's own index after a seated config element", () => {
		const seated = mapFor({
			...ctx,
			surface: 'strict',
			slotKinds: listed,
			seats: { elements: { '*': { attributed: { kind: 'attributed', shape: 'elements' } } } }
		});
		const list = seated.elements!(attributed({ attrs: seated.identifier!('a'), expression: seated.identifier!('x') }), commented(seated, 'y'));
		expect(printedText(list)).toContain('.$withEdits((draft) => draft.items[1].$trivia.with({ leading: [');
	});
	it('stays with its list when an owner forwards to that list', () => {
		const owning = mapFor({ ...ctx, surface: 'strict', slotKinds: listed, facts: { ...facts, forwardsTo: { ...facts.forwardsTo, wrapper: 'elements' } } });
		expect(printedText(owning.wrapper!(owning.elements!(commented(owning, 'x'))))).toContain("$trivia.with({ leading: [rs.build.lineComment(' a')] })");
	});
	it('stays with its list where a loose slot would take the list as a bare array', () => {
		const loose = mapFor({ ...ctx, slotKinds: listed });
		expect(printedText(loose.function_item!({ params: loose.arguments!(commented(loose, 'x')) }))).toContain(
			"$trivia.with({ leading: [rs.build.lineComment(' a')] })"
		);
	});
	it('stays with its holder where a nested config would take the holder as its config', () => {
		const configs = mapFor({ ...ctx, nested: 'configs' });
		expect(printedText(configs.function_item!({ body: configs.block!({ statements: [commented(configs, 'x')] }) }))).toContain(
			"$trivia.with({ leading: [rs.build.lineComment(' a')] })"
		);
	});
});
