import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { allGrammars } from '@semmetree/codegen/grammars';
import { requireGrammarModule } from '../src/grammar-internals.ts';
import { readRust } from '../src/rust-source.ts';
import { readNodeModelFile } from '../src/validate/common.ts';
import { slotTableOf, type SlotRow, type SlotTable } from '@semmetree/model/slot-rows';

type Cardinality = 'one' | 'optional' | 'list' | 'list of one or more' | 'keyword' | 'counted keyword';

/** What the grammar model says of a slot. Its number is its place in its kind's list. */
interface SlotFacts {
	readonly storageKey: string;
	readonly accessor: string;
	/** The keyword whose presence the slot holds. */
	readonly keyword: string | undefined;
	/** The kinds a parsed keyword of the slot can have: those that spell it, and the one the grammar names there. */
	readonly keywordKinds: readonly number[];
	readonly cardinality: Cardinality;
	/** Whether an option gives the slot a default, so that a node may leave it out where the grammar requires it. */
	readonly defaulted: boolean;
	readonly blank: boolean;
	/** Each text the slot takes, with the member its accessor reads for it. */
	readonly members: readonly (readonly [text: string, member: string])[];
}

interface Model {
	readonly slots: ReadonlyMap<number, readonly SlotFacts[]>;
	readonly textOf: ReadonlyMap<number, string>;
}

/** What a field of a Rust node struct says of its slot. */
interface RustSlot extends Pick<SlotFacts, 'storageKey' | 'keywordKinds' | 'cardinality'> {
	readonly number: number;
}

interface RustSlots {
	readonly slots: ReadonlyMap<number, readonly RustSlot[]>;
	/** The kind whose struct holds the nodes that show as another kind, by that other kind. */
	readonly shownBy: ReadonlyMap<number, number>;
	/** Every kind a variant shows a node as. */
	readonly shown: ReadonlySet<number>;
	/** The parser's name of each kind, which is the text of a fixed token. */
	readonly symbolOf: ReadonlyMap<number, string>;
}

interface ModelValue {
	readonly kind: string;
	readonly value?: string;
	readonly parseKind?: string;
	readonly canonical?: string;
}

interface ModelSlot {
	readonly name: string;
	readonly propertyName: string;
	readonly required: boolean;
	readonly multiple: boolean;
	readonly nonEmpty: boolean;
	readonly values: readonly ModelValue[];
	readonly storageInfo: string;
	readonly registered?: boolean;
	readonly blank?: boolean;
}

interface ModelNode {
	readonly kind: string;
	readonly kindId?: number;
	readonly text?: string;
	readonly standsBesideSource?: true;
	readonly slots?: readonly ModelSlot[];
}

const rustSource = (grammar: string, file: string): string => readFileSync(new URL(`../../../rust/crates/semmetree-${grammar}/src/render/${file}`, import.meta.url), 'utf8');

function cardinalityOf({ storageInfo, multiple, nonEmpty, required }: ModelSlot): Cardinality {
	if (storageInfo === 'boolean') return 'keyword';
	if (storageInfo === 'count') return 'counted keyword';
	if (multiple) return nonEmpty ? 'list of one or more' : 'list';
	return required ? 'one' : 'optional';
}

function modelOf(nodes: readonly ModelNode[]): Model {
	const byKind = new Map(nodes.map((node) => [node.kind, node]));
	const textOf = new Map(nodes.flatMap(({ kindId, text }) => (kindId === undefined || text === undefined ? [] : [[kindId, text] as const])));
	const factsOf = (slot: ModelSlot): SlotFacts => {
		const cardinality = cardinalityOf(slot);
		const [held] = cardinality === 'keyword' || cardinality === 'counted keyword' ? slot.values : [];
		const named = byKind.get(held?.parseKind ?? '');
		const keyword = held?.value ?? named?.text;
		const spelling = keyword === undefined || named === undefined ? [] : [...textOf].flatMap(([kind, text]) => (text === keyword ? [kind] : []));
		return {
			storageKey: `_${slot.name}`,
			accessor: slot.propertyName,
			keyword,
			keywordKinds: [...new Set([...spelling, ...(named?.kindId === undefined ? [] : [named.kindId])])],
			cardinality,
			defaulted: slot.registered === true,
			blank: slot.blank === true,
			members: slot.values.flatMap(({ value, canonical }) => (value === undefined ? [] : [[value, canonical ?? value] as const]))
		};
	};
	return { textOf, slots: new Map(nodes.flatMap(({ kindId, standsBesideSource, slots = [] }) => (kindId === undefined || standsBesideSource === true || slots.length === 0 ? [] : [[kindId, slots.map(factsOf)] as const]))) };
}

const CARDINALITY_OF_TYPE: Readonly<Record<string, Cardinality>> = { bool: 'keyword', u32: 'counted keyword', Vec: 'list', NonEmptyVec: 'list of one or more', Option: 'optional' };

async function rustSlotsOf(source: string, kindIds: string): Promise<RustSlots> {
	const idOf = new Map([...kindIds.matchAll(/^pub const (\w+): KindId = KindId\((\d+)\);/gm)].map(([, name, id]) => [name!, Number(id)]));
	const kindsIn = (text: string): readonly number[] => [...text.matchAll(/\bkind::(\w+)/g)].map(([, name]) => idOf.get(name!)!);
	const slots = new Map<number, readonly RustSlot[]>();
	const shownBy = new Map<number, number>();
	await readRust(source, (statements, ids) => {
		let attribute = '';
		for (const statement of statements) {
			if (typeof statement !== 'object') continue;
			if (statement.$type === ids.AttributeItem) {
				if (String(statement).startsWith('#[node(kind = ')) attribute = String(statement);
				continue;
			}
			if (statement.$type === ids.StructItemNamed && attribute !== '') {
				const [kind] = kindsIn(attribute);
				for (const shown of kindsIn(/\bdisplays = \[([^\]]*)\]/.exec(attribute)?.[1] ?? '')) shownBy.set(shown, kind!);
				const fields = [...statement.body()].map(String).flatMap((field): readonly RustSlot[] => {
					const [, storageKey] = /#\[wire\(key = "(_\w+)"\)\]/.exec(field) ?? [];
					const [, args] = /#\[slot(?:\((.*)\))?\]/.exec(field) ?? [undefined, undefined];
					if (storageKey === undefined || !field.includes('#[slot')) return [];
					const type = /^pub (?:r#)?\w+: (?:::semmetree_core::)?(\w+)/m.exec(field)![1]!;
					const presence = /\bpresence = (.*?)(?:, word|$)/.exec(args ?? '')?.[1] ?? '';
					return [{ storageKey, number: Number(/\bnumber = (\d+)/.exec(args ?? '')?.[1]), keywordKinds: kindsIn(presence), cardinality: CARDINALITY_OF_TYPE[type] ?? 'one' }];
				});
				slots.set(kind!, fields);
			}
			attribute = '';
		}
	});
	const symbolOf = new Map([...kindIds.matchAll(/^\s*(\d+) => ("(?:[^"\\]|\\.)*")/gm)].map(([, id, name]) => [Number(id), JSON.parse(name!.replace(/\\u\{(\w+)\}/g, (_, hex: string) => `\\u${hex.padStart(4, '0')}`)) as string]));
	return { slots, shownBy, symbolOf, shown: new Set([...source.matchAll(/\bdisplay\(([^)]*)\)/g)].flatMap(([, kinds]) => kindsIn(kinds!))) };
}

/** Each fact on which a provider and the model disagree, by kind, slot and fact. */
function disagreements({ slots, textOf }: Model, javascript: SlotTable, rust: RustSlots, nameOf: (kind: number) => string): readonly string[] {
	const found: string[] = [];
	for (const kind of new Set([...slots.keys(), ...Object.keys(javascript).map(Number), ...rust.slots.keys()])) {
		const compare = (provider: string, slot: string, fact: string, expected: unknown, actual: unknown): void => {
			const [wanted, given] = [JSON.stringify(expected), JSON.stringify(actual)];
			if (wanted !== given) found.push(`${nameOf(kind)}${slot}: ${fact} is ${wanted} in the model and ${given} in ${provider}`);
		};
		const holder = rust.shownBy.get(kind) ?? kind;
		const facts = slots.get(kind) ?? slots.get(holder) ?? [];
		const numbered = facts.map(({ storageKey }, number) => `${number} ${storageKey}`);
		const rows: readonly SlotRow[] = javascript[kind] ?? [];
		const fields = rust.slots.get(holder);
		compare('JavaScript', '', 'the number of each slot', numbered, [...rows].sort(([, a], [, b]) => a - b).map(([, number, , storageKey]) => `${number} ${storageKey}`));
		if (fields !== undefined) compare('Rust', '', 'the number of each slot', numbered, [...fields].sort((a, b) => a.number - b.number).map(({ storageKey, number }) => `${number} ${storageKey}`));
		else if (rust.shown.has(kind)) found.push(`${nameOf(kind)}: Rust shows a node as this kind and has no struct for its slots`);
		for (const { storageKey, accessor, keyword, keywordKinds, cardinality, defaulted, blank } of facts) {
			const row = rows.find(([, , , key]) => key === storageKey);
			const field = fields?.find((candidate) => candidate.storageKey === storageKey);
			if (row !== undefined) {
				const [read, , spelled, , keywordKind, readsBlank] = row;
				compare('JavaScript', `.${storageKey}`, 'the accessor', accessor, read);
				compare('JavaScript', `.${storageKey}`, 'the keyword', keyword, spelled ?? undefined);
				compare('JavaScript', `.${storageKey}`, 'whether a blank arm reads as null', blank, readsBlank === true);
				if (keywordKind === undefined) compare('JavaScript', `.${storageKey}`, 'the kinds of the keyword', keywordKinds, []);
				else compare('JavaScript', `.${storageKey}`, `the text of the keyword's kind ${keywordKind}`, textOf.get(keywordKind), spelled ?? undefined);
			}
			if (field !== undefined) {
				compare('Rust', `.${storageKey}`, 'the cardinality', cardinality, defaulted && cardinality === 'one' && field.cardinality === 'optional' ? 'one' : field.cardinality);
				compare('Rust', `.${storageKey}`, 'whether it holds a keyword of a kind', keywordKinds.length > 0, field.keywordKinds.length > 0);
				for (const read of field.keywordKinds) if (!keywordKinds.includes(read) && rust.symbolOf.get(read) !== keyword) found.push(`${nameOf(kind)}.${storageKey}: Rust reads kind ${read} as the keyword, which is ${JSON.stringify(rust.symbolOf.get(read))}`);
				if (row?.[4] !== undefined && !field.keywordKinds.includes(row[4])) found.push(`${nameOf(kind)}.${storageKey}: the keyword's kind is ${row[4]} in JavaScript, and Rust reads ${JSON.stringify(field.keywordKinds)}`);
			}
		}
	}
	return found;
}

const factsOf = async (grammar: string) => {
	const { nodes } = JSON.parse(readNodeModelFile(grammar)!) as { readonly nodes: readonly ModelNode[] };
	const slots = await requireGrammarModule(grammar, 'slots.ts');
	const names = new Map(nodes.map(({ kind, kindId }) => [kindId, kind]));
	return { model: modelOf(nodes), javascript: slotTableOf(slots), slots, nameOf: (kind: number) => names.get(kind) ?? `kind ${kind}` };
};

describe.each(allGrammars())('the slot facts of %s', (grammar) => {
	it('are the same in the model, the generated slot functions and the Rust node structs', async () => {
		const { model, javascript, nameOf } = await factsOf(grammar);
		const rust = await rustSlotsOf(rustSource(grammar, 'node.rs'), rustSource(grammar, 'kind_ids.rs'));
		expect(rust.slots.size).toBeGreaterThan(0);
		expect(disagreements(model, javascript, rust, nameOf)).toEqual([]);
	});

	it('read each text of a slot as the member the model gives for it', async () => {
		const { model, slots, nameOf } = await factsOf(grammar);
		const read = (member: (kind: number, slot: number, text: string, member: string) => string): readonly string[] =>
			[...model.slots].flatMap(([kind, facts]) => facts.flatMap(({ accessor, members }, slot) => members.map(([text, given]) => `${nameOf(kind)}.${accessor}: ${text} is ${member(kind, slot, text, given)}`)));
		expect(read((kind, slot, text) => slots.slotMember(kind, slot, text))).toEqual(read((_kind, _slot, _text, member) => member));
	});

	it('name each slot by its accessor alone, and no other name', async () => {
		const { javascript, slots } = await factsOf(grammar);
		const rows = Object.entries(javascript).flatMap(([kind, held]) => held.map((row) => [Number(kind), row] as const));
		for (const [kind, [accessor, slot, , key]] of rows) expect([slots.slotNamed(kind, accessor), slots.slotNamed(kind, key), slots.slotKey(kind, slot)]).toEqual([slot, undefined, key]);
		const names = new Set(rows.map(([, [accessor]]) => accessor));
		expect(new Set(slots.slotNames())).toEqual(names);
		expect([...names, 'toString', ''].filter((name) => !slots.isSlotName(name))).toEqual(['toString', '']);
	});
});

describe('a slot fact that no longer matches the model', async () => {
	const { model, javascript, nameOf } = await factsOf('python');
	const kindIds = rustSource('python', 'kind_ids.rs');
	const structOf = (name: string): string => new RegExp(`^#\\[node\\([^\\n]*\\n(?:#[^\\n]*\\n)*pub struct ${name} \\{[\\s\\S]*?\\n\\}\\n`, 'm').exec(rustSource('python', 'node.rs'))![0];
	const source = ['FunctionDefinitionNode', 'ImportPrefixNode', 'DecoratedDefinitionNode'].map(structOf).join('\n');
	const kindOf = new Map([...model.slots.keys()].map((kind) => [nameOf(kind), kind]));
	const [FUNCTION, PREFIX, DECORATED] = ['function_definition', 'import_prefix', 'decorated_definition'].map((name) => kindOf.get(name)!) as [number, number, number];
	const only = <T>(from: ReadonlyMap<number, T>): ReadonlyMap<number, T> => new Map([FUNCTION, PREFIX, DECORATED].map((kind) => [kind, from.get(kind)!]));
	const held: Model = { ...model, slots: only(model.slots) };
	const rows = Object.fromEntries(only(new Map(Object.entries(javascript).map(([kind, row]) => [Number(kind), row]))));
	const found = async (table: SlotTable, rust: string): Promise<readonly string[]> => {
		const read = await rustSlotsOf(rust, kindIds);
		return disagreements(held, table, { ...read, shownBy: new Map() }, nameOf);
	};
	const changing = (kind: number, accessor: string, place: number, value: unknown): SlotTable => ({
		...rows,
		[kind]: rows[kind]!.map((row) => (row[0] === accessor ? (row.with(place, value as never) as unknown as SlotRow) : row))
	});

	it('is not reported while nothing is changed', async () => {
		expect(await found(rows, source)).toEqual([]);
	});

	it.each([
		['number', 1, 7, /^function_definition: the number of each slot is .*"0 _async".* and .*"7 _async".* in JavaScript$/],
		['accessor', 0, 'isAsync', /^function_definition\._async: the accessor is "async" in the model and "isAsync" in JavaScript$/],
		['keyword', 2, 'await', /^function_definition\._async: the keyword is "async" in the model and "await" in JavaScript$/],
		['storage key', 3, '_asynchronous', /^function_definition: the number of each slot is .*"0 _async".* and .*"0 _asynchronous".* in JavaScript$/],
		["keyword's kind", 4, 8, /^function_definition\._async: the text of the keyword's kind 8 is "\*" in the model and "async" in JavaScript$/]
	] as const)("is reported when the JavaScript table's %s is another", async (_, place, value, report) => {
		expect(await found(changing(FUNCTION, 'async', place, value), source)).toContainEqual(expect.stringMatching(report));
	});

	it.each([
		['a number', 'number = 0, field = field::ASYNC', 'number = 7, field = field::ASYNC', /^function_definition: the number of each slot is .*"0 _async".* and .*"7 _async".* in Rust$/],
		['a storage key', '"_async"', '"_asynchronous"', /^function_definition: the number of each slot is .* and .*"0 _asynchronous".* in Rust$/],
		["a keyword's kind", 'presence = kind::ASYNC_KEYWORD', 'presence = kind::STAR', /^function_definition\._async: Rust reads kind 8 as the keyword, which is "\*"$/],
		['a keyword read as a node', 'pub async_: bool', 'pub async_: Option<Node>', /^function_definition\._async: the cardinality is "keyword" in the model and "optional" in Rust$/],
		['a count read as a flag', 'pub dot: u32', 'pub dot: bool', /^import_prefix\._dot: the cardinality is "counted keyword" in the model and "keyword" in Rust$/],
		['a list that may be empty', '::semmetree_core::NonEmptyVec<', 'Vec<', /^decorated_definition\._decorators: the cardinality is "list of one or more" in the model and "list" in Rust$/]
	] as const)('is reported when the Rust struct has another: %s', async (_, from, to, report) => {
		const changed = source.replace(from, to);
		expect(changed).not.toBe(source);
		expect(await found(rows, changed)).toContainEqual(expect.stringMatching(report));
	});

	it('is not reported when two fields change places, since each states its number', async () => {
		const swapped = source.replace(/(    #\[wire\(key = "_async"\)\]\n.*\n.*\n)(    #\[wire\(key = "_name"\)\]\n.*\n.*\n)/, '$2$1');
		expect(swapped).not.toBe(source);
		expect(await found(rows, swapped)).toEqual([]);
	});

	it('is reported when the JavaScript table has no row for a kind', async () => {
		const { [FUNCTION]: _, ...others } = rows;
		expect(await found(others, source)).toEqual([expect.stringMatching(/^function_definition: the number of each slot is .* in the model and \[\] in JavaScript$/)]);
	});

	it('is reported when the JavaScript table has a slot twice', async () => {
		const table = { ...rows, [PREFIX]: [...rows[PREFIX]!, ...rows[PREFIX]!] };
		expect(await found(table, source)).toEqual(['import_prefix: the number of each slot is ["0 _dot"] in the model and ["0 _dot","0 _dot"] in JavaScript']);
	});

	it("is reported when a Rust struct marks none of its kind's slots", async () => {
		const unmarked = source.replace(/ +#\[slot\(number = 0, presence = kind::DOT.*\n/, '');
		expect(unmarked).not.toBe(source);
		expect(await found(rows, unmarked)).toEqual(['import_prefix: the number of each slot is ["0 _dot"] in the model and [] in Rust']);
	});

	it('is reported when Rust shows a node as a kind it has no struct for', async () => {
		const [, ...others] = source.split(/(?=^#\[node\()/m);
		const shown = `${others.join('')}pub enum Choice {\n    #[kind(kind::STAR, display(kind::FUNCTION_DEFINITION))]\n    A(Box<ANode>),\n}\n`;
		expect(await found(rows, shown)).toEqual(['function_definition: Rust shows a node as this kind and has no struct for its slots']);
	});
});
