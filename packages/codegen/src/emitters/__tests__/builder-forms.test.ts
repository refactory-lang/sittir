import { describe, expect, it, vi } from 'vitest';
import { assemblePredicted } from '../../__tests__/helpers/linked.ts';
import { emitBuilderNamespace } from '../../__tests__/helpers/emit-tables.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';

const TWO = "seq(field('operator', choice('+', '-')), field('left', $.word), field('right', $.word))";
const ONE = "seq(field('operator', choice('+', '-')), field('operand', $.word))";
const TOKENS = "seq(choice('+', '-'), field('left', $.word), field('right', $.word))";
const PLUS = "plus_form: { 'operator:': '+' }";

const emit = (owner: string, forms: string, options = '', rules = '') =>
	emitWith(owner, forms === '' ? '' : `edits: { owner: { '.': refine({ ${forms} }${options === '' ? '' : `, ${options}`}) } }`, rules);

async function emitWith(owner: string, config: string, rules = '') {
	const raw = await evaluateTempGrammar({ extras: '/\\s/', rules: `source: ($) => repeat($.owner), owner: ($) => ${owner}, ${rules}` }, config);
	const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
	const { wiring, combinators, entries } = emitBuilderNamespace(assemblePredicted(raw).nodeMap);
	const warnings = warn.mock.calls.map((call) => String(call[0]));
	warn.mockRestore();
	return {
		wiring,
		combinators,
		entries,
		warnings,
		typeOf: (name: string): string | undefined => new RegExp(`readonly owner\\$${name}: (.*);`).exec(wiring)?.[1]
	};
}

describe("a form is the kind's builder with some slots set", () => {
	it('presets the pinned slots on the builder the engine passes in', async () => {
		const { wiring, combinators, warnings } = await emit(TWO, PLUS);
		expect(wiring).toContain("= K.owner$plusForm($at('buildOwner'), TSKindId.Owner, { operator: TSKindId.Plus });");
		expect(combinators).toContain('_s<R>(parent)({ ...formConfig(config, kind, pins), operator: pins.operator }, options), "owner.plusForm", 1);');
		expect(warnings).toEqual([]);
	});

	it('takes the value of the one slot it leaves, and the config beside it', async () => {
		const { combinators, typeOf } = await emit(ONE, PLUS);
		expect(typeOf('plusForm')).toContain(`FormValue<OmitEach<ArgsOf<Builders["buildOwner"]>[0], "operator">, "operand">`);
		expect(typeOf('plusForm')).toContain('(value: V & ');
		expect(combinators).toContain(
			'loose && isFormConfig(value, "operand", kind, pins) ? { ...formConfig(value, kind, pins), operator: pins.operator } : { operand: value, operator: pins.operator }'
		);
	});

	it('learns from the engine whether its builders take a config there', async () => {
		const { wiring, entries } = await emit(ONE, PLUS);
		expect(wiring).toContain("= K.owner$plusForm($at('buildOwner'), TSKindId.Owner, { operator: TSKindId.Plus }, $loose);");
		expect(wiring).toContain('($builders: Builders, $loose: boolean): Ir<Builders> {');
		expect(entries.loose).toContain('builderNamespace(builders, true);');
		expect(entries.strict).toContain('builderNamespace(builders, false);');
	});

	it('asks nothing of the engine where every form takes a config', async () => {
		const { wiring, entries } = await emit(TWO, PLUS);
		expect(wiring).not.toContain('$loose');
		for (const entry of Object.values(entries)) expect(entry).toContain('builderNamespace(builders);');
	});

	it('leaves out an optional slot', async () => {
		const { typeOf } = await emit("seq(field('operator', choice('+', '-')), optional(field('operand', $.word)))", PLUS);
		expect(typeOf('plusForm')).toContain('[value?: V, options?: ');
	});

	it('takes the items of a list slot', async () => {
		const { combinators, typeOf } = await emit("seq(field('operator', choice('+', '-')), repeat(field('operands', $.word)))", PLUS);
		expect(typeOf('plusForm')).toContain(`FormItems<OmitEach<ArgsOf<Builders["buildOwner"]>[0], "operator">, "operands">`);
		expect(combinators).toContain(
			'loose && isFormConfig(args[0], "operands", kind, pins) ? { ...formConfig(args[0], kind, pins), operator: pins.operator } : { operands: restItems(args), operator: pins.operator }'
		);
	});

	it('sets the slot an unfielded choice became, by text and by index', async () => {
		const { wiring } = await emit("seq(choice('+', '-'), field('operand', $.word))", "plus_form: { 0: '+' }, dash_form: { 0: 1 }");
		expect(wiring).toMatch(/K\.owner\$plusForm\(\$at\('buildOwner'\), TSKindId\.Owner, \{ \w+: TSKindId\.Plus \}, \$loose\);/);
		expect(wiring).toMatch(/K\.owner\$dashForm\(\$at\('buildOwner'\), TSKindId\.Owner, \{ \w+: TSKindId\.Dash \}, \$loose\);/);
	});
});

describe('a selection that reaches its choice through a hidden rule', () => {
	it('sets the slot of the place that names the rule', async () => {
		const { wiring } = await emit("seq($._operator, field('operand', $.word), $._operator)", "plus_form: { 0: '+' }", '', "_operator: ($) => choice('+', '-')");
		expect(wiring).toMatch(/K\.owner\$plusForm\(\$at\('buildOwner'\), TSKindId\.Owner, \{ \w+: TSKindId\.Plus \}, \$loose\);/);
	});
});

describe('what a form holds is told from what its slot holds', () => {
	const held = "held: ($) => seq(field('operand', $.word), field('name', $.word))";
	const other = "held: ($) => seq(field('left', $.word), field('name', $.word))";
	const owner = "seq(field('operator', choice('+', '-')), field('operand', $.held))";

	it('takes the arguments of the kind it holds', async () => {
		const { combinators } = await emit(owner, PLUS, '', other);
		expect(combinators).toContain(
			'loose && isFormConfig(args[0], "operand", kind, pins) ? { ...formConfig(args[0], kind, pins), operator: pins.operator } : { operand: formArgument(args, held, _c(child)), operator: pins.operator }'
		);
	});

	it('takes only the node when that kind has a key of the same name', async () => {
		const { combinators, typeOf } = await emit(owner, PLUS, '', held);
		expect(combinators).not.toContain('formArgument(');
		expect(typeOf('plusForm')).not.toContain('FormArgs<');
	});
});

describe('one name per form', () => {
	it('a token a form sets has no second form of its own, and the others keep theirs', async () => {
		const plain = await emit(TOKENS, '');
		expect(plain.typeOf('plus')).toBeDefined();
		const formed = await emit(TOKENS, "plus_form: { 0: '+' }");
		expect(formed.typeOf('plus')).toBeUndefined();
		expect(formed.typeOf('plusForm')).toBeDefined();
		expect(formed.typeOf('dash')).toBe(plain.typeOf('dash'));
	});

	it('a form named like the token it sets keeps the name', async () => {
		const { wiring } = await emit(TOKENS, "plus: { 0: '+' }");
		expect(wiring).toMatch(/= K\.owner\$plus\(\$at\('buildOwner'\), TSKindId\.Owner, \{ \w+: TSKindId\.Plus \}\);/);
	});

	it("a form named like another token's form is refused, naming both", async () => {
		await expect(emit(TOKENS, "dash: { 0: '+' }")).rejects.toThrow("refine(owner): the form 'dash' and the route to '-' take the same name");
	});

	it('a form named like a route to a kind is refused, naming both', async () => {
		const owner = "seq(field('operator', choice('+', '-')), field('body', choice(seq('(', $.word, ')'), seq('[', $.word, ']'))))";
		const config = (form: string) => `edits: { owner: [{ '1/0': variant('a'), '1/1': variant('b') }, { '.': refine({ ${form}: { 'operator:': '+' } }) }] }`;
		expect((await emitWith(owner, config('c'))).typeOf('a')).toBeDefined();
		await expect(emitWith(owner, config('a'))).rejects.toThrow(/refine\(owner\): the form 'a' and the route to \w+ take the same name/);
	});
});

describe('a bare builder whose default leaves one slot', () => {
	it("is a seat that takes the slot's value or the config", async () => {
		const { wiring } = await emit(ONE, PLUS, "{ default: 'plus_form' }");
		expect(wiring).toContain('owner$seated');
	});

	it('is told from a form that is named default', async () => {
		const { combinators } = await emit(ONE, "default: { 'operator:': '+' }", "{ default: 'default' }");
		const names = [...combinators.matchAll(/^export const ([\w$]+) =/gm)].map((match) => match[1]);
		expect(names.length).toBeGreaterThan(1);
		expect(new Set(names).size).toBe(names.length);
	});

	it('stays the config builder when the default leaves more', async () => {
		const { wiring } = await emit(TWO, PLUS, "{ default: 'plus_form' }");
		expect(wiring).not.toContain('owner$seated');
	});
});
