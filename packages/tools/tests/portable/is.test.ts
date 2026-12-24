import { afterAll, describe, expect, it, vi } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRowHasFacts } from '@sittir/common/engine';
import { classifierOf, portable as shared } from '@sittir/common/portable';
import type { PortableRows } from '@sittir/types';
import python from '../../../python/src/index.ts';
import { rows as pythonRows } from '../../../python/src/portable/index.ts';
import rust from '../../../rust/src/index.ts';
import { rows as rustRows } from '../../../rust/src/portable/index.ts';
import typescript from '../../../typescript/src/index.ts';
import { rows as typescriptRows } from '../../../typescript/src/portable/index.ts';
import { releaseTrackedEngines } from '../helpers/track-engines.ts';

vi.mock('@sittir/common', async (importOriginal) => (await import('../helpers/track-engines.ts')).trackingEngines(await importOriginal<typeof import('@sittir/common')>()));
afterAll(releaseTrackedEngines);

type Node = { readonly $type: number; readonly $text?: () => string; readonly $render?: () => string };
type Item = Node | number;
type Guard = ((node: unknown) => boolean) & Record<string, unknown>;

const kindOf = (item: Item): number => (typeof item === 'number' ? item : item.$type);

const languages = {
	python: [python, pythonRows],
	rust: [rust, rustRows],
	typescript: [typescript, typescriptRows]
} as const satisfies Record<string, readonly [unknown, PortableRows]>;

async function surfaces(name: keyof typeof languages) {
	const [descriptor, rows] = languages[name];
	const language = descriptor as typeof rust;
	const engine = await createEngine(language);
	const portable = (await createEngine(language, { api: 'portable' })) as unknown as { is: Record<string, unknown> };
	const kindName = (item: Item) => engine.trivia.kindName(kindOf(item));
	const located = (source: string): Item[] => {
		const out: Item[] = [];
		const walk = (node: Node): void => {
			out.push(node);
			const facet = (engine.query as unknown as (n: Node) => { readonly $children: Iterable<Item> })(node);
			for (const child of facet.$children) {
				if (typeof child === 'number') out.push(child);
				else walk(child);
			}
		};
		walk(engine.parse(source) as unknown as Node);
		return out;
	};
	const at = (path: string): Guard => path.split('.').reduce<unknown>((g, s) => (g as Record<string, unknown>)[s], portable.is) as Guard;
	const idsAt = (path: string): readonly number[] => rows.table.paths[path]?.ids ?? [];
	const paths = (): string[] => Object.keys(rows.table.paths);
	const find = (source: string, kind: string, text?: string, nth = 0): Item => {
		const hit = located(source).filter((n) => kindName(n) === kind && (text === undefined || (typeof n !== 'number' && (n.$text?.() ?? n.$render?.()) === text)))[nth];
		if (hit === undefined) throw new Error(`no ${kind}${text === undefined ? '' : ` '${text}'`} in ${JSON.stringify(source)}`);
		return hit;
	};
	return { engine, located, at, idsAt, paths, find, kindName, rows };
}

describe('portable is: python', async () => {
	const { at, find } = await surfaces('python');
	const SOURCE = 'class A:\n    @staticmethod\n    def s(): pass\n    @classmethod\n    def c(cls): pass\n    def __init__(self): pass\n    def m(self): pass\n';

	it('reads a method that names its instance as a method, a kind of its own', () => {
		const m = find(SOURCE, 'method_declaration', undefined, 2);
		expect(at('declaration.member.method')(m)).toBe(true);
		expect(at('declaration.function')(m)).toBe(false);
	});

	it('reads __init__ in a class body as the constructor, neither method, special method nor function', () => {
		const init = find(SOURCE, 'constructor_declaration');
		expect(at('declaration.member.constructor')(init)).toBe(true);
		expect(at('declaration.member.method')(init)).toBe(false);
		expect(at('declaration.member.method.special')(init)).toBe(false);
		expect(at('declaration.function')(init)).toBe(false);
	});

	it.skip('reads a method decorated @staticmethod as static, and a @classmethod not (pending: the decorator sits on the method\'s container, which a guard on the method does not read, as for the getter)', () => {
		const s = find(SOURCE, 'method_declaration');
		const c = find(SOURCE, 'method_declaration', undefined, 1);
		expect(at('declaration.member.method.static')(s)).toBe(true);
		expect(at('declaration.member.method.static')(c)).toBe(false);
	});

	it('reads a static or a class method as a function, since the decorator that tells them apart is on the container', () => {
		for (const nth of [0, 1]) {
			const method = find(SOURCE, 'method_declaration', undefined, nth);
			expect(at('declaration.member.method')(method)).toBe(false);
			expect(at('declaration.function')(method)).toBe(true);
		}
	});

	it('reads a dunder outside a class body as a plain function, neither constructor nor special', () => {
		const init = find('def __init__(self): pass\n', 'function_definition');
		expect(at('declaration.function')(init)).toBe(true);
		expect(at('declaration.member.constructor')(init)).toBe(false);
		expect(at('declaration.member.method.special')(init)).toBe(false);
	});

	it('tests a string prefix through the hidden string_start capture', () => {
		const f = find('f"x"\n', 'string');
		const b = find('b"x"\n', 'string');
		expect(at('literal.string.interpolated')(f)).toBe(true);
		expect(at('literal.string.bytes')(f)).toBe(false);
		expect(at('literal.string.bytes')(b)).toBe(true);
	});

	it('reads a mapping pattern as pattern.expression.collection.map and a `**` rest as the map rest, never as a mapping pattern', () => {
		const SOURCE = 'match v:\n    case {"k": v, **rest}:\n        pass\n    case [*xs, *_]:\n        pass\n';
		const mapping = find(SOURCE, 'dict_pattern');
		const mapRest = find(SOURCE, 'map_spread_pattern');
		const rest = find(SOURCE, 'spread_pattern');
		expect(at('pattern.expression.collection.map')(mapping)).toBe(true);
		expect(at('pattern.expression.collection.map')(mapRest)).toBe(false);
		expect(at('pattern.element.spread.map')(mapRest)).toBe(true);
		expect(at('pattern.element.spread')(mapRest)).toBe(true);
		expect(at('pattern.element.spread')(rest)).toBe(true);
		expect(at('pattern.element.spread.map')(rest)).toBe(false);
	});

	it('reads an except clause as the one catch kind, and its finally as no catch', () => {
		const SOURCE = 'try:\n    pass\nexcept E as e:\n    pass\nfinally:\n    pass\n';
		const handler = find(SOURCE, 'except_clause');
		const finalizer = find(SOURCE, 'finally_clause');
		expect(at('clause.catch')(handler)).toBe(true);
		expect(at('clause.catch')(finalizer)).toBe(false);
	});

	it('reads each text piece of a string as its text, an f-string\'s included', () => {
		const SOURCE = 'x = "a\\nb"\ny = f"c{x}"\n';
		for (const text of ['a', 'b', 'c']) {
			const fragment = find(SOURCE, 'string_fragment', text);
			expect(at('literal.string.text')(fragment), text).toBe(true);
		}
		const escape = find(SOURCE, 'escape_sequence_simple');
		expect(at('literal.string.text')(escape)).toBe(false);
	});

	it('keeps the constructor and call paths though a function owns those names', () => {
		const init = find(SOURCE, 'constructor_declaration');
		expect(at('declaration.member.constructor')).not.toBe(Function.prototype.constructor);
		expect(at('declaration.member.constructor')(init)).toBe(true);
		expect(at('expression.call')).not.toBe(Function.prototype.call);
	});

	it('reads a prefix letter wherever it stands, and a template string as interpolated', () => {
		const STRINGS = 'a = rf"{x}"\nb = Fr"{x}"\nc = t"{x}"\nd = Rb"x"\ne = R"x"\n';
		const strings = [0, 1, 2, 3, 4].map((nth) => find(STRINGS, 'string', undefined, nth));
		expect(strings.map((node) => at('literal.string.interpolated')(node))).toEqual([true, true, true, false, false]);
		const rb = find(STRINGS, 'string', undefined, 3);
		const r = find(STRINGS, 'string', undefined, 4);
		expect(at('literal.string.bytes')(rb)).toBe(true);
		expect(at('literal.string.raw')(r)).toBe(true);
	});

	it('reads a string whose prefix and quotes state several facts by their crossing', () => {
		const STRINGS = 'a = rf"{x}"\nb = Rb"x"\nc = f"""x"""\nd = br"""x"""\ne = r"""x"""\nf = tR"""{x}"""\ng = b"""x"""\n';
		const crossings = [
			'literal.string.interpolated.raw',
			'literal.string.bytes.raw',
			'literal.string.interpolated.multiline',
			'literal.string.bytes.raw.multiline',
			'literal.string.raw.multiline',
			'literal.string.interpolated.raw.multiline',
			'literal.string.bytes.multiline'
		];
		crossings.forEach((path, nth) => {
			const node = find(STRINGS, 'string', undefined, nth);
			expect(at(path)(node), path).toBe(true);
		});
		const rf = find(STRINGS, 'string');
		expect(at('literal.string.interpolated')(rf)).toBe(true);
	});

	it('reads each fact of a crossing by its own guard', () => {
		const cases: readonly (readonly [string, readonly string[]])[] = [
			['rf"{x}"', ['interpolated', 'raw']],
			['Rb"x"', ['bytes', 'raw']],
			['f"""x"""', ['interpolated', 'multiline']],
			['br"""x"""', ['bytes', 'raw', 'multiline']],
			['r"""x"""', ['raw', 'multiline']],
			['tR"""{x}"""', ['interpolated', 'raw', 'multiline']],
			['b"""x"""', ['bytes', 'multiline']],
			['"x"', []]
		];
		for (const [text, facts] of cases) {
			const node = find(`a = ${text}\n`, 'string');
			for (const fact of ['interpolated', 'bytes', 'raw', 'multiline'])
				expect(at(`literal.string.${fact}`)(node), `${text}: ${fact}`).toBe(facts.includes(fact));
			expect(at('literal.number')(node), text).toBe(false);
		}
	});

	it('reads a splat as a rest pattern or type, and a double splat pattern as its map refinement', () => {
		const SOURCE = 'def f(*a, **k): pass\ndef g(a: *Ts): pass\n';
		const rest = find(SOURCE, 'spread_pattern');
		const map = find(SOURCE, 'map_spread_pattern');
		const restType = find(SOURCE, 'splat_type');
		expect(at('pattern.element.spread')(rest)).toBe(true);
		expect(at('pattern.element.spread.map')(rest)).toBe(false);
		expect(at('pattern.element.spread.map')(map)).toBe(true);
		expect(at('type.rest')(restType)).toBe(true);
	});

	it('reads a renamed import as a namespace import in an import statement and as a specifier in a from-import, and each as an import binding, which a wildcard is not', () => {
		const SOURCE = 'import a.b as c\nfrom m import x as y\nfrom n import *\n';
		const namespace = find(SOURCE, 'namespace_import_declaration');
		const specifier = find(SOURCE, 'aliased_import');
		expect(at('declaration.import.namespace')(namespace)).toBe(true);
		expect(at('declaration.import.specifier')(namespace)).toBe(false);
		expect(at('declaration.import.specifier')(specifier)).toBe(true);
		expect([namespace, specifier].map((node) => at('declaration.import')(node))).toEqual([true, true]);
		expect(at('declaration.import')(find(SOURCE, 'wildcard_import'))).toBe(false);
	});

	it('reads a case as-pattern as the as-pattern, and a with item\'s as as no pattern', () => {
		const SOURCE = 'match x:\n    case [1] as y: pass\nwith open(p) as h: pass\n';
		const caseAs = find(SOURCE, 'case_as_pattern');
		const withAs = find(SOURCE, 'as_pattern');
		expect(at('pattern.declaration.variable')(caseAs)).toBe(true);
		expect(at('pattern')(withAs)).toBe(false);
	});

	it('reads a comparison of one comparator by its operator, and of two or more as a chain, as tree-sitter matches the claims', () => {
		const COMPARISONS = 'a < b\na < b == c\na in b\n';
		const less = find(COMPARISONS, 'comparison_operator', 'a < b');
		const chain = find(COMPARISONS, 'comparison_operator', 'a < b == c');
		const membership = find(COMPARISONS, 'comparison_operator', 'a in b');
		expect([less, chain, membership].map((n) => at('expression.binary.comparison.less')(n))).toEqual([true, false, false]);
		expect([less, chain, membership].map((n) => at('expression.binary.comparison.equal')(n))).toEqual([false, false, false]);
		expect([less, chain, membership].map((n) => at('expression.binary.comparison.chain')(n))).toEqual([false, true, false]);
		expect([less, chain, membership].map((n) => at('expression.binary.membership.in')(n))).toEqual([false, false, true]);
	});
});

describe('portable is: rust', async () => {
	const { engine, at, find } = await surfaces('rust');

	it('reads a boolean literal, a kind id, by its own text', () => {
		const t = find('fn f() { let a = true; let b = false; }\n', 'true_keyword');
		const f = find('fn f() { let a = true; let b = false; }\n', 'false_keyword');
		expect(typeof t).toBe('number');
		expect(at('literal.boolean.true')(t)).toBe(true);
		expect(at('literal.boolean.false')(t)).toBe(false);
		expect(at('literal.boolean.false')(f)).toBe(true);
	});

	it('reads a string literal\'s content as its text', () => {
		const SOURCE = 'fn f() { let a = "x\\ny"; }\n';
		for (const text of ['x', 'y']) {
			const content = find(SOURCE, 'string_content', text);
			expect(at('literal.string.text')(content), text).toBe(true);
		}
	});

	it('reads a string literal opening with b" as a byte string, and a plain or C string as none', () => {
		const SOURCE = 'fn f() { let a = b"ab"; let b = "cd"; let c = c"ef"; }\n';
		const strings = [0, 1, 2].map((nth) => find(SOURCE, 'string_literal', undefined, nth));
		expect(strings.map((node) => at('literal.string.bytes')(node))).toEqual([true, false, false]);
		expect(strings.map((node) => at('literal.string')(node))).toEqual([true, true, true]);
	});

	it('reads a self parameter and the self it names by the receiver kinds', () => {
		const SOURCE = 'impl A { fn f(&self) -> u8 { self.x } }\n';
		const parameter = find(SOURCE, 'self_parameter');
		const receiver = find(SOURCE, 'self');
		expect(at('declaration.parameter.receiver')(parameter)).toBe(true);
		expect(at('identifier.receiver')(receiver)).toBe(true);
	});

	it('reads a captured pattern as the as-pattern and a slice pattern as the list pattern', () => {
		const SOURCE = 'fn f(x: [u8; 2]) { match x { [n @ 1, _] => 1, _ => 0 }; }\n';
		const captured = find(SOURCE, 'captured_pattern');
		const slice = find(SOURCE, 'slice_pattern');
		expect(at('pattern.declaration.variable')(captured)).toBe(true);
		expect(at('pattern.expression.collection.list')(slice)).toBe(true);
	});

	it('reads a numeric cast as the conversion, a renamed use as the import specifier and an extern crate as the package import', () => {
		const SOURCE = 'extern crate serde as s;\nuse a::b as c;\nfn f() -> u8 { 1 as u8 }\n';
		const alias = find(SOURCE, 'use_as_clause');
		const cast = find(SOURCE, 'type_cast_expression');
		expect(at('declaration.import.specifier')(alias)).toBe(true);
		expect(at('declaration.import.package')(find(SOURCE, 'extern_crate_declaration'))).toBe(true);
		expect(at('declaration.import')(alias)).toBe(true);
		expect(at('declaration.import')(find(SOURCE, 'extern_crate_declaration'))).toBe(true);
		expect(at('expression.cast.conversion')(cast)).toBe(true);
	});

	it('reads trait bounds through their holder, and a higher-ranked bound as its own clause', () => {
		const SOURCE = "fn f<T: A + for<'a> B<'a>>() {}\n";
		expect(at('clause.bounds')(find(SOURCE, 'trait_bounds'))).toBe(false);
		expect(at('declaration.type_parameter')(find(SOURCE, 'type_parameter'))).toBe(true);
		expect(at('clause.bounds.higher_ranked')(find(SOURCE, 'higher_ranked_trait_bound'))).toBe(true);
	});

	it('reads a kind-id leaf in the asking engine\'s language, on the low-level surface too', () => {
		const wildcard = find('fn f(x: u8) { match x { _ => 1 } }\n', 'wildcard_pattern');
		expect(typeof wildcard).toBe('number');
		expect((engine.is as unknown as Record<string, (v: unknown) => boolean>).pattern!(wildcard)).toBe(true);
	});

	it('pins an operator on a parsed node and on a built one alike', () => {
		const add = find('fn f() { a + b; }\n', 'binary_expression');
		expect(at('expression.binary.arithmetic.add')(add)).toBe(true);
		expect(at('expression.binary.arithmetic.subtract')(add)).toBe(false);
		const b = engine.build as unknown as Record<string, (...args: unknown[]) => Node>;
		const built = b.binaryExpression!({ left: b.identifier!('a'), operator: '-', right: b.identifier!('b') });
		expect(at('expression.binary.arithmetic.subtract')(built)).toBe(true);
		expect(at('expression.binary.arithmetic.add')(built)).toBe(false);
	});

	it('reads a type name, a field name and a path root as identifiers, as it reads a value name', () => {
		const SOURCE = 'fn f() { let x: Option<u8> = s.y; crate::g(); super::h(); }\n';
		const names = [
			find(SOURCE, 'identifier', 'x'),
			find(SOURCE, 'identifier', 'Option'),
			find(SOURCE, 'identifier', 'y'),
			find(SOURCE, 'crate'),
			find(SOURCE, 'super')
		];
		for (const name of names) expect(at('identifier')(name)).toBe(true);
	});

	it('reads a method in an impl as a method by its kind, the alias the parser gives it there, and not as a function', () => {
		const SOURCE = 'struct S;\nimpl S {\n    fn a(x: u8) {}\n    fn m(&self) {}\n    fn z() {}\n    fn n(&mut self, x: u8) {}\n}\n';
		const methods = [0, 1, 2, 3].map((nth) => find(SOURCE, 'method_declaration', undefined, nth));
		for (const method of methods) expect(at('declaration.member.method')(method)).toBe(true);
		for (const method of methods) expect(at('declaration.function')(method)).toBe(false);
	});

	it('tells a method with a receiver from an associated function, whatever order the impl lists them in', () => {
		const SOURCE = 'struct S;\nimpl S {\n    fn a(x: u8) {}\n    fn m(&self) {}\n    fn z() {}\n    fn n(&mut self, x: u8) {}\n}\n';
		const [a, m, z, n] = [0, 1, 2, 3].map((nth) => find(SOURCE, 'method_declaration', undefined, nth));
		for (const fn of [m!, n!]) expect(at('declaration.member.method.static')(fn)).toBe(false);
		for (const fn of [a!, z!]) expect(at('declaration.member.method.static')(fn)).toBe(true);
	});

	it('reads a static item as a variable, and a visible one by its crossing', () => {
		const SOURCE = 'static A: u8 = 1;\npub static B: u8 = 2;\npub(crate) static C: u8 = 3;\nfn f() { let d = 4; }\n';
		const statics = [0, 1, 2].map((nth) => find(SOURCE, 'static_item', undefined, nth));
		const local = find(SOURCE, 'let_declaration');
		expect(statics.map((n) => at('declaration.variable')(n))).toEqual([true, true, true]);
		expect(statics.map((n) => at('declaration.variable.public')(n))).toEqual([false, true, true]);
		expect(statics.map((n) => at('declaration.variable.public.internal')(n))).toEqual([false, false, true]);
		expect(at('declaration.variable')(local)).toBe(true);
		expect(at('declaration.variable.public')(local)).toBe(false);
	});

	it('reads a bare `crate` visibility as internal by its own kind, and the item it marks as internal, as `pub(crate)` is', () => {
		const SOURCE = 'crate fn f() {}\npub(crate) fn g() {}\n';
		const items = [0, 1].map((nth) => find(SOURCE, 'function_item', undefined, nth));
		expect(at('modifier.visibility.public.internal')(find(SOURCE, 'crate_visibility_modifier'))).toBe(true);
		expect(items.map((n) => at('declaration.function.public.internal')(n))).toEqual([true, true]);
	});

	it.skip('reads a static item\'s `mut` and `ref` as its flags (pending: `mutable` and `byReference` are flags of declaration.variable, and the runtime flag is-guards come with the runtime-bindings stage)', () => {
		const SOURCE = 'static A: u8 = 1;\nstatic mut B: u8 = 2;\nstatic ref C: u8 = 3;\n';
		const statics = [0, 1, 2].map((nth) => find(SOURCE, 'static_item', undefined, nth));
		expect(statics.map((n) => at('declaration.variable.mutable')(n))).toEqual([false, true, false]);
		expect(statics.map((n) => at('declaration.variable.byReference')(n))).toEqual([false, false, true]);
	});

	it('reads no closure parameter yet: a placement-dependent reading answers false until it is restated as a kind of its own', () => {
		const SOURCE = 'fn f() { let g = |a, mut b| a; }\n';
		const a = find(SOURCE, 'identifier', 'a');
		const b = find(SOURCE, 'mut_pattern');
		expect(at('declaration.parameter')(a)).toBe(false);
		expect(at('declaration.parameter')(b)).toBe(false);
	});

	it('reads a tuple struct and a unit struct by their forms, and a tuple struct\'s fields as fields', () => {
		const SOURCE = 'struct T(u8, pub u16);\nstruct U;\n';
		const tuple = find(SOURCE, 'struct_item_tuple');
		const unit = find(SOURCE, 'struct_item_unit');
		expect(at('declaration.type.struct.tuple')(tuple)).toBe(true);
		expect(at('declaration.type.struct.unit')(tuple)).toBe(false);
		expect(at('declaration.type.struct.unit')(unit)).toBe(true);
		expect(at('declaration.type.struct')(unit)).toBe(true);
		const field = find(SOURCE, 'attributed_ordered_field', 'pub u16');
		expect(at('declaration.member.field')(field)).toBe(true);
	});

	it('reads an array repeat expression by its form', () => {
		const SOURCE = 'fn f() { let a = [0; 3]; let b = [1, 2]; }\n';
		const repeat = find(SOURCE, 'array_expression_repeat');
		const list = find(SOURCE, 'array_expression_list');
		expect(at('expression.collection.list.repeat')(repeat)).toBe(true);
		expect(at('expression.collection.list.repeat')(list)).toBe(false);
	});

	it('pins a prefix range pattern by its operator, and never reads a range with a left bound as exclusive by default', () => {
		const SOURCE = 'fn f(x: u8) { match x { ..=5 => 0, ..9 => 1, 1..=5 => 2, _ => 3 } }\n';
		const inclusive = find(SOURCE, 'range_pattern_upper_bounded', '..=5');
		const exclusive = find(SOURCE, 'range_pattern_upper_bounded', '..9');
		const left = find(SOURCE, 'range_pattern_bounded', '1..=5');
		expect(at('pattern.expression.range.inclusive')(inclusive)).toBe(true);
		expect(at('pattern.expression.range.exclusive')(inclusive)).toBe(false);
		expect(at('pattern.expression.range.exclusive')(exclusive)).toBe(true);
		expect(at('pattern.expression.range.inclusive')(exclusive)).toBe(false);
		expect(at('pattern.expression.range')(left)).toBe(true);
		expect(at('pattern.expression.range.exclusive')(left)).toBe(false);
	});

	it('reads a range with a left bound by its operator, as tree-sitter matches the claims', () => {
		const SOURCE = 'fn f() { match x { 1..=5 => {}, 1...5 => {}, 1..5 => {}, 1.. => {}, _ => {} } }\n';
		const ranges = ['1..=5', '1...5', '1..5', '1..'].map((text) => find(SOURCE, text === '1..' ? 'range_pattern_lower_bounded' : 'range_pattern_bounded', text));
		expect(ranges.map((n) => at('pattern.expression.range.inclusive')(n))).toEqual([true, true, false, false]);
		expect(ranges.map((n) => at('pattern.expression.range.exclusive')(n))).toEqual([false, false, true, true]);
		expect(ranges.map((n) => at('pattern.expression.range')(n))).toEqual([true, true, true, true]);
	});

	it('pins a range expression by its operator, and reads a range open at either end as exclusive', () => {
		const SOURCE = 'fn f() { let a = 1..=2; let b = 1...2; let c = 1..2; let d = 1..; let e = ..2; let g = ..; }\n';
		for (const text of ['1..=2', '1...2']) {
			const range = find(SOURCE, 'range_expression_bounded', text);
			expect(at('expression.range.inclusive')(range), text).toBe(true);
			expect(at('expression.range.exclusive')(range), text).toBe(false);
		}
		for (const [kind, text] of [
			['range_expression_bounded', '1..2'],
			['range_expression_lower_bounded', '1..'],
			['range_expression_upper_bounded', '..2'],
			['range_expression_unbounded', undefined]
		] as const) {
			const range = find(SOURCE, kind, text);
			expect(at('expression.range.exclusive')(range), kind).toBe(true);
			expect(at('expression.range.inclusive')(range), kind).toBe(false);
		}
	});
	it('reads each primitive type, a kind id, by its keyword, an unsigned width as its signed width', () => {
		const SOURCE = 'fn f(a: i8, b: u8, c: i128, d: isize, e: usize, g: f32, h: f64, i: bool, j: char, k: &str) -> ! { loop {} }\n';
		for (const [keyword, path] of [
			['i8_keyword', 'type.primitive.integral.int8'],
			['u8_keyword', 'type.primitive.integral.int8'],
			['i128_keyword', 'type.primitive.integral.int128'],
			['isize_keyword', 'type.primitive.integral.size'],
			['usize_keyword', 'type.primitive.integral.size'],
			['f32_keyword', 'type.primitive.floating.float32'],
			['f64_keyword', 'type.primitive.floating.float64'],
			['bool_keyword', 'type.primitive.boolean'],
			['char_keyword', 'type.primitive.character'],
			['str_keyword', 'type.primitive.string'],
			['never_type', 'type.primitive.never']
		] as const) {
			const node = find(SOURCE, keyword);
			expect(typeof node, keyword).toBe('number');
			expect(at(path)(node), keyword).toBe(true);
			expect(at('type.primitive')(node), keyword).toBe(true);
		}
		const f32 = find(SOURCE, 'f32_keyword');
		const i8 = find(SOURCE, 'i8_keyword');
		expect(at('type.primitive.integral')(f32)).toBe(false);
		expect(at('type.primitive.floating')(i8)).toBe(false);
		expect(at('type.primitive.integral.int16')(i8)).toBe(false);
	});

	it.skip('reads an unsigned width by its flag (pending: `unsigned` is a flag of type.primitive.integral, and the runtime flag is-guards come with the runtime-bindings stage)', () => {
		const SOURCE = 'fn f(a: i8, b: u8) {}\n';
		const signed = find(SOURCE, 'i8_keyword');
		const unsigned = find(SOURCE, 'u8_keyword');
		expect(at('type.primitive.integral.int8.unsigned')(unsigned)).toBe(true);
		expect(at('type.primitive.integral.int8.unsigned')(signed)).toBe(false);
	});
});

describe('portable is: typescript', async () => {
	const { at, find, paths } = await surfaces('typescript');

	it('reads each parser comment form directly and tests a documentation block by its own text', async () => {
		const commentEngine = await createEngine(typescript);
		const root = commentEngine.parse('/** doc */\n/* block */\n// line\n<!-- html -->\nlet x = 1;\n');
		const { CommentBlock, CommentLine, HtmlComment } = commentEngine.kinds;
		const statement = root.statements()[0];
		if (statement === undefined || typeof statement === 'number') throw new Error('expected the declaration after the leading comments');
		const leading = statement.$trivia.leading();
		const [doc, block] = leading.filter((item) => typeof item !== 'number' && item.$type === CommentBlock);
		const line = leading.find((item) => typeof item !== 'number' && item.$type === CommentLine);
		const html = leading.find((item) => typeof item !== 'number' && item.$type === HtmlComment);
		for (const comment of [doc, block, line, html]) {
			expect(comment).toBeDefined();
			expect(at('comment')(comment)).toBe(true);
		}
		expect(at('comment.block.doc')(doc)).toBe(true);
		expect(at('comment.block.doc')(block)).toBe(false);
		expect(at('comment.block')(doc)).toBe(true);
		expect(at('comment.block')(block)).toBe(true);
		expect(at('comment.line')(line)).toBe(true);
		expect(at('comment.line')(block)).toBe(false);
		expect(typeof at('comment.html')).toBe('function');
		expect(at('comment.html')(html)).toBe(true);
		expect(at('comment.html')(line)).toBe(false);
		expect(at('comment.block')(html)).toBe(false);
	});

	it('reads a double-quoted string\'s fragment as its text', () => {
		const fragment = find('let a = "x";\n', 'unescaped_double_string_fragment');
		expect(at('literal.string.text')(fragment)).toBe(true);
	});

	it('reads a template string as an interpolated string, whether or not it substitutes', () => {
		const SOURCE = 'let a = `x${y}`;\nlet b = `z`;\nlet c = "w";\n';
		const strings = [find(SOURCE, 'template_string'), find(SOURCE, 'template_string', undefined, 1), find(SOURCE, 'string_double')];
		expect(strings.map((node) => at('literal.string.interpolated')(node))).toEqual([true, true, false]);
		expect(strings.map((node) => at('literal.string')(node))).toEqual([true, true, true]);
	});

	it('reads an array pattern as the list pattern, and its rest as the rest pattern', () => {
		const SOURCE = 'const [a, ...b] = c;\ntype T = [...U];\n';
		const list = find(SOURCE, 'array_pattern');
		const rest = find(SOURCE, 'rest_pattern');
		const restType = find(SOURCE, 'rest_type');
		expect(at('pattern.expression.collection.list')(list)).toBe(true);
		expect(at('pattern.element.spread')(rest)).toBe(true);
		expect(at('type.rest')(restType)).toBe(true);
	});

	it('reads both assertions as the assertion, the angle-bracket one by its refinement, and import-equals as the import alias declaration', () => {
		const SOURCE = 'let a = x as T;\nlet b = <T>x;\nlet c = x satisfies T;\nimport A = N.B;\n';
		const as = find(SOURCE, 'as_expression');
		const angle = find(SOURCE, 'type_assertion');
		const satisfies = find(SOURCE, 'satisfies_expression');
		const alias = find(SOURCE, 'import_alias_entity_name');
		expect(at('expression.cast.assertion')(as)).toBe(true);
		expect(at('expression.cast.assertion.angle_bracket')(as)).toBe(false);
		expect(at('expression.cast.assertion.angle_bracket')(angle)).toBe(true);
		expect(at('expression.cast.satisfies')(satisfies)).toBe(true);
		expect(at('declaration.import.alias')(alias)).toBe(true);
		expect(at('statement.import')(alias)).toBe(false);
	});

	it('reads a type parameter\'s constraint through the parameter, with no bounds clause of its own', () => {
		expect(paths()).not.toContain('clause.bounds');
		expect(at('declaration.type_parameter')(find('function f<T extends U>() {}\n', 'type_parameter'))).toBe(true);
	});

	it('reads this, a kind id, as the receiver', () => {
		const receiver = find('class A { f() { return this; } }\n', 'this');
		expect(at('identifier.receiver')(receiver)).toBe(true);
	});

	it('keeps each path whose last segment a function owns', () => {
		for (const [path, owned] of [
			['expression.call', Function.prototype.call],
			['declaration.member.signature.call', Function.prototype.call],
			['declaration.member.constructor', Function.prototype.constructor],
			['type.expression.function.constructor', Function.prototype.constructor]
		] as const) {
			expect(typeof at(path), path).toBe('function');
			expect(at(path), path).not.toBe(owned);
		}
	});

	it('reads a constructor as the constructor, and a method, field or overload named constructor as what it is', () => {
		const SOURCE = 'class A {\n  private constructor(a: number) {}\n  static constructor() {}\n}\ndeclare class B {\n  constructor: Function;\n  constructor(a: string);\n}\n';
		const declared = find(SOURCE, 'constructor_declaration');
		expect(at('declaration.member.constructor')(declared)).toBe(true);
		expect(at('declaration.member.constructor.private')(declared)).toBe(true);
		expect(at('declaration.member.method')(declared)).toBe(false);
		const method = find(SOURCE, 'method_definition_plain');
		expect(at('declaration.member.method')(method)).toBe(true);
		expect(at('declaration.member.constructor')(method)).toBe(false);
		expect(at('declaration.member.constructor')(find(SOURCE, 'public_field_definition_plain'))).toBe(false);
		expect(at('declaration.member.constructor')(find(SOURCE, 'method_signature_plain'))).toBe(false);
	});

	it('reads a catch clause as the one catch kind, with or without its binding', () => {
		const SOURCE = 'try { a(); } catch (e: unknown) { b(); }\ntry { c(); } catch { d(); }\n';
		const bound = find(SOURCE, 'catch_clause');
		const bare = find(SOURCE, 'catch_clause', undefined, 1);
		expect(at('clause.catch')(bound)).toBe(true);
		expect(at('clause.catch')(bare)).toBe(true);
	});

	it('reads an enum member through the wildcard claim under the enum body\'s elements', () => {
		const member = find('enum E { A, B = 1 }\n', 'enum_assignment');
		expect(at('declaration.member.enum_member')(member)).toBe(true);
	});

	it('holds a supertype\'s path for a variant that reads by a claim of its own', () => {
		const hex = find('let x = 0x1F;\n', 'number_hex');
		expect(at('literal.number.integer.hex')(hex)).toBe(true);
		expect(at('literal.number')(hex)).toBe(true);
	});

	it('reads a method by its visibility keyword, which the reader holds as the modifier\'s member kind', () => {
		const SOURCE = 'class C { private a() {} protected b() {} public c() {} d() {} }\n';
		const methods = [0, 1, 2, 3].map((n) => find(SOURCE, 'method_definition_plain', undefined, n));
		expect(methods.map((n) => at('declaration.member.method.private')(n))).toEqual([true, false, false, false]);
		expect(methods.map((n) => at('declaration.member.method.protected')(n))).toEqual([false, true, false, false]);
		expect(methods.map((n) => at('declaration.member.method.public')(n))).toEqual([false, false, true, false]);
		expect(methods.map((n) => at('declaration.member.method')(n))).toEqual([true, true, true, true]);
	});

	it('reads a mapped type as a kind of its own, apart from an index signature', () => {
		const SOURCE = 'type M = { [K in keyof T]: T[K] };\ninterface I { [k: string]: number }\n';
		const mapped = find(SOURCE, 'mapped_type');
		const index = find(SOURCE, 'index_signature');
		expect(at('type.mapped')(mapped)).toBe(true);
		expect(at('type.mapped')(index)).toBe(false);
		expect(at('declaration.member.signature.index')(index)).toBe(true);
		expect(at('declaration.member.signature.index')(mapped)).toBe(false);
	});

	it('reads a function expression and a class expression as declarations too, by their aliases', () => {
		const SOURCE = 'const f = function g() {};\nconst C = class {};\nfunction h() {}\n';
		const fn = find(SOURCE, 'function_expression');
		const cls = find(SOURCE, 'class');
		expect(at('expression.function')(fn)).toBe(true);
		expect(at('declaration.function_expression')(fn)).toBe(true);
		expect(at('expression.class')(cls)).toBe(true);
		expect(at('declaration.class_expression')(cls)).toBe(true);
		expect(at('declaration.function_expression')(find(SOURCE, 'function_declaration'))).toBe(false);
	});

	it('reads a type-only import as an import', () => {
		const SOURCE = 'import type { A } from "a";\nimport { C } from "c";\n';
		const type = find(SOURCE, 'import_statement');
		const plain = find(SOURCE, 'import_statement', undefined, 1);
		expect(at('statement.import')(type)).toBe(true);
		expect(at('statement.import')(plain)).toBe(true);
	});

	it.skip('reads a type-only import by its keyword (pending: `typeOnly` is a flag of statement.import, and the runtime flag is-guards come with the runtime-bindings stage)', () => {
		const SOURCE = 'import type { A } from "a";\nimport { C } from "c";\n';
		const type = find(SOURCE, 'import_statement');
		const plain = find(SOURCE, 'import_statement', undefined, 1);
		expect(at('statement.import.typeOnly')(type)).toBe(true);
		expect(at('statement.import.typeOnly')(plain)).toBe(false);
	});

	it('reads a type-only export as an export, an export of all one included', () => {
		const SOURCE = 'export type { A } from "a";\nexport type * from "b";\nexport { C } from "c";\n';
		const froms = [0, 1, 2].map((nth) => find(SOURCE, 'export_statement_default_from', undefined, nth));
		expect(froms.map((n) => at('statement.export')(n))).toEqual([true, true, true]);
		expect(froms.map((n) => at('statement.export.all')(n))).toEqual([false, true, false]);
	});

	it.skip('reads a type-only export by its keyword (pending: `typeOnly` is a flag of statement.export, and the runtime flag is-guards come with the runtime-bindings stage)', () => {
		const SOURCE = 'export type { A } from "a";\nexport type * from "b";\nexport { C } from "c";\n';
		const froms = [0, 1, 2].map((nth) => find(SOURCE, 'export_statement_default_from', undefined, nth));
		expect(froms.map((n) => at('statement.export.typeOnly')(n))).toEqual([true, true, false]);
	});

	it('reads a type-only specifier as a specifier', () => {
		const SOURCE = 'import { type A, C, type D as E, H as I } from "a";\nexport { type J, L } from "b";\n';
		for (const form of ['import_specifier_name', 'import_specifier_renamed']) {
			const type = find(SOURCE, form);
			const plain = find(SOURCE, form, undefined, 1);
			expect(at('declaration.import.specifier')(type), form).toBe(true);
			expect(at('declaration.import.specifier')(plain), form).toBe(true);
		}
		const typeExport = find(SOURCE, 'export_specifier');
		const plainExport = find(SOURCE, 'export_specifier', undefined, 1);
		expect(at('clause.export.specifier')(typeExport)).toBe(true);
		expect(at('clause.export.specifier')(plainExport)).toBe(true);
	});

	it.skip('reads a type-only specifier by its keyword (pending: `typeOnly` is a flag of the specifiers, and the runtime flag is-guards come with the runtime-bindings stage)', () => {
		const SOURCE = 'import { type A, C, type D as E, H as I } from "a";\nexport { type J, L } from "b";\n';
		for (const form of ['import_specifier_name', 'import_specifier_renamed']) {
			const type = find(SOURCE, form);
			const plain = find(SOURCE, form, undefined, 1);
			expect(at('declaration.import.specifier.typeOnly')(type), form).toBe(true);
			expect(at('declaration.import.specifier.typeOnly')(plain), form).toBe(false);
		}
		const typeExport = find(SOURCE, 'export_specifier');
		const plainExport = find(SOURCE, 'export_specifier', undefined, 1);
		expect(at('clause.export.specifier.typeOnly')(typeExport)).toBe(true);
		expect(at('clause.export.specifier.typeOnly')(plainExport)).toBe(false);
	});

	it('reads a default export and an export of all by their forms, as tree-sitter matches the claims', () => {
		const SOURCE = "export default x;\nexport * from 's';\nexport { a } from 's';\nexport * as n from 's';\nexport default function f() {}\nexport const c = 1;\n";
		const declarations = [0, 1, 2].map((nth) => find(SOURCE, 'export_statement_default_declaration', undefined, nth));
		const froms = [0, 1, 2].map((nth) => find(SOURCE, 'export_statement_default_from', undefined, nth));
		expect(declarations.map((n) => at('statement.export.default')(n))).toEqual([true, true, false]);
		expect(declarations.map((n) => at('statement.export')(n))).toEqual([true, true, true]);
		expect(froms.map((n) => at('statement.export.all')(n))).toEqual([true, false, false]);
		expect(froms.map((n) => at('statement.export')(n))).toEqual([true, true, true]);
	});

	it('reads a getter and a setter as accessors, an auto-accessor as a property, and a plain method or field as neither', () => {
		const SOURCE = 'class C { get g() { return 1; } set s(v) {} private get p() { return 2; } m() {} accessor a = 1; f = 2; }\n';
		const getter = find(SOURCE, 'method_definition_getter');
		const setter = find(SOURCE, 'method_definition_setter');
		const privateGetter = find(SOURCE, 'method_definition_getter', undefined, 1);
		const method = find(SOURCE, 'method_definition_plain');
		const auto = find(SOURCE, 'public_field_definition_accessor');
		const field = find(SOURCE, 'public_field_definition_plain');
		expect(at('declaration.member.accessor.getter')(getter)).toBe(true);
		expect(at('declaration.member.property')(getter)).toBe(false);
		expect(at('declaration.member.method')(getter)).toBe(false);
		expect(at('declaration.member.accessor.setter')(setter)).toBe(true);
		expect(at('declaration.member.accessor.getter')(setter)).toBe(false);
		expect(at('declaration.member.accessor.getter.private')(privateGetter)).toBe(true);
		expect(at('declaration.member.method.private')(privateGetter)).toBe(false);
		expect(at('declaration.member.method')(method)).toBe(true);
		expect(at('declaration.member.property')(method)).toBe(false);
		expect(at('declaration.member.property')(auto)).toBe(true);
		expect(at('declaration.member.field')(auto)).toBe(false);
		expect(at('declaration.member.field')(field)).toBe(true);
		expect(at('declaration.member.property')(field)).toBe(false);
	});

	it('reads an accessor signature as an accessor\'s signature, abstract or not, and not as a property signature', () => {
		const SOURCE = 'interface I { get x(): number; m(): void; }\nabstract class A { abstract set y(v: number); abstract n(): void; }\n';
		const getter = find(SOURCE, 'method_signature_getter');
		const method = find(SOURCE, 'method_signature_plain');
		const setter = find(SOURCE, 'abstract_method_signature_setter');
		const abstractMethod = find(SOURCE, 'abstract_method_signature_plain');
		expect(at('declaration.member.accessor.getter.signature')(getter)).toBe(true);
		expect(at('declaration.member.method.signature')(getter)).toBe(false);
		expect(at('declaration.member.method.signature')(method)).toBe(true);
		expect(at('declaration.member.accessor.setter.signature.abstract')(setter)).toBe(true);
		expect(at('declaration.member.property.signature')(setter)).toBe(false);
		expect(at('declaration.member.accessor.setter.signature')(setter)).toBe(true);
		expect(at('declaration.member.method.signature.abstract')(setter)).toBe(false);
		expect(at('declaration.member.method.signature.abstract')(abstractMethod)).toBe(true);
	});

	it('reads a static method and a static overload signature as static, the access level written after the receiver', () => {
		const SOURCE = 'class C { static m() {} private static p() {} n() {} static s(): void; }\n';
		const [m, p, n] = [0, 1, 2].map((nth) => find(SOURCE, 'method_definition_plain', undefined, nth));
		const s = find(SOURCE, 'method_signature_plain');
		expect(at('declaration.member.method.static')(m)).toBe(true);
		expect(at('declaration.member.method.static.private')(m)).toBe(false);
		expect(at('declaration.member.method.static.private')(p)).toBe(true);
		expect(at('declaration.member.method.static')(n)).toBe(false);
		expect(at('declaration.member.method')(n)).toBe(true);
		expect(at('declaration.member.method.signature.static')(s)).toBe(true);
	});

	it('reads a negative literal type as a negative number', () => {
		const negative = find('let x: -1;\n', 'literal_type_negative_number');
		expect(at('literal.number.negative')(negative)).toBe(true);
	});

	it('reads a private name as an identifier, where it is declared and where it is read', () => {
		const SOURCE = 'class C { #x = 1; m() { return this.#x; } }\n';
		const declared = find(SOURCE, 'private_property_identifier');
		const read = find(SOURCE, 'private_property_identifier', undefined, 1);
		expect(at('identifier')(declared)).toBe(true);
		expect(at('identifier')(read)).toBe(true);
	});
	it('reads each predefined type, a kind id, by its keyword', () => {
		const SOURCE = 'let a: any; let b: number; let c: boolean; let d: string; let e: symbol; let g: void; let h: unknown; let i: never; let j: object;\n';
		for (const [keyword, path] of [
			['any_keyword', 'type.primitive.unchecked'],
			['number_keyword', 'type.primitive.floating.float64'],
			['boolean_keyword', 'type.primitive.boolean'],
			['string_keyword', 'type.primitive.string'],
			['symbol_keyword', 'type.primitive.symbol'],
			['void_keyword', 'type.primitive.void'],
			['unknown_keyword', 'type.primitive.unknown'],
			['never_keyword', 'type.primitive.never'],
			['object_keyword', 'type.primitive.object']
		] as const) {
			const node = find(SOURCE, keyword);
			expect(typeof node, keyword).toBe('number');
			expect(at(path)(node), keyword).toBe(true);
			expect(at('type.primitive')(node), keyword).toBe(true);
		}
		const unknown = find(SOURCE, 'unknown_keyword');
		expect(at('type.primitive.unchecked')(unknown)).toBe(false);
	});

	it('reads a unique symbol, a kind id, as the unique type operator', () => {
		const unique = find('declare const s: unique symbol;\n', 'unique');
		expect(at('type.expression.unary.unique')(unique)).toBe(true);
		expect(at('type.primitive.symbol')(unique)).toBe(false);
	});
});

describe('portable is: the root of a file', () => {
	for (const [name, source, root] of [
		['python', 'import os\n', 'module'],
		['rust', 'mod m {}\n', 'source_file'],
		['typescript', 'module M {}\n', 'program']
	] as const) {
		it(`${name}: reads the root as a file`, async () => {
			const { at, find } = await surfaces(name);
			const file = find(source, root);
			expect(at('file')(file)).toBe(true);
		});
	}
	for (const [name, source, declared, root] of [
		['rust', 'mod m {}\n', 'mod_item_inline', 'source_file'],
		['typescript', 'module M {}\n', 'module', 'program']
	] as const) {
		it(`${name}: tells a module declared in a file from the file`, async () => {
			const { at, find } = await surfaces(name);
			const module = find(source, declared);
			const file = find(source, root);
			expect(at('declaration.module')(module)).toBe(true);
			expect(at('file')(module)).toBe(false);
			expect(at('declaration.module')(file)).toBe(false);
		});
	}
});

describe('portable is: a namespace', () => {
	const SOURCE = 'class A {\n  m() {}\n}\nconst l = [1, 2];\n';
	const sharedAt = (path: string): Guard => path.split('.').reduce<unknown>((g, s) => (g as Record<string, unknown>)[s], shared.is) as Guard;

	it("reads a node under a namespace as the namespace, through the language's guards and the shared ones", async () => {
		const { at, find } = await surfaces('typescript');
		const method = find(SOURCE, 'method_definition_plain');
		const declared = find(SOURCE, 'class_declaration');
		const list = find(SOURCE, 'array');
		for (const is of [at, sharedAt]) {
			expect(is('declaration.member')(method)).toBe(true);
			expect(is('declaration.member')(declared)).toBe(false);
			expect(is('declaration.type')(declared)).toBe(true);
			expect(is('expression.collection')(list)).toBe(true);
			expect(is('expression.collection')(method)).toBe(false);
		}
	});
});

describe('portable is agrees with one classification', () => {
	const SOURCES = {
		python: 'import os\nclass A(B):\n    @staticmethod\n    def s(x: int = 1) -> str:\n        return f"{x}" + b"y".decode()\nwhile x > 0:\n    x -= 1\n',
		rust: 'use std::io;\npub static Z: u8 = 0;\nstruct S { a: u8 }\nfn f(x: &mut S) -> Option<u8> { let y = x.a + 1; if y > 2 { return Some(y); } let g = |a, mut b| a; None }\n',
		typescript: 'import { a } from "b";\nenum E { A, B = 1 }\nclass C extends D implements I { constructor() { super(); } m(): void { const x = a?.b ?? 1; } get g() { return 1; } accessor p = 1; }\n// c\n'
	} as const;
	for (const name of Object.keys(SOURCES) as (keyof typeof SOURCES)[]) {
		it(`${name}: each guard names facts of one classification and admits the node's kind`, async () => {
			const { located, at, idsAt, paths, rows } = await surfaces(name);
			const readOf = classifierOf(rows);
			const canonical = new Map<Guard, string>();
			for (const path of paths()) {
				const known = canonical.get(at(path));
				if (known === undefined || path.split('.').length > known.split('.').length) canonical.set(at(path), path);
			}
			for (const node of located(SOURCES[name])) {
				const held = [...canonical].filter(([guard]) => guard(node)).map(([, path]) => path);
				const read = readOf(node);
				for (const path of held) {
					const row = rows.table.paths[path];
					expect(read === undefined ? row?.exact : portableRowHasFacts(path, row?.targets, read), `${path} holds for a node that reads as ${read}`).toBe(true);
					expect(idsAt(path)).toContain(kindOf(node));
				}
			}
		});
	}
});

describe('portable is: each kind under its neutral name', () => {
	const NEUTRAL = {
		python: [
			['f(*a)\n', 'list_splat', 'element.spread'],
			['f(**a)\n', 'dictionary_splat', 'element.spread.map'],
			['with a as b:\n    pass\n', 'with_statement', 'statement.resource'],
			['with a as b:\n    pass\n', 'with_item', 'element.resource'],
			['if a:\n    pass\nelif b:\n    pass\n', 'elif_clause', 'statement.if'],
			['f(k=1)\n', 'keyword_argument', 'argument.named'],
			['a @ b\n', 'binary_operator', 'expression.binary.matrix_multiply'],
			['a @= b\n', 'augmented_assignment', 'expression.assignment.compound.matrix_multiply'],
			['{k: v for k in x}\n', 'dictionary_comprehension', 'expression.comprehension.map'],
			['{1: 2}\n', 'dictionary', 'expression.collection.map'],
			['"""x"""\n', 'string', 'literal.string.multiline'],
			['for x in y:\n    pass\n', 'for_statement', 'statement.loop.for_each'],
			['class A:\n    def __add__(self, o): pass\n', 'method_declaration', 'declaration.member.method.special']
		],
		rust: [
			['extern crate foo;\n', 'extern_crate_declaration', 'declaration.import.package'],
			['fn f() { for x in y {} }\n', 'for_expression', 'statement.loop.for_each'],
			['fn f() { a::b(); }\n', 'call_expression', 'expression.call.qualified'],
			['fn f() -> Option<u8> { x?; None }\n', 'try_expression', 'expression.propagate'],
			["fn f() { let c = 'a'; }\n", 'char_literal_plain', 'literal.character'],
			['fn f() { let g = gen { yield 1; }; }\n', 'gen_block', 'statement.block.generator']
		],
		typescript: [
			['for (const x of y) {}\n', 'for_in_statement', 'statement.loop.for_each'],
			['f(...a);\n', 'spread_element', 'element.spread'],
			['new A();\n', 'new_expression', 'expression.call.construct'],
			['a ?? b;\n', 'binary_expression_default', 'expression.binary.coalesce'],
			['a ??= b;\n', 'augmented_assignment_expression', 'expression.assignment.compound.coalesce']
		]
	} as const;
	for (const name of Object.keys(NEUTRAL) as (keyof typeof NEUTRAL)[]) {
		it(`${name}: reads each renamed kind by its neutral path`, async () => {
			const { at, find } = await surfaces(name);
			for (const [source, kind, path] of NEUTRAL[name]) {
				const node = find(source, kind);
				expect(at(path)(node), `${kind} as ${path}`).toBe(true);
			}
		});
	}
});
