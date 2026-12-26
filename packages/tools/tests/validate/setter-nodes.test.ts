import { createEngine } from '@sittir/common';
import { describe, expect, it } from 'vitest';
import { loadCorpusEntries } from '../../src/validate/common.ts';
import { calleeOf, GRAMMARS, isNode, outcomeOf, refusals, slotsBeside, slotsOf, typedSlot, type Builder, type Call, type Node, type Root } from './typed-calls.ts';

interface Slot {
	readonly holder: string;
	readonly key: string;
	readonly build: Builder;
	readonly given: Readonly<Record<string, unknown>>;
	readonly beside: readonly string[];
	readonly base: Node;
}

interface Corpus {
	readonly names: ReadonlyMap<number, string>;
	readonly slots: readonly Slot[];
	readonly inputs: ReadonlyMap<string, Node | number>;
}

interface Engine {
	readonly build: unknown;
	readonly kinds: unknown;
	readonly parse: (source: string) => unknown;
}

function buildsFrom(build: Builder, configs: readonly Readonly<Record<string, unknown>>[]): Node | undefined {
	for (const config of configs) {
		try {
			return build(config) as Node;
		} catch {
			continue;
		}
	}
	return undefined;
}

/** `filled` without what the kind's config has no key for: a list's separator is read from the node, and given in the list's options. */
function configKeysAmong(build: Builder, filled: ReturnType<typeof slotsOf>): ReturnType<typeof slotsOf> {
	const refused = /undeclared config key '([^']+)'/.exec(outcomeOf(() => build(Object.fromEntries(filled))))?.[1];
	return refused === undefined ? filled : configKeysAmong(build, filled.filter(([key]) => key !== refused));
}

/** Every slot the grammar's corpus fills, with one node of every kind and every kind id a slot stores there. */
function corpusOf(grammar: string, engine: Engine): Corpus {
	const names = new Map(Object.entries(engine.kinds as Record<string, unknown>).flatMap(([name, kind]) => (typeof kind === 'number' ? [[kind, name] as const] : [])));
	const builders = engine.build as Record<string, Builder | undefined>;
	const slots = new Map<string, Slot>();
	const inputs = new Map<string, Node | number>();
	for (const { source } of loadCorpusEntries(grammar)) {
		const root = engine.parse(source) as Root;
		for (const node of [root, ...root.$query().$descendants]) {
			const holder = names.get(node.$type);
			if (holder === undefined) continue;
			if (!inputs.has(holder)) inputs.set(holder, node);
			const filled = slotsOf(node);
			for (const value of filled.flatMap(([, held]) => held)) {
				const word = typeof value === 'number' ? names.get(value) : undefined;
				if (word !== undefined) inputs.set(`#${word}`, value as number);
			}
			const build = builders[calleeOf(holder)];
			if (typeof build !== 'function') continue;
			const config = configKeysAmong(build, filled);
			for (const [key, own] of config) {
				if (slots.has(`${holder}.${key}`)) continue;
				const beside = slotsBeside(config, key).filter(([other]) => other !== key);
				const given = Object.fromEntries(beside);
				const base = buildsFrom(build, [given, { ...given, [key]: own }]);
				if (typeof base?.$with?.[key] === 'function') slots.set(`${holder}.${key}`, { holder, key, build, given, beside: beside.map(([other]) => other), base });
			}
		}
	}
	return { names, slots: [...slots.values()], inputs };
}

/** What a node writes, without its spacing and without a separator before a closing delimiter: a setter keeps the separator its list already ends with. */
const writes = (print: () => unknown): string => {
	const outcome = outcomeOf(print);
	return outcome.startsWith('throws: ') ? 'throws' : outcome.replace(/[,;](?=[\])}>{]|$)/g, '');
};

interface Given {
	readonly slot: Slot;
	readonly input: string;
	readonly form: 'alone' | 'in an array';
	readonly built: string;
	readonly set: string;
	readonly held: string;
	readonly numbered: boolean;
	readonly isList: boolean;
}

/** Calls whose types take a token's own kind id where the slot stores the word's kind: the setter stores the token's id, the builder refuses it. */
const TOKEN_IDS_TAKEN: { readonly [Grammar in (typeof GRAMMARS)[number]]?: readonly string[] } = { python: ['ImportFromStatement.content given #Star alone'] };

/** Slots a node has only beside another one, which its config names too: a node's type has the setter once it says that the other slot is filled. */
const BESIDE_ANOTHER: { readonly [Grammar in (typeof GRAMMARS)[number]]?: readonly string[] } = { python: ['ExecStatement.locals'], typescript: ['CatchClause.type'], go: ['ConstSpec.type'] };

/** Whether a side took a kind id as a number: a number and a kind id look the same at run time. */
const readsAsNumber = (value: Node | number, texts: readonly string[]): boolean => typeof value === 'number' && texts.some((text) => text.includes(String(value)));

/** Every slot given every input, alone and in an array. */
function* givenIn({ slots, inputs, names }: Corpus): Generator<Given> {
	for (const slot of slots) {
		for (const [input, value] of inputs) {
			for (const form of ['alone', 'in an array'] as const) {
				const given = form === 'alone' ? value : [value];
				let node: unknown;
				const built = writes(() => (node = slot.build({ ...slot.given, [slot.key]: given })));
				const set = writes(() => (slot.base.$with![slot.key] as Builder)(given));
				const read = built === 'throws' ? undefined : (node as Record<string, (() => unknown) | undefined>)[slot.key]?.();
				const first = Array.isArray(read) ? read[0] : read;
				const isList = isNode(value) && Symbol.iterator in value;
				yield { slot, input, form, built, set, held: isNode(first) ? names.get(first.$type)! : String(first), numbered: readsAsNumber(value, [built, set]), isList };
			}
		}
	}
}

function callsOf({ slot, input, form }: Given): { readonly builder: Call; readonly setter: Call } {
	const one = input.startsWith('#') ? `kinds.${input.slice(1)}` : `null as never as T.${input}.Bound`;
	const given = form === 'alone' ? one : `[${one}]`;
	const what = `${slot.holder}.${slot.key} given ${input} ${form}`;
	const config = [...slot.beside.map((other) => typedSlot(slot.holder, other)), `${slot.key}: ${given}`].join(', ');
	return {
		builder: { what, text: `build.${calleeOf(slot.holder)}({ ${config} });`, build: () => undefined },
		setter: { what, text: `(null as never as T.${slot.holder}.Bound).$with.${slot.key}(${given});`, build: () => undefined }
	};
}

describe.each(GRAMMARS)('a node or a kind id given to a slot (%s)', (grammar) => {
	it('goes where the builder puts it, by type and at run time', async () => {
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		using engine = await createEngine(lang, { nodeStorage: 'object', verifyStructure: 'runtime' });
		const differing: Given[] = [];
		const foreignLists: Given[] = [];
		const taken = new Map<string, Given>();
		for (const given of givenIn(corpusOf(grammar, engine))) {
			const { slot, form, held, input, built, set } = given;
			const group = `${slot.holder}.${slot.key} ${form} ${held} ${input.startsWith('#')} ${given.isList}`;
			if (built !== set) {
				if (!given.numbered) differing.push(given);
			} else if (built === 'throws') {
				if (given.isList && form === 'alone') foreignLists.push(given);
			} else if (!taken.has(group)) taken.set(group, given);
		}
		const takesArrays = new Set([...taken.values()].flatMap(({ slot, form }) => (form === 'in an array' ? [slot] : [])));
		const asked = [...differing, ...taken.values(), ...foreignLists.filter(({ slot }) => takesArrays.has(slot))].map((given) => ({ given, ...callsOf(given) }));
		const refused = refusals(grammar, asked.flatMap(({ builder, setter }) => [builder, setter]));
		const typed = asked.filter(({ builder }) => !refused.has(builder));
		const buildable = new Set(typed.map(({ given: { slot } }) => slot));
		const nameOf = ({ given: { slot } }: (typeof asked)[number]): string => `${slot.holder}.${slot.key}`;
		const settable = new Set(asked.flatMap((one) => (refused.has(one.setter) ? [] : [nameOf(one)])));
		expect(typed.length).toBeGreaterThan(0);
		expect([...new Set(typed.map(nameOf))].filter((name) => !settable.has(name))).toEqual(BESIDE_ANOTHER[grammar] ?? []);
		expect(
			typed.flatMap((one) => {
				const { given: { built, set }, builder: { what }, setter } = one;
				if (refused.has(setter)) return built === 'throws' || !settable.has(nameOf(one)) ? [] : [`${what}: the builder takes it, the setter doesn't`];
				return built === set || TOKEN_IDS_TAKEN[grammar]?.includes(what) === true ? [] : [`${what}: the setter writes ${JSON.stringify(set)}, not ${JSON.stringify(built)}`];
			})
		).toEqual([]);
		expect(typed.flatMap(({ given: { built, set }, builder: { what } }) => (built !== set && TOKEN_IDS_TAKEN[grammar]?.includes(what) === true ? [what] : []))).toEqual(TOKEN_IDS_TAKEN[grammar] ?? []);
		expect(asked.filter(({ given: { slot }, builder, setter }) => refused.has(builder) && !refused.has(setter) && buildable.has(slot)).map(({ builder: { what } }) => `${what}: only the setter's types take it`)).toEqual([]);
	}, 480_000);
});
