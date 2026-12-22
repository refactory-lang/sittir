import { beforeAll, describe, expect, it, vi } from 'vitest';
import { generate } from '../../../../generate.ts';
import { exactSlotsOf, rawGroupOf, type ExactSlots } from '../exact.ts';
import type { PortableTypedInput } from '../typed.ts';
import { tmpdir } from 'node:os';
import { SHARED_HOOK_MS } from './shared-generated.ts';

const typedInputs = new Map<string, PortableTypedInput>();

vi.mock('../typed.ts', async (importOriginal) => {
	const original = await importOriginal<typeof import('../typed.ts')>();
	return { ...original, emitPortableTyped: (input: PortableTypedInput) => (typedInputs.set(input.input.grammar, input), original.emitPortableTyped(input)) };
});

let exact: ExactSlots;

beforeAll(async () => {
	exact = await exactOf('rust');
}, SHARED_HOOK_MS);

const setIn = (slots: ExactSlots, path: string, slot: string) => {
	const set = slots.get(path)?.get(slot);
	if (set === undefined) throw new Error(`no exact set at ${path}.${slot}`);
	return set;
};

const setAt = (path: string, slot: string) => setIn(exact, path, slot);

const reasonsAt = (slots: ExactSlots, path: string, slot: string, kind: string): readonly string[] => {
	const arm = setIn(slots, path, slot).raw.find((candidate) => candidate.kind === kind);
	if (arm === undefined) throw new Error(`no raw ${kind} at ${path}.${slot}`);
	return arm.reasons;
};

const exacts = new Map<string, Promise<ExactSlots>>();

const exactOf = (grammar: string): Promise<ExactSlots> => {
	const held = exacts.get(grammar);
	if (held !== undefined) return held;
	const made = generate({ grammar, outputDir: `${tmpdir()}/sittir-portable-exact-${grammar}/src` }).then((generated) => {
		if (generated.portableTyped === undefined) throw new Error(`${grammar} emitted no typed module`);
		return generated.portableTyped.exact;
	});
	exacts.set(grammar, made);
	return made;
};

describe('exactSlotsOf', () => {
	it('keeps the paths a slot holds uncollapsed, where the role they share would admit the whole namespace', () => {
		expect(setAt('declaration.function', 'name').kinds).toEqual(['identifier', 'identifier.metavariable']);
	});

	it('puts an unclaimed kind in unmapped and never in raw', () => {
		const set = setAt('declaration.extension', 'traitClause');
		expect(set.unmapped).toContain('rust:impl_item_negative_clause');
		expect(set.raw.map((arm) => arm.kind)).not.toContain('impl_item_negative_clause');
	});

	it('makes a kind with a flag no arm builds a raw arm with reason flags, in the per-kind group', () => {
		const arm = setAt('type.array', 'length').raw.find((candidate) => candidate.kind === 'char_literal_plain');
		expect(arm?.reasons).toContain('flags');
		expect(rawGroupOf(['flags'])).toBe('kind');
	});

	it('gives no preset reason to a preset its read entry pins: a visibility, an operator', () => {
		expect(setAt('file', 'statements').raw.map((arm) => arm.kind)).not.toContain('enum_item');
		const input = typedInputs.get('rust')!;
		expect((input.routes.readEntries.get('binary_expression') ?? []).some((entry) => input.presetCarried.has(entry))).toBe(false);
		expect(setAt('argument', 'value').raw.map((arm) => arm.kind)).not.toContain('binary_expression');
	});

	it("gives no preset reason to a string's delimiters, which its claim spells", () => {
		expect(reasonsAt(exact, 'argument', 'value', 'string_literal')).not.toContain('preset');
	});

	it('keeps a kind its nullary builder builds whole out of raw: the bare range reads as its path and builds back', () => {
		expect(setAt('argument', 'value').raw.map((arm) => arm.kind)).not.toContain('range_expression_unbounded');
	});

	it('keeps a kind out of raw when the text it reads is always there: a metavariable reads its name as its $value', () => {
		expect(setAt('argument', 'value').raw.map((arm) => arm.kind)).not.toContain('metavariable');
	});

	it("gives a raw arm the preset reason where the build picks a form the read doesn't record", () => {
		const input = typedInputs.get('rust')!;
		const [path, slot, kind] = [...exact].flatMap(([path, at]) => [...at].flatMap(([slot, set]) => set.raw.map((arm) => [path, slot, arm.kind] as const))).find(([at, name, held]) => !reasonsAt(exact, at, name, held).includes('preset') && input.routes.readEntries.has(held))!;
		expect(reasonsAt(exact, path, slot, kind)).not.toContain('preset');
		const carried = exactSlotsOf({ ...input, presetCarried: new Set(input.routes.readEntries.get(kind)) });
		expect(reasonsAt(carried, path, slot, kind)).toContain('preset');
	}, 30_000);

	it("narrows a slot to the kinds its claim's tests guarantee: a conformance's trait clause is the positive one, which implements reads, so the slot holds nothing", () => {
		const set = setAt('declaration.extension.conformance', 'traitClause');
		expect([...set.kinds, ...set.unmapped, ...set.raw.map((arm) => arm.kind)]).toEqual([]);
	});

	it("leaves out of a base path's slot what its refinement's selector on that slot takes: a pattern-named declarator reads as declaration.variable.pattern", async () => {
		const typescript = await exactOf('typescript');
		expect(setIn(typescript, 'declaration.variable', 'name').kinds).toEqual(['identifier']);
		expect(setIn(typescript, 'declaration.variable.pattern', 'name').kinds).toEqual(['pattern.list', 'pattern.object']);
	}, 180_000);

	it('puts a raw arm whose reasons are all decided per value in the per-value group', () => {
		expect(rawGroupOf(['preset', 'scalar'])).toBe('value');
		expect(rawGroupOf(['opaque', 'unread'])).toBe('kind');
	});
});

describe('exactSlotsOf, python', () => {
	let python: ExactSlots;

	beforeAll(async () => {
		python = await exactOf('python');
	}, SHARED_HOOK_MS);

	it("gives no preset reason to a name its read entry tests with eq: __init__ reads as a constructor", () => {
		expect(setIn(python, 'statement.block', 'statements').raw.map((arm) => arm.kind)).not.toContain('method_declaration');
	});

	it("gives no preset reason to a string's delimiters, which its claim spells", () => {
		expect(reasonsAt(python, 'argument.named', 'value', 'string')).not.toContain('preset');
	});

	it("takes a slot's set from its read routes where no claim's level declares the slot: a constant's value", () => {
		const set = setIn(python, 'declaration.constant', 'value');
		expect(set.unmapped).toEqual(['python:as_pattern']);
		expect(set.kinds).toContain('declaration.variable');
	});

	it("narrows a slot to the kind its claim's pattern pins: a constant's name is an identifier", () => {
		expect(setIn(python, 'declaration.constant', 'name').kinds).toEqual(['identifier']);
	});
});

describe('exactSlotsOf, typescript', () => {
	let typescript: ExactSlots;

	beforeAll(async () => {
		typescript = await exactOf('typescript');
	}, SHARED_HOOK_MS);

	it('gives no preset reason to a keyword its read entry pins: let or const, export default', () => {
		const kinds = setIn(typescript, 'clause.case.switch', 'statements').raw.map((arm) => arm.kind);
		expect(kinds).not.toContain('lexical_declaration');
		expect(kinds).not.toContain('export_statement_default_declaration');
	});

	it('reads an alias that only relaxes the identifier it holds as that identifier, while a kind with a slot no claim reads stays raw', () => {
		expect(setIn(typescript, 'identifier.qualified', 'name').raw).toEqual([]);
		expect(setIn(typescript, 'statement.labeled', 'label').raw).toEqual([]);
		expect(reasonsAt(typescript, 'identifier.qualified', 'qualifier', 'type_query_call_expression_in_type_annotation')).toEqual(['unread']);
	});
});
