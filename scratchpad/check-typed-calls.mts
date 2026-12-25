// One value given to one slot in every way the API has: the strict builder, the default one, and `$with.<slot>`.
//
//   check.mts agree <tree> <grammar>                 the proof: prints one line per disagreement, exits 1 if there is any
//   check.mts report <head.json> [master.json]       agree, from saved counts
//   check.mts count <tree> <grammar> <out.json>      what every call writes and whether the types take it
//   check.mts compare <master.json> <head.json>      the changed calls in three groups, each with the rule it follows
//   check.mts both <master tree> <head tree> <grammar>
//
// Slots come from the grammar's test sources: every slot they fill. Values are one node of every kind they hold and every
// kind id a slot stores, each alone, as an array's only item and, where that builds, twice in an array; plus the slot left
// out, an empty array, a text, a number and a boolean. Every call runs in both modes, and the checked ones in both storages.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

type Surface = 'strict' | 'loose' | 'setter';
interface Told { typed?: boolean; byDefault?: string; checked?: string; arena?: string }
interface Row { readonly key: string; readonly slot: string; readonly input: string; readonly form: Form; readonly told: Partial<Record<Surface, Told>>; rule?: Rule; asNumber?: boolean }
type Form = 'alone' | 'in an array' | 'twice in an array';
/** The rule of the contract that decides, and what the slot's kind then writes: `undefined` where the contract refuses the value. */
interface Rule { readonly name: string; readonly text?: string; readonly adds?: string }
interface Side { readonly commit: string; readonly grammar: string; readonly rows: readonly Row[]; readonly builders: readonly (readonly [builder: string, input: string, told: Told])[] }

const [mode, ...rest] = process.argv.slice(2);
const BATCH = 20_000;
const SURFACES = ['strict', 'loose', 'setter'] as const;
const PRELUDE = [
	"import type * as T from '@grammar';",
	"import lang from '@grammar/index';",
	"import { createEngine } from '@sittir/common';",
	'type Item<V> = V extends readonly unknown[] ? { [I in keyof V]: NonNullable<V[I]> } : NonNullable<V>;',
	'type Slot<N, K extends keyof N> = N[K] extends (...args: never[]) => infer R ? Item<NonNullable<R>> : never;',
	"const { build: loose, kinds } = await createEngine(lang, { verifyStructure: 'runtime' });",
	"const { build: strict } = await createEngine(lang, { api: 'strict', verifyStructure: 'runtime' });"
];
const log = (text: string): void => console.error(`${new Date().toISOString().slice(11, 19)} ${text}`);

/** Which of the calls the types refuse. */
function refusedAmong(tree: string, grammar: string, calls: readonly string[]): readonly boolean[] {
	const refused: boolean[] = calls.map(() => false);
	for (let from = 0; from < calls.length; from += BATCH) {
		const dir = mkdtempSync(join(tmpdir(), 'typed-calls-'));
		try {
			const at = (path: string): string[] => [join(tree, 'packages', path)];
			const paths = { '@grammar': at(`${grammar}/src/types.ts`), '@grammar/index': at(`${grammar}/src/index.ts`), '@sittir/types': at('types/src/index.ts'), '@sittir/common': at('common/src/index.ts') };
			const compilerOptions = { strict: true, noEmit: true, allowImportingTsExtensions: true, target: 'esnext', module: 'esnext', moduleResolution: 'bundler', skipLibCheck: true, types: [], paths };
			writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify({ compilerOptions, files: ['calls.ts'] }));
			writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
			writeFileSync(join(dir, 'calls.ts'), `${[...PRELUDE, ...calls.slice(from, from + BATCH)].join('\n')}\n`);
			const { stdout, status, signal } = spawnSync(process.execPath, [process.env.TSRS ?? join(tree, 'node_modules/tsrs/bin/tsrs'), '-p', dir, '--pretty', 'false'], { encoding: 'utf8', cwd: tree, maxBuffer: 1 << 29 });
			if (signal !== null || (status !== 0 && !stdout.includes('error TS'))) throw new Error(`the type check ended with ${signal ?? status}: ${stdout.slice(0, 300)}`);
			for (const [, line] of stdout.matchAll(/calls\.ts\((\d+),\d+\): error/g)) {
				const index = Number(line) - PRELUDE.length - 1;
				if (index < 0) throw new Error(`the prelude does not compile: ${stdout.slice(0, 600)}`);
				refused[from + index] = true;
			}
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
		log(`${grammar}: types of ${Math.min(from + BATCH, calls.length)} of ${calls.length} calls`);
	}
	return refused;
}

/** What a node writes, without its spacing and without a separator before a closing delimiter: a setter keeps the separator its list already ends with. */
const written = (run: () => unknown): string => {
	try {
		return String(run()).replace(/\s+/g, '').replace(/[,;](?=[\])}>{]|$)/g, '').slice(0, 400);
	} catch (error) {
		return `throws: ${(error as Error).message.replace(/\s+/g, ' ').slice(0, 110)}`;
	}
};
const builds = (text: string | undefined): text is string => text !== undefined && !text.startsWith('throws: ');

interface Seen {
	readonly kind: string;
	readonly key: string;
	readonly given: Readonly<Record<string, unknown>>;
	readonly others: readonly string[];
	readonly base: any;
	readonly build: (...input: unknown[]) => any;
}

const LEFT_OUT = Symbol('the slot left out');
const OTHER_VALUES: readonly (readonly [input: string, text: string, value: unknown])[] = [
	['nothing', '', LEFT_OUT],
	['[]', '[]', []],
	["'x'", "'x' as string", 'x'],
	['1', '1 as number', 1],
	['true', 'true as boolean', true]
];

async function tell(tree: string, grammar: string, explain: boolean): Promise<Side> {
	const { createEngine } = await import(`${tree}/packages/common/src/index.ts`);
	const { loadCorpusEntries } = await import(`${tree}/packages/tools/src/validate/common.ts`);
	const { slotsOf, slotsBeside, calleeOf } = await import(`${tree}/packages/tools/tests/validate/typed-calls.ts`);
	const lang = (await import(`${tree}/packages/${grammar}/src/index.ts`)).default;
	const explained = explain ? await rulesOf(tree, grammar) : undefined;
	const rows = new Map<string, Row>();
	const builders = new Map<string, [builder: string, input: string, told: Told]>();
	const texts: { readonly told: Told; readonly text: string }[] = [];
	const configKeys = (build: any, filled: readonly (readonly [string, unknown])[]): readonly (readonly [string, unknown])[] => {
		const refused = /undeclared config key '([^']+)'/.exec(((): string => { try { build(Object.fromEntries(filled)); return ''; } catch (error) { return (error as Error).message; } })())?.[1];
		return refused === undefined ? filled : configKeys(build, filled.filter(([key]) => key !== refused));
	};
	for (const api of ['loose', 'strict'] as const) for (const at of ['checked', 'byDefault', 'arena'] as const) {
		using e: any = await createEngine(lang, { nodeStorage: at === 'arena' ? 'arena' : 'object', verifyStructure: at === 'byDefault' ? 'compileTimeOnly' : 'runtime', ...(api === 'strict' ? { api } : {}) } as never);
		const name = new Map<number, string>(Object.entries(e.kinds).flatMap(([word, id]) => (typeof id === 'number' ? [[id, word] as const] : [])));
		const inputs = new Map<string, unknown>();
		const slots = new Map<string, Seen>();
		for (const { source } of loadCorpusEntries(grammar)) {
			const root = e.parse(source);
			for (const node of [root, ...root.$query().$descendants]) {
				const kind = name.get(node.$type);
				if (kind === undefined) continue;
				if (!inputs.has(kind)) inputs.set(kind, node);
				const filled = slotsOf(node);
				for (const held of filled.flatMap(([, value]: any) => value)) {
					const word = typeof held === 'number' ? name.get(held) : undefined;
					if (word !== undefined) inputs.set(`#${word}`, held);
				}
				const build = e.build[calleeOf(kind)];
				if (typeof build !== 'function') continue;
				const config = configKeys(build, filled);
				for (const [key, own] of config) {
					if (slots.has(`${kind}.${key}`)) continue;
					const beside = slotsBeside(config, key).filter(([other]: any) => other !== key);
					const given = Object.fromEntries(beside);
					for (const input of [given, { ...given, [key]: own }]) {
						try {
							const base = build(input);
							if (typeof base?.$with?.[key] !== 'function') continue;
							slots.set(`${kind}.${key}`, { kind, key, given, others: beside.map(([other]: any) => other), base, build });
							break;
						} catch { continue; }
					}
				}
			}
		}
		const rules = at === 'checked' && api === 'loose' ? explained?.(e, name) : undefined;
		const record = (surface: Surface, slot: Seen, input: string, form: Form, text: string, value: unknown): Row => {
			const key = `${slot.kind}.${slot.key} given ${input} ${form}`;
			let row = rows.get(key);
			if (row === undefined) rows.set(key, (row = { key, slot: `${slot.kind}.${slot.key}`, input, form, told: {} }));
			let told = row.told[surface];
			if (told === undefined) {
				row.told[surface] = told = {};
				const config = slot.others.map((other) => `${other}: null as never as Slot<T.${slot.kind}.Bound, '${other}'>`);
				if (value !== LEFT_OUT) config.push(`${slot.key}: ${text}`);
				texts.push({ told, text: surface === 'setter' ? `(null as never as T.${slot.kind}.Bound).$with.${slot.key}(${text});` : `${surface}.${calleeOf(slot.kind)}({ ${config.join(', ')} });` });
			}
			const given = value === LEFT_OUT ? [] : [value];
			told[at] = written(() => (surface === 'setter' ? slot.base.$with[slot.key](...given) : slot.build(value === LEFT_OUT ? slot.given : { ...slot.given, [slot.key]: value })));
			return row;
		};
		for (const slot of slots.values()) {
			const give = (input: string, form: Form, text: string, value: unknown): Row => {
				const row = record(api, slot, input, form, text, value);
				if (api === 'loose') record('setter', slot, input, form, text, value);
				return row;
			};
			for (const [input, value] of inputs) {
				const one = input.startsWith('#') ? `kinds.${input.slice(1)}` : `null as never as T.${input}.Bound`;
				const forms = { alone: [one, value], 'in an array': [`[${one}]`, [value]], 'twice in an array': [`[${one}, ${one}]`, [value, value]] } as const;
				let single: Row | undefined;
				for (const [form, [text, held]] of Object.entries(forms) as [Form, readonly [string, unknown]][]) {
					if (form === 'twice in an array' && !Object.values(single!.told).some(({ byDefault, checked }) => builds(checked) || builds(byDefault))) continue;
					const row = give(input, form, text, held);
					if (form === 'in an array') single = row;
					if (rules !== undefined) row.rule = rules(slot, value, form);
					if (typeof value === 'number') row.asNumber ||= Object.values(row.told).some((told) => [told.byDefault, told.checked].some((text) => builds(text) && new RegExp(`(?<!\\d)${value}(?!\\d)`).test(text)));
				}
			}
			for (const [input, text, value] of OTHER_VALUES) give(input, 'alone', text, value);
		}
		if (api === 'loose') for (const [input, value] of inputs) {
			const one = input.startsWith('#') ? `kinds.${input.slice(1)}` : `null as never as T.${input}.Bound`;
			const walk = (held: any, path: string, depth: number): void => {
				if (depth > 3 || held == null) return;
				for (const key of Object.keys(held)) {
					const next = held[key];
					const name = path === '' ? key : `${path}.${key}`;
					if (typeof next === 'function') {
						let known = builders.get(`${name} ${input}`);
						if (known === undefined) {
							builders.set(`${name} ${input}`, (known = [name, input, {}]));
							texts.push({ told: known[2], text: `loose.${name}(${one});` });
						}
						known[2][at] = written(() => next(value));
					}
					if (typeof next === 'function' || typeof next === 'object') walk(next, name, depth + 1);
				}
			};
			walk(e.build, '', 0);
		}
		log(`${grammar}: ran ${api}, ${at}; ${slots.size} slots, ${inputs.size} values`);
	}
	const refused = refusedAmong(tree, grammar, texts.map(({ text }) => text));
	for (const [index, { told }] of texts.entries()) told.typed = refused[index] === false;
	const commit = spawnSync('git', ['-C', tree, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
	return { commit, grammar, rows: [...rows.values()], builders: [...builders.values()] };
}

type Explain = (engine: any, names: ReadonlyMap<number, string>) => (slot: Seen, value: unknown, form: Form) => Rule;

/** The contract's five rules for where a node goes, asked of the builders and of the slot's shape in the model, not of the code that places nodes. */
async function rulesOf(tree: string, grammar: string): Promise<Explain> {
	const { emitReadyModel } = await import(`${tree}/packages/codegen/src/__tests__/helpers/emit-ready-model.ts`);
	const { armsOf } = await import(`${tree}/packages/codegen/src/compiler/model/from.ts`);
	const { storageNodeOf, isMultiple, isRequired } = await import(`${tree}/packages/codegen/src/compiler/model/node-map.ts`);
	const { storedIdsOf } = await import(`${tree}/packages/codegen/src/emitters/shared.ts`);
	const { calleeOf, slotsOf } = await import(`${tree}/packages/tools/tests/validate/typed-calls.ts`);
	const { nodeMap, kindEntries } = await emitReadyModel(grammar);
	const wordOf = new Map<number, string>(kindEntries.flatMap(({ id, literalText }: any) => (literalText === undefined ? [] : [[id, literalText]])));
	const byName = new Map<string, any>([...nodeMap.nodes.values()].map((node: any) => [node.typeName, node]));
	interface Held { readonly typeName: string; readonly kind: string; readonly ids: readonly number[]; readonly callee: string; readonly key?: string; readonly many: boolean; readonly beside: boolean; readonly word: boolean }
	interface Shape { readonly many: boolean; readonly ids: ReadonlySet<number>; readonly kinds: readonly Held[]; readonly byDefault?: string; readonly list?: string }
	const shapes = new Map<string, Shape | undefined>();
	const heldAt = (kind: string): Held => {
		const node = nodeMap.nodes.get(kind);
		const slots: readonly any[] = storageNodeOf(node).slots ?? [];
		const required = slots.filter((slot) => isRequired(slot));
		const content = required.length === 1 ? required[0] : slots.length === 1 ? slots[0] : undefined;
		return { typeName: node.typeName, kind, ids: storedIdsOf([kind], nodeMap, kindEntries), callee: calleeOf(node.typeName), key: content?.propertyName, many: content !== undefined && isMultiple(content), beside: slots.length > 1, word: storageNodeOf(node).foldsFixedWord === true };
	};
	const shapeOf = (holder: string, key: string): Shape | undefined => {
		const at = `${holder}.${key}`;
		if (!shapes.has(at)) {
			const node = byName.get(holder);
			const slot = node === undefined ? undefined : storageNodeOf(node).slots?.find((one: any) => one.propertyName === key);
			const arms = slot === undefined ? undefined : armsOf(slot, nodeMap);
			shapes.set(at, arms === undefined ? undefined : (() => {
				const kinds = [...new Set<string>([...arms.leafKinds, ...arms.branchKinds])].map(heldAt);
				return { many: isMultiple(slot), ids: new Set(kinds.flatMap(({ ids }) => ids)), kinds, byDefault: arms.defaultArm, list: arms.list };
			})());
		}
		return shapes.get(at);
	};
	const reached = new Map<string, ReadonlySet<number>>();
	const reachedFrom = (holder: string, key: string): ReadonlySet<number> => {
		const at = `${holder}.${key}`;
		if (!reached.has(at)) {
			const ids = new Set<number>();
			const entered = new Set<string>();
			const enter = (holder: string, key: string): void => {
				const shape = entered.has(`${holder}.${key}`) ? undefined : shapeOf(holder, key);
				entered.add(`${holder}.${key}`);
				for (const held of shape?.kinds ?? []) {
					for (const id of held.ids) ids.add(id);
					if (held.key !== undefined && !(held.word && shape!.kinds.length > 1)) enter(held.typeName, held.key);
				}
			};
			enter(holder, key);
			reached.set(at, ids);
		}
		return reached.get(at)!;
	};
	interface Taker { readonly kind: string; readonly typeName: string; readonly item?: unknown; readonly made?: any; readonly text?: string }
	const directly = (holder: string, key: string, id: number, entered: ReadonlySet<string> = new Set()): boolean => {
		const shape = entered.has(holder) ? undefined : shapeOf(holder, key);
		return shape !== undefined && !shape.many && (shape.ids.has(id) || shape.kinds.some((held) => held.key !== undefined && directly(held.typeName, held.key, id, new Set([...entered, holder]))));
	};
	/** The item of the innermost list inside `made` that holds the value; `undefined` where no list does, or where the value's own items were taken over. */
	const itemAround = (made: any, value: any): unknown => {
		const isValue = (one: any): boolean => one === value || (typeof one === 'object' && one !== null && one.$type === value?.$type && written(() => one) === written(() => value));
		const search = (node: any, item: unknown, depth: number): { readonly item: unknown } | undefined => {
			if (typeof node !== 'object' || node === null || depth > 12) return undefined;
			for (const [, held] of slotsOf(node) as readonly (readonly [string, any])[]) {
				if (isValue(held)) return { item };
				if (Array.isArray(held)) {
					for (const one of held) { const found = isValue(one) ? { item: one } : search(one, one, depth + 1); if (found !== undefined) return found; }
				} else { const found = search(held, item, depth + 1); if (found !== undefined) return found; }
			}
			return undefined;
		};
		const found = search(made, undefined, 0);
		if (found !== undefined) return found.item;
		const own = written(() => value);
		const around = (node: any, depth: number): unknown => {
			if (typeof node !== 'object' || node === null || depth > 12) return undefined;
			for (const [, held] of slotsOf(node) as readonly (readonly [string, any])[])
				for (const one of [held].flat()) {
					if (Array.isArray(held) && typeof one === 'object' && written(() => one).includes(own)) return written(() => one) === own ? undefined : (around(one, depth + 1) ?? one);
					const inner = around(one, depth + 1);
					if (inner !== undefined) return inner;
				}
			return undefined;
		};
		return around(made, 0);
	};
	const wordsAdded = (text: string, own: string): string | undefined => { const at = text.indexOf(own); return at < 0 ? undefined : /[A-Za-z]+/.exec(`${text.slice(0, at)} ${text.slice(at + own.length)}`)?.[0]; };
	return (engine, names) => (slot, value, form) => {
		const shape = shapeOf(slot.kind, slot.key);
		if (shape === undefined) return { name: 'no slot of the model' };
		const put = (held: unknown): string => written(() => slot.build({ ...slot.given, [slot.key]: held }));
		const refuses = (name: string): Rule => ({ name: `refused: ${name}` });
		const goes = (name: string, held: unknown): Rule => { const text = put(held); return builds(text) ? { name, text } : { name: `refused: ${name}, which the slot refuses` }; };
		const id = typeof value === 'number' ? value : (value as any).$type;
		const wrap = (many: boolean, held: unknown): unknown => (many ? [held] : held);
		if (form !== 'alone' && !shape.many) {
			const list = shape.kinds.find(({ kind }) => kind === shape.list);
			if (list === undefined) return refuses('an array builds nothing there');
			if (form === 'in an array' && list.ids.includes(id)) return { name: 'an array of the list it would build' };
			const items = form === 'in an array' ? [value] : [value, value];
			try { return goes('an array builds the list', engine.build[list.callee](list.key === undefined ? items : { [list.key]: items })); } catch { return refuses('the list refuses the item'); }
		}
		const twice = form === 'twice in an array';
		const at = (held: unknown): unknown => (twice ? [held, held] : wrap(shape.many, held));
		if (shape.ids.has(id)) return goes('1 its own kind', at(value));
		const own = typeof value === 'number' ? wordOf.get(value)?.replace(/\s+/g, '') : written(() => value);
		const takers = shape.kinds.flatMap(({ typeName, kind, ids, callee, key, many, beside, word }): readonly Taker[] => {
			if (key === undefined || (word && shape.kinds.length > 1)) return [];
			if (typeof engine.build[callee] !== 'function') return reachedFrom(typeName, key).has(id) ? [{ kind, typeName, item: directly(typeName, key, id) ? undefined : value }] : [];
			try {
				const made = engine.build[callee]({ [key]: wrap(many, value) });
				const text = written(() => made);
				const inside = beside ? written(() => [made[key]()].flat().map((one) => (typeof one === 'number' ? wordOf.get(one) : one)).join('')) : text;
				return ids.includes(made?.$type) && builds(text) && text === inside && (own === undefined || text.includes(own)) && builds(put(at(made))) ? [{ kind, typeName, item: itemAround(made, value), made, text }] : [];
			} catch { return []; }
		});
		if (takers.length === 0) return refuses('no kind there holds it');
		const textOf = (one: unknown): string | undefined => (typeof one === 'number' ? wordOf.get(one)?.replace(/\s+/g, '') : written(() => one));
		const direct = takers.filter(({ item }) => item === undefined);
		const lists = takers.filter(({ kind, item }) => item !== undefined && (kind === shape.list || shape.kinds.length === 1 || textOf(item) === own));
		const among = direct.length > 0 ? direct : lists;
		const [first] = among;
		if (first === undefined) return refuses('a list there takes it only in a kind that adds text');
		const into = (name: string, { typeName, made, text }: Taker): Rule => (made === undefined ? { name: `${name}: ${typeName}` } : { ...goes(`${name}: ${typeName}`, at(made)), adds: shape.kinds.length > 1 && own !== undefined ? wordsAdded(text!, own) : undefined });
		if (takers.length > 1 && takers.some(({ made }) => made === undefined)) return { name: 'not judged' };
		if (among.length === 1 && (direct.length === 0 || lists.length === 0)) return into(direct.length === 1 ? '2 the only kind that holds it' : '5 the only list that takes it as its item', first);
		for (const some of [direct, lists]) {
			const silent = some.filter(({ text }) => text === own);
			if (silent.length === 1) return into('3 the one that writes nothing', silent[0]!);
		}
		const byDefault = direct.find(({ kind }) => kind === shape.byDefault);
		if (byDefault !== undefined) return into('4 the declared default', byDefault);
		const list = takers.find(({ kind }) => kind === shape.list);
		if (list !== undefined) return into("5 the list's only item", list);
		return direct.length === 1 ? into('2 the only kind that holds it', direct[0]!) : refuses(`${among.map(({ typeName }) => typeName).join(', ')} hold it, and nothing chooses`);
	};
}

const BY_DESIGN = {
	strictTakesLess: 'the strict builder takes less than the default one',
	idAsNumber: 'a kind id where the slot takes a number: both are numbers',
	besideAnother: 'the setter is there once the type says that the slot beside it is filled',
	builderOnly: 'a text, a number or a boolean, which only a builder takes',
	unseenText: 'a text or a number whose value the types cannot see',
	presence: 'the slot says only whether a word is there: when nothing checks the types, any value means yes',
	typesStricter: 'the types refuse it, and untyped code gets what the rules say',
	ownWord: 'it goes into a kind that is written with a word of its own, and the word comes with it',
	noItems: 'a setter of a list given nothing sets no items, as the builder does given an empty array',
	asGiven: 'the types refuse it, and it builds what the same value without the array builds'
};

type Classes = Map<string, string[]>;

const NAMES: Readonly<Record<string, Surface>> = { builder: 'loose', setter: 'setter', 'strict builder': 'strict' };
const sameRow = (one: Row | undefined, other: Row, surfaces: readonly Surface[] = SURFACES): boolean => one !== undefined && surfaces.every((surface) => { const [a, b] = [one.told[surface], other.told[surface]]; return a?.typed === b?.typed && a?.byDefault === b?.byDefault && a?.checked === b?.checked; });

function disagreements(side: Side, master?: Side): { readonly found: Classes; readonly design: Classes } {
	const found: Classes = new Map();
	const design: Classes = new Map();
	const settable = new Set(side.rows.flatMap(({ slot, told }) => (told.setter?.typed === true ? [slot] : [])));
	const takesNumber = new Set(side.rows.flatMap(({ slot, input, told }) => (input === '1' && Object.values(told).some(({ typed }) => typed === true) ? [slot] : [])));
	const rows = new Map(side.rows.map((row) => [row.key, row]));
	const before = new Map(master?.rows.map((row) => [row.key, row]));
	const old = new Map(master?.builders.map(([builder, input, told]) => [`${builder}(${input})`, told]));
	const show = (told: Told): string => `${told.typed === true ? 'typed' : 'refused'} ${told.byDefault === told.checked ? JSON.stringify(told.checked?.slice(0, 60)) : `${JSON.stringify(told.byDefault?.slice(0, 44))}, checked ${JSON.stringify(told.checked?.slice(0, 44))}`}`;
	const presence = new Set(side.rows.flatMap(({ slot, input, told }) => (input === 'true' && told.loose?.typed === true && told.setter?.typed === true ? [slot] : [])));
	const listsUsed = new Set(side.rows.flatMap(({ slot, rule, told }) => (rule?.name.startsWith('5 the only list') === true && told.loose?.typed === true && builds(told.loose.checked) ? [`${slot} ${rule.name}`] : [])));
	for (const row of side.rows) {
		const { loose, setter } = row.told;
		if (loose?.checked === undefined || setter?.checked === undefined) continue;
		const strict = row.told.strict?.checked === undefined ? undefined : row.told.strict;
		const isId = row.input.startsWith('#');
		const scalar = /^['1t]/.test(row.input);
		const known = isId && (row.asNumber === true || takesNumber.has(row.slot)) ? BY_DESIGN.idAsNumber : undefined;
		const line = `${row.key}: builder ${show(loose)}; setter ${show(setter)}${strict === undefined ? '' : `; strict ${show(strict)}`}${row.rule === undefined ? '' : `; rule ${row.rule.name}`}`;
		const old = before.get(row.key);
		const put = (to: Classes, name: string, asked?: readonly string[]): void => {
			const asBefore = sameRow(old, row, asked?.map((surface) => NAMES[surface]!));
			const at = to === found && asBefore ? `${name} (as on master)` : name;
			const text = to === design || asBefore || old === undefined ? line : `${line}; ON MASTER builder ${show(old.told.loose ?? {})}, setter ${show(old.told.setter ?? {})}, strict ${show(old.told.strict ?? {})}`;
			const lines = to.get(at);
			if (lines === undefined) to.set(at, [text]); else lines.push(text);
		};
		const add = (name: string, allowed: string | undefined = known, asked?: readonly string[]): void => (allowed === undefined ? put(found, name, asked) : put(design, allowed));
		const differ = (one: Told, other: Told): boolean => (builds(one.byDefault) && builds(other.byDefault) && one.byDefault !== other.byDefault) || ((builds(one.checked) || builds(other.checked)) && one.checked !== other.checked);
		if (row.input === 'nothing' && loose.typed !== true && setter.typed === true) {
			const none = rows.get(`${row.slot} given [] alone`)?.told.loose;
			if (none?.typed === true && none.checked === setter.checked && builds(setter.checked)) put(design, BY_DESIGN.noItems);
			else add('1 the setter given nothing differs from the builder given no items');
			continue;
		}
		if (loose.typed !== setter.typed) {
			const allowed = loose.typed !== true ? undefined : scalar ? BY_DESIGN.builderOnly : settable.has(row.slot) ? undefined : BY_DESIGN.besideAnother;
			add(loose.typed === true ? '1 the builder takes it by type, the setter does not' : '1 the setter takes it by type, the builder does not', allowed ?? known);
		} else if (loose.typed === true && differ(loose, setter)) add('1 the builder and the setter write different texts', known ?? (row.input === '1' ? BY_DESIGN.unseenText : undefined));
		else if (loose.typed !== true && builds(loose.checked) && builds(setter.checked) && loose.checked !== setter.checked) add('1 untyped, checked: the builder and the setter write different texts');
		if (strict?.typed === true) {
			if (loose.typed !== true) add('1 the strict builder takes it by type, the default one does not', known, ['strict builder', 'builder']);
			else if (differ(strict, loose)) add('1 the strict and the default builder write different texts', known ?? (scalar ? BY_DESIGN.unseenText : undefined));
		} else if (strict !== undefined && loose.typed === true) add('', BY_DESIGN.strictTakesLess);
		for (const [surface, told] of [['builder', loose], ['setter', setter], ['strict builder', strict]] as const) {
			if (told === undefined) continue;
			if (told.arena !== undefined && told.arena !== told.checked && (builds(told.arena) || builds(told.checked)) && (told.typed === true || (builds(told.arena) && builds(told.checked)))) add(`1 the ${surface} writes different texts in the two storages`);
			if (told.typed === true) {
				if (!builds(told.checked)) add(`2 the ${surface}'s types take it and it does not build`, known ?? (scalar ? BY_DESIGN.unseenText : undefined), [surface]);
				else if (told.byDefault !== told.checked) add(`2 the ${surface} writes another text when it checks`, known, [surface]);
			} else if (builds(told.checked) && !scalar && !(surface === 'setter' && !settable.has(row.slot)) && !(surface === 'strict builder' && loose.typed === true && loose.checked === told.checked)) {
				const alone = row.form === 'in an array' ? rows.get(`${row.slot} given ${row.input} alone`)?.told : undefined;
				const asGiven = alone !== undefined && [alone.loose, alone.setter].some((one) => one?.typed === true && one.checked === told.checked);
				const byRule = row.rule?.text !== undefined && row.rule.text === told.checked;
				add(`2 the ${surface}'s types refuse it and it builds when checked`, known ?? (presence.has(row.slot) ? BY_DESIGN.presence : asGiven ? BY_DESIGN.asGiven : byRule ? BY_DESIGN.typesStricter : undefined), [surface]);
			}
		}
		if (row.rule !== undefined && row.rule.name !== 'no slot of the model' && loose.typed === true && builds(loose.checked)) {
			if (row.rule.name.startsWith('not judged')) add('', 'not judged by the rules: a kind of the slot has no builder of its own');
			else if (row.rule.name.startsWith('refused')) add('3 no rule puts it there');
			else if (row.rule.adds !== undefined) add('', BY_DESIGN.ownWord);
			else if (row.rule.text !== undefined && row.rule.text !== loose.checked) add(`3 the rule writes another text`);
		} else if (row.rule?.text !== undefined && !builds(loose.checked)) {
			if (!row.rule.name.startsWith('5 the only list') || listsUsed.has(`${row.slot} ${row.rule.name}`)) add('3 a rule puts it there, and it is refused');
		}
	}
	for (const [builder, input, told] of side.builders) {
		const was = old.get(`${builder}(${input})`);
		const line = `${builder}(${input}): ${show(told)}${was === undefined || (was.typed === told.typed && was.checked === told.checked) ? '' : `; ON MASTER ${show(was)}`}`;
		const put = (name: string): void => { const to = input.startsWith('#') ? design : found; const known = old.get(`${builder}(${input})`); const at = input.startsWith('#') ? BY_DESIGN.idAsNumber : `${name}${known?.typed === told.typed && known.byDefault === told.byDefault && known.checked === told.checked ? ' (as on master)' : ''}`; to.set(at, [...(to.get(at) ?? []), line]); };
		if (told.typed === true && !builds(told.checked)) put('2 a builder takes it alone by type and it does not build');
		else if (told.typed === true && told.byDefault !== told.checked) put('2 a builder given it alone writes another text when it checks');
	}
	return { found, design };
}

function report(title: string, classes: ReadonlyMap<string, readonly string[]>, examples: number): void {
	console.log(`${title}: ${[...classes.values()].reduce((sum, lines) => sum + lines.length, 0)}`);
	for (const [name, lines] of [...classes].sort(([one], [other]) => (one < other ? -1 : 1))) {
		const slots = Map.groupBy(lines, (line) => line.split(/ given |\(/)[0]!);
		console.log(` ${name}: ${lines.length} at ${slots.size} slots`);
		for (const [, [line, ...more]] of [...slots].sort(([, one], [, other]) => other.length - one.length).slice(0, examples)) console.log(`   ${line!.slice(0, Number(process.env.WIDTH ?? 420))}${more.length === 0 ? '' : ` (+${more.length})`}`);
	}
}

function agree(side: Side, master?: Side): boolean {
	const { found, design } = disagreements(side, master);
	console.log(`${side.grammar} at ${side.commit.slice(0, 9)}: ${side.rows.length} values given to ${new Set(side.rows.map(({ slot }) => slot)).size} slots, ${side.rows.reduce((sum, { told }) => sum + Object.keys(told).length, 0) + side.builders.length} calls in two modes`);
	const rules = Map.groupBy(side.rows.filter(({ rule, told }) => rule !== undefined && told.loose?.typed === true), ({ rule }) => rule!.name.split(':')[0]!);
	console.log(`typed values by rule: ${[...rules].sort(([one], [other]) => (one < other ? -1 : 1)).map(([rule, { length }]) => `${rule} ${length}`).join('; ')}`);
	report('by design', design, Number(process.env.EXAMPLES ?? 1));
	report('DISAGREEMENTS', found, Number(process.env.EXAMPLES ?? 6));
	return found.size === 0;
}

function compare(master: Side, head: Side): void {
	const before = new Map(master.rows.map((row) => [row.key, row]));
	const groups = new Map<string, { readonly key: string; readonly line: string }[]>();
	const text = (told: Told): readonly (string | undefined)[] => [told.byDefault, told.checked].map((held) => (builds(held) ? held : undefined));
	const seen = { master: 0, head: 0 };
	const note = (name: string, key: string, one: Told, other: Told): void => {
		const [a, b] = [one, other].map((told) => { const [x, y] = text(told); return x === y ? JSON.stringify(x?.slice(0, 50) ?? 'throws') : `${JSON.stringify(x?.slice(0, 40) ?? 'throws')}, checked ${JSON.stringify(y?.slice(0, 40) ?? 'throws')}`; });
		groups.set(name, [...(groups.get(name) ?? []), { key, line: `${key}: ${a} -> ${b}` }]);
	};
	const judge = (surface: string, key: string, rule: string, one: Told, other: Told): void => {
		if (one.typed === true) seen.master++;
		if (other.typed === true) seen.head++;
		if (one.typed !== true && other.typed !== true) return;
		const [x, y] = [text(one), text(other)];
		if (one.typed === true && other.typed === true) {
			if (x.some((held, at) => held !== undefined && y[at] !== undefined && held !== y[at])) note(`1 means something else now | ${surface} | ${rule}`, key, one, other);
			else if (x.some((held, at) => held !== undefined && y[at] === undefined)) note(`1 built, throws now | ${surface} | ${rule}`, key, one, other);
			else if (x.some((held, at) => held === undefined && y[at] !== undefined)) note(`3 threw, works now | ${surface} | ${rule}`, key, one, other);
		} else if (one.typed === true) note(`2 a type error now${x[1] === undefined ? ', never worked when checked' : ''} | ${surface} | ${rule}`, key, one, other);
		else note(`3 works now${y[1] === undefined ? ', BUT NOT WHEN CHECKED' : ''} | ${surface} | ${rule}`, key, one, other);
	};
	for (const row of head.rows) {
		const old = before.get(row.key);
		if (old === undefined) continue;
		const rule = row.asNumber === true ? 'an id read as a number' : (row.rule?.name ?? 'a value that is no node').split(':')[0]!;
		for (const surface of SURFACES) if (old.told[surface] !== undefined && row.told[surface] !== undefined) judge(surface, row.key, rule, old.told[surface]!, row.told[surface]!);
	}
	const known = new Map(master.builders.map(([builder, input, told]) => [`${builder}(${input})`, told]));
	for (const [builder, input, told] of head.builders) { const old = known.get(`${builder}(${input})`); if (old !== undefined) judge('a builder alone', `${builder}(${input})`, input.startsWith('#') ? 'a kind id' : 'a node', old, told); }
	console.log(`${head.grammar}: master ${master.commit.slice(0, 9)}, head ${head.commit.slice(0, 9)}; typed calls ${seen.master} -> ${seen.head}`);
	const never = (side: Side): string => { const rows = side.rows.filter(({ input }) => !/^['1t]/.test(input)).flatMap(({ input, told }) => Object.values(told).flatMap((one) => (one.typed === true && one.checked !== undefined && !builds(one.checked) ? [input] : []))); return `${rows.filter((input) => !input.startsWith('#')).length} nodes and arrays, ${rows.filter((input) => input.startsWith('#')).length} kind ids`; };
	console.log(`typed and never works when checked: ${never(master)} -> ${never(head)}`);
	for (const [name, held] of [...groups].sort(([one], [other]) => (one < other ? -1 : 1))) {
		const slots = Map.groupBy(held, ({ key }) => key.split(/ given |\(/)[0]!);
		console.log(` ${name}: ${held.length} at ${slots.size}`);
		const most = name.startsWith('1') ? 60 : 1;
		for (const [, [first, ...more]] of [...slots].sort(([, one], [, other]) => other.length - one.length).slice(0, most)) console.log(`   ${first!.line.slice(0, 260)}${more.length === 0 ? '' : ` (+${more.length})`}`);
	}
}

const read = (path: string): Side => JSON.parse(readFileSync(path, 'utf8')) as Side;
if (mode === 'agree') process.exitCode = agree(await tell(resolve(rest[0]!), rest[1]!, true)) ? 0 : 1;
else if (mode === 'count') writeFileSync(rest[2]!, JSON.stringify(await tell(resolve(rest[0]!), rest[1]!, process.env.RULES !== '0')));
else if (mode === 'report') process.exitCode = agree(read(rest[0]!), rest[1] === undefined ? undefined : read(rest[1])) ? 0 : 1;
else if (mode === 'compare') compare(read(rest[0]!), read(rest[1]!));
else if (mode === 'both') {
	const [master, head, grammar] = [resolve(rest[0]!), resolve(rest[1]!), rest[2]!];
	const dir = mkdtempSync(join(tmpdir(), 'typed-calls-sides-'));
	const [one, other] = [master, head].map((tree, index) => {
		const out = join(dir, `${index}.json`);
		const { status } = spawnSync(join(tree, 'node_modules/.bin/tsx'), [resolve(process.argv[1]!), 'count', tree, grammar, out], { cwd: tree, stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, RULES: String(index), TSRS: process.env.TSRS ?? join(head, 'node_modules/tsrs/bin/tsrs'), NODE_OPTIONS: '--max-old-space-size=8192' } });
		if (status !== 0) throw new Error(`counting ${grammar} in ${tree} ended with ${status}`);
		return read(out);
	});
	compare(one!, other!);
	process.exitCode = agree(other!, one!) ? 0 : 1;
} else throw new Error('agree, count, report, compare or both');
