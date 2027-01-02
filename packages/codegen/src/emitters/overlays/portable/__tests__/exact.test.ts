import { beforeAll, describe, expect, it, vi } from 'vitest';
import { generate } from '../../../../generate.ts';
import { exactSetsOf, rawGroupOf, type ExactSlots } from '../exact.ts';
import type { PortableMapInput } from '../portable-map.ts';
import { guardedOf, type ReadEntry } from '../../../../bindings/routes.ts';
import { tmpdir } from 'node:os';
import { FULL_PIPELINE_TIMEOUT } from '@semmetree/model/timeouts';

const mapInputs = new Map<string, PortableMapInput>();

vi.mock('../portable-map.ts', async (importOriginal) => {
	const original = await importOriginal<typeof import('../portable-map.ts')>();
	return { ...original, emitPortableMap: (input: PortableMapInput) => (mapInputs.set(input.input.grammar, input), original.emitPortableMap(input)) };
});

let exact: ExactSlots;
let python: ExactSlots;

beforeAll(async () => {
	exact = await exactOf('rust');
}, FULL_PIPELINE_TIMEOUT);

beforeAll(async () => {
	python = await exactOf('python');
}, FULL_PIPELINE_TIMEOUT);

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
	const made = generate({ grammar, outputDir: `${tmpdir()}/semmetree-portable-exact-${grammar}/src` }).then((generated) => {
		if (generated.portableMap === undefined) throw new Error(`${grammar} has no portable map`);
		return generated.portableMap.exact;
	});
	exacts.set(grammar, made);
	return made;
};

describe('exactSetsOf', () => {
	it('keeps the paths a slot holds uncollapsed, where the role they share would admit the whole namespace', () => {
		expect(setAt('attribute', 'path').kinds).toEqual(['identifier.qualified', 'identifier.simple']);
	});

	it('keeps a kind whose modifier its arm builds out of raw, and puts one whose modifier no arm builds in the per-kind group', () => {
		expect(setAt('type.expression.collection.list.sized', 'length').raw.map((arm) => arm.kind)).not.toContain('char_literal_plain');
		expect(rawGroupOf(['modifiers'])).toBe('kind');
	});

	it('gives no preset reason to a preset its read entry pins: a visibility, an operator', () => {
		expect(setAt('file', 'statements').raw.map((arm) => arm.kind)).not.toContain('enum_item');
		const input = mapInputs.get('rust')!;
		expect((input.routes.readEntries.get('binary_expression') ?? []).some((entry) => input.presetCarried.has(entry))).toBe(false);
		expect(setAt('argument', 'value').raw.map((arm) => arm.kind)).not.toContain('binary_expression');
	});

	it("gives no preset reason to a string's delimiters, which its claim spells", () => {
		expect(reasonsAt(exact, 'argument', 'value', 'string_literal')).not.toContain('preset');
	});

	it('keeps a kind its nullary builder builds whole out of raw: the bare range reads as its path and builds back', () => {
		expect(setAt('argument', 'value').raw.map((arm) => arm.kind)).not.toContain('range_expression_unbounded');
	});

	it('makes a kind raw as unread where a node its routes pass can hold what no slot takes, and leaves it out where a claim takes that node whole', () => {
		expect(reasonsAt(exact, 'argument', 'value', 'string_literal')).toEqual(['unread']);
		expect(setAt('argument', 'value').raw.map((arm) => arm.kind)).not.toContain('call_expression');
	});

	it('keeps a kind out of raw when the text it reads is always there: a metavariable reads its name as its $value', () => {
		expect(setAt('argument', 'value').raw.map((arm) => arm.kind)).not.toContain('metavariable');
	});

	it("gives a raw arm the preset reason where the build picks a form the read doesn't record", () => {
		const input = mapInputs.get('rust')!;
		const [path, slot, kind] = [...exact].flatMap(([path, at]) => [...at].flatMap(([slot, set]) => set.raw.map((arm) => [path, slot, arm.kind] as const))).find(([at, name, held]) => !reasonsAt(exact, at, name, held).includes('preset') && input.routes.readEntries.has(held))!;
		expect(reasonsAt(exact, path, slot, kind)).not.toContain('preset');
		const { slots: carried } = exactSetsOf({ ...input, presetCarried: new Set(input.routes.readEntries.get(kind)) });
		expect(reasonsAt(carried, path, slot, kind)).toContain('preset');
	}, 30_000);

	it("narrows a slot to the kinds its claim's tests guarantee: a constant's name is the identifier its claim tests, where a variable's from the same field holds patterns too", () => {
		expect(setIn(python, 'declaration.constant', 'name').kinds).toEqual(['identifier.simple']);
		expect(setIn(python, 'declaration.variable', 'name').kinds).toContain('pattern.expression.collection.tuple');
	});

	it("keeps a capture to the kinds it names where the claim's test finds another kind in the same list: a native method's annotations", async () => {
		const java = await exactOf('java');
		expect(setIn(java, 'declaration.member.method.signature.extern', 'attributes').kinds).toEqual(['attribute']);
	}, FULL_PIPELINE_TIMEOUT);

	it("takes no route its claim's own tests rule out on the way: a member call's callee is a member, a qualified call's a qualified name", () => {
		expect(setAt('expression.call.member', 'callee').kinds).toEqual(['expression.member']);
		expect(setAt('expression.call.qualified', 'callee').kinds).toEqual(['identifier.qualified']);
	});

	it("leaves out of a base path's slot what a refinement takes several steps down: a plain call's callee is neither, with type arguments or without", () => {
		const callees = setAt('expression.call', 'callee').kinds;
		expect(callees).toContain('identifier.simple');
		expect(callees).not.toContain('expression.member');
		expect(callees).not.toContain('identifier.qualified');
	});

	it("leaves out of a base path's slot an entry that never reads there: a plain struct's fields are named ones, a parameter's name is no receiver", () => {
		const readersOf = (path: string): readonly string[] => setAt(path, 'fields').readers['declaration.member.field'] ?? [];
		expect(readersOf('declaration.type.struct')).toEqual(['field_declaration']);
		expect(readersOf('declaration.type.struct.tuple')).toEqual(['attributed_ordered_field']);
		expect(setAt('declaration.parameter', 'name').texts).not.toContain('self');
	});

	it("gives an enum member the fields of its own form, and none to the plain one", () => {
		const fieldsOf = (path: string): readonly string[] => setAt(path, 'fields').kinds;
		expect(fieldsOf('declaration.member.enum_member.struct')).toEqual(fieldsOf('declaration.type.struct'));
		expect(fieldsOf('declaration.member.enum_member.tuple')).toEqual(fieldsOf('declaration.type.struct.tuple'));
		expect(fieldsOf('declaration.member.enum_member')).toEqual([]);
	});

	it("leaves out of a base path's slot what its refinement's selector on that slot takes: a pattern-named declarator reads as declaration.variable.pattern", async () => {
		const typescript = await exactOf('typescript');
		expect(setIn(typescript, 'declaration.variable', 'name').kinds).toEqual(['identifier.simple']);
		expect(setIn(typescript, 'declaration.variable.pattern', 'name').kinds).toEqual(['pattern.expression.collection.list', 'pattern.expression.collection.object']);
	}, FULL_PIPELINE_TIMEOUT);

	it('puts a raw arm whose reasons are all decided per value in the per-value group', () => {
		expect(rawGroupOf(['preset', 'scalar'])).toBe('value');
		expect(rawGroupOf(['opaque', 'unread'])).toBe('kind');
	});
});

describe('exactSetsOf, python', () => {
	let python: ExactSlots;

	beforeAll(async () => {
		python = await exactOf('python');
	}, FULL_PIPELINE_TIMEOUT);

	it("gives no preset reason to a name its read entry tests with eq: __init__ reads as a constructor", () => {
		expect(setIn(python, 'statement.block', 'statements').raw.map((arm) => arm.kind)).not.toContain('method_declaration');
	});

	it("gives no preset reason to a string's delimiters, which its claim spells", () => {
		expect(reasonsAt(python, 'argument.named', 'value', 'string')).not.toContain('preset');
	});

	it("takes a slot's set from its read routes where no claim's level declares the slot: a constant's value", () => {
		const set = setIn(python, 'declaration.constant', 'value');
		expect(set.unmapped).toEqual([]);
		expect(set.kinds).toContain('declaration.variable');
	});

	it("holds in a slot the paths a kind reads as only inside the container the slot reaches it through: a class's decorated methods", () => {
		const members = setIn(python, 'declaration.type.class', 'members').kinds;
		expect(members).toEqual(expect.arrayContaining(['declaration.member.accessor.getter', 'declaration.member.accessor.setter', 'declaration.member.method.class', 'declaration.member.method.static']));
		const statements = setIn(python, 'declaration.function', 'statements').kinds;
		expect(statements.filter((path) => path.startsWith('declaration.member.'))).toEqual([]);
	});

	it("counts nothing unread that the claims rule out or that tells no text: an index list with one item, an empty suite, a delegate's own yield", () => {
		const statements = setIn(python, 'statement.block', 'statements').raw.map((arm) => arm.kind);
		for (const kind of ['if_statement', 'function_definition']) expect(statements).not.toContain(kind);
		const values = setIn(python, 'argument.named', 'value').raw.map((arm) => arm.kind);
		for (const kind of ['subscript', 'yield']) expect(values).not.toContain(kind);
	});

	it("narrows a slot to the kind its claim's pattern pins: a constant's name is an identifier", () => {
		expect(setIn(python, 'declaration.constant', 'name').kinds).toEqual(['identifier.simple']);
	});
});

describe('exactSetsOf, typescript', () => {
	let typescript: ExactSlots;

	beforeAll(async () => {
		typescript = await exactOf('typescript');
	}, FULL_PIPELINE_TIMEOUT);

	it('gives no preset reason to a keyword its read entry pins: let or const, export default', () => {
		const kinds = setIn(typescript, 'clause.case.switch', 'statements').raw.map((arm) => arm.kind);
		expect(kinds).not.toContain('lexical_declaration');
		expect(kinds).not.toContain('exported_declaration_default');
	});

	it('never makes an arrow function raw, since its parameters hold no receiver, though a function takes the same kind of list with one', () => {
		const kinds = setIn(typescript, 'declaration.variable', 'value').raw.map((arm) => arm.kind);
		expect(kinds).not.toContain('arrow_function');
	});

	it('puts an unclaimed kind in unmapped and never in raw', () => {
		const set = setIn(typescript, 'type.expression.unary.typeof', 'expression');
		expect(set.unmapped).toContain('typescript:type_query_subscript_expression');
		expect(set.raw.map((arm) => arm.kind)).not.toContain('type_query_subscript_expression');
	});

	it("leaves a private name unmapped where no seat reads it by its content: beside in, where a member's name is one", () => {
		const PRIVATE = 'typescript:private_property_identifier';
		expect(setIn(typescript, 'expression.binary.membership.in', 'left').unmapped).toContain(PRIVATE);
		expect(setIn(typescript, 'expression.member', 'property').unmapped).toEqual([]);
		expect(setIn(typescript, 'expression.member', 'property').kinds).toContain('identifier.simple');
	});

	it('reads an alias that only relaxes the identifier it holds as that identifier, while a kind with a slot no claim reads stays raw', () => {
		expect(setIn(typescript, 'identifier.qualified', 'name').raw).toEqual([]);
		expect(setIn(typescript, 'statement.labeled', 'label').raw).toEqual([]);
		expect(reasonsAt(typescript, 'declaration.function', 'returnType', 'mapped_type')).toEqual(['unread']);
	});
});

interface PinnedLiteral {
	readonly slot: string;
	readonly text: string;
}

const pinnedBy = (entry: ReadEntry): readonly PinnedLiteral[] => {
	const { pins, children } = guardedOf(entry);
	return [
		...pins.map(({ slot, text }) => ({ slot, text })),
		...children.flatMap((child) => {
			const slot = child.subject.down.at(-1)?.field;
			return 'text' in child && child.subject.up === 0 && slot != null ? [{ slot, text: child.text }] : [];
		})
	];
};

function takenPins({ routes, modifiers }: Pick<PortableMapInput, 'routes' | 'modifiers'>, slots: ExactSlots): { readonly asked: number; readonly taken: readonly string[] } {
	let asked = 0;
	const taken = new Set<string>();
	for (const [kind, entries] of routes.readEntries)
		for (const base of entries) {
			const own = pinnedBy(base);
			for (const refinement of entries.filter(({ vocab, refines }) => vocab !== base.vocab && refines.includes(base.vocab)))
				for (const { slot, text } of pinnedBy(refinement)) {
					if (own.some((pin) => pin.slot === slot && pin.text === text)) continue;
					asked++;
					const at = base.slots.filter((route) => route.path?.at(-1)?.slot === slot);
					const held = at.some((route) => (route.route === 'presence' ? route.token === text : slots.get(base.vocab)?.get(route.name)?.texts.includes(text) === true));
					if (held || modifiers.get(base.vocab)?.includes(text) === true) taken.add(`${kind}: ${base.vocab} takes ${slot} ${text}, which ${refinement.vocab} pins`);
				}
		}
	return { asked, taken: [...taken] };
}

describe("a base path leaves out each literal one of its refinements pins", () => {
	it.each(['go', 'java', 'python', 'rust', 'typescript'])('%s', { timeout: FULL_PIPELINE_TIMEOUT }, async (grammar) => {
		const slots = await exactOf(grammar);
		const { asked, taken } = takenPins(mapInputs.get(grammar)!, slots);
		expect(asked).toBeGreaterThan(20);
		expect(taken).toEqual([]);
	});

	it('names a base path that takes one, as a slot or as a modifier', async () => {
		const slots = await exactOf('typescript');
		const input = mapInputs.get('typescript')!;
		const path = 'declaration.member.method';
		const modifiers = new Map([...input.modifiers, [path, ['static']]]);
		expect(takenPins({ routes: input.routes, modifiers }, slots).taken).toContain(`method_definition_plain: ${path} takes static static, which ${path}.static pins`);
		const [kind, entries] = [...input.routes.readEntries].find(([, list]) => list.some(({ vocab }) => vocab === path && list.length > 1))!;
		const base = entries.find(({ vocab }) => vocab === path)!;
		const name = base.slots.find((route) => route.name === 'name')!;
		const holding = { ...base, slots: [{ ...name, name: 'operator', path: [{ owner: kind, slot: 'static' }] }] };
		const readEntries = new Map([[kind, entries.map((entry) => (entry === base ? holding : entry))]]);
		const operator = { ...setIn(slots, path, name.name), texts: ['static'] };
		const taken = takenPins({ routes: { ...input.routes, readEntries }, modifiers: new Map() }, new Map([[path, new Map([['operator', operator]])]])).taken;
		expect(taken).toContain(`${kind}: ${path} takes static static, which ${path}.static pins`);
	}, FULL_PIPELINE_TIMEOUT);
});
