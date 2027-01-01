import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { hasKind } from '@semmetree/common/portable';
import { nodeText } from '@semmetree/common/utils';
import { loadCorpusEntries } from '@semmetree/codegen/corpus';
import { languageByName } from '../src/languages.ts';

type Node = { readonly $type: number; $query(): { readonly $descendants: Iterable<unknown> } };
type Structure = { readonly $path: string; readonly [slot: string]: unknown };
type Builder = { readonly [part: string]: Builder } & ((structure: Structure) => Node);
interface Engine extends Disposable {
	readonly build: Builder;
	readonly trivia: { kindName(kind: number): string | undefined };
	parse(source: string): Node;
	project(node: Node, carried: () => void): unknown;
	render(node: Node): { toString(): string };
}

const engineOn = async (grammar: string, api: 'strict' | 'portable'): Promise<Engine> => (await createEngine(await languageByName(grammar), { api: api as 'strict' })) as unknown as Engine;

const isStructure = (value: unknown): value is Structure => typeof value === 'object' && value !== null && typeof (value as Structure).$path === 'string';

interface Told {
	readonly texts: string[];
	readonly paths: string[];
	numbers: number;
	raw: boolean;
}

const tell = (value: unknown, into: Told): Told => {
	if (typeof value === 'string') into.texts.push(value);
	else if (typeof value === 'number' || typeof value === 'bigint') into.numbers++;
	else if (Array.isArray(value)) for (const item of value) tell(item, into);
	else if (isStructure(value)) {
		into.paths.push(value.$path);
		for (const { spelling } of Object.values((value.$at ?? {}) as Readonly<Record<string, { readonly spelling?: string }>>)) if (spelling !== undefined) into.texts.push(spelling);
		for (const [slot, held] of Object.entries(value)) if (!slot.startsWith('$') || slot === '$value') tell(held, into);
	} else if (hasKind(value)) into.raw = true;
	return into;
};
const toldBy = (read: unknown): Told => tell(read, { texts: [], paths: [], numbers: 0, raw: false });

const take = <T>(from: T[], wanted: (item: T) => boolean): T | undefined => {
	const at = from.findIndex(wanted);
	return at < 0 ? undefined : from.splice(at, 1)[0];
};

const IMPLIED: Readonly<Record<string, readonly string[]>> = { python: ['self', 'cls'], rust: ['c"', 'b"'] };

const PATH_SPELLS: Readonly<Record<string, readonly { readonly suffix: string; readonly text: (told: string) => string }[]>> = {
	python: [{ suffix: '.private_name', text: (told) => `__${told}` }]
};

const untold = (grammar: string, read: Told, leaves: readonly { readonly text: string; readonly path?: string }[]): readonly string[] => {
	const texts = [...read.texts];
	const paths = [...read.paths];
	let { numbers } = read;
	const inexact = leaves.filter(({ text }) => take(texts, (told) => told === text) === undefined);
	const spells = (PATH_SPELLS[grammar] ?? []).filter(({ suffix }) => paths.some((told) => told.endsWith(suffix)));
	return inexact.flatMap(({ text, path }) => {
		if (spells.some((spell) => take(texts, (told) => spell.text(told) === text) !== undefined)) return [];
		const whole = take(texts, (told) => told.includes(text));
		if (whole !== undefined) {
			texts.push(whole.replace(text, ''));
			return [];
		}
		if (path !== undefined && take(paths, (told) => told === path) !== undefined) return [];
		if (/^[.\d]/.test(text) && numbers > 0) {
			numbers--;
			return [];
		}
		return IMPLIED[grammar]?.includes(text) === true ? [] : [text];
	});
};

const NOT_IN_CORPUS: Readonly<Record<string, readonly string[]>> = {
	typescript: ['const f = (): T => 1;\n', 'const f = <T>() => 1;\n', 'const f = <T>(): U => { return a; };\n']
};

const KNOWN_DIFFERENCES: Readonly<Record<string, readonly string[]>> = {
	go: [
		'Person{ name: "Frank", Age: "5 months", } -> Person{name: "Frank", Age: "5 months"}',
		'[]string{ "hi", "hello", } -> []string{"hi", "hello"}',
		'a( b, c, ) -> a(b, c)',
		'a( b, c..., ) -> a(b, c...)',
		'i3 = 0600 -> i3 = 0o600',
		'i4 = 0_600 -> i4 = 0o600',
		'import ("fmt") -> import "fmt"',
		'map[string]string{ "hi": "hello", "bye": "goodbye", } -> map[string]string{"hi": "hello", "bye": "goodbye"}',
		'struct{i int;} -> struct { i int }',
		'{ a(); b() } -> { a() b() }',
		'{ a(); b(); } -> { a() b() }'
	],
	java: [
		'[0x100] -> 0x100',
		'[2] -> 2',
		'[5] -> 5',
		'if ((x)) y(); -> if ((x)) { y(); }',
		'if (a) if (b) c(); else d(); -> if (a) { if (b) { c(); } else { d(); } }',
		'if (age < 0) throw new IllegalArgumentException("invalid age"); -> if (age < 0) { throw new IllegalArgumentException("invalid age"); }',
		'if (b) c(); else d(); -> if (b) { c(); } else { d(); }',
		'if (x = 3) y = 2; -> if (x = 3) { y = 2; }',
		'if (x) y(); -> if (x) { y(); }',
		'public static record Commande(@NotNull String param) { public Commande foo() { return new Commande(""); } } -> public record Commande(@NotNull String param) { public Commande foo() { return new Commande(""); } }'
	]
};

const NUMBER = /(?<![\p{L}\p{N}_$])(?:0[xX]([\da-fA-F_]*)\.?([\da-fA-F_]*)[pP]([+-]?\d+)|(0[xX][\da-fA-F_]+|0[bBoO][0-7_]+|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d[\d_]*)?))([lLfFdD]?)/gu;

const numbersByValue = (text: string): string =>
	text.replace(NUMBER, (_, whole = '', fraction = '', power: string | undefined, number = '', suffix = '') => {
		const digits = fraction.replaceAll('_', '');
		const value = power === undefined ? Number(number.replaceAll('_', '')) : Number.parseInt(whole.replaceAll('_', '') + digits, 16) * 2 ** (Number(power) - 4 * digits.length);
		return `${value}${suffix.toLowerCase()} `;
	});

const spelled = (text: string): string => numbersByValue(text.replace(/\/\*[^]*?\*\/|\/\/.*$/gm, '')).replace(/\s+/g, '');

const withoutHeld = (differing: ReadonlyMap<string, string>): readonly string[] => {
	const oneLine = (text: string): string => text.trim().replace(/\s+/g, ' ');
	const own = [...differing].filter(([source, built]) => {
		const held = [...differing.keys()].filter((part) => part.length < source.length).sort((a, b) => b.length - a.length);
		return held.reduce((text, part) => text.replaceAll(spelled(part), spelled(differing.get(part)!)), spelled(source)) !== spelled(built);
	});
	return own.map(([source, built]) => `${oneLine(source)} -> ${oneLine(built)}`).sort();
};

describe.each(['python', 'rust', 'typescript', 'go', 'java'])('what reads without a raw part, at every node of the %s corpus and of what it lacks', (grammar) => {
	const read: { readonly node: Node; readonly told: Told; readonly value: unknown }[] = [];
	let strict: Engine;
	let portable: Engine;
	beforeAll(async () => {
		strict = await engineOn(grammar, 'strict');
		portable = await engineOn(grammar, 'portable');
		for (const source of [...loadCorpusEntries(grammar).map((entry) => entry.source), ...(NOT_IN_CORPUS[grammar] ?? [])]) {
			const file = strict.parse(source);
			for (const node of [file, ...file.$query().$descendants]) {
				if (!hasKind(node)) continue;
				let carried = 0;
				const value = portable.project(node as Node, () => void carried++);
				const told = toldBy(value);
				if (carried === 0 && !told.raw) read.push({ node: node as Node, told, value });
			}
		}
	});
	afterAll(() => {
		portable[Symbol.dispose]();
		strict[Symbol.dispose]();
	});

	it('tells the text of every leaf', () => {
		const pathOf = (leaf: Node): string | undefined => {
			const value = portable.project(leaf, () => undefined);
			return isStructure(value) && Object.keys(value).length === 1 ? value.$path : undefined;
		};
		const missing = read.flatMap(({ node, told, value }) => {
			const own = nodeText(node as never);
			const leaves = own === undefined ? [...node.$query().$descendants].flatMap((leaf) => (hasKind(leaf) && nodeText(leaf as never) !== undefined ? [leaf as Node] : [])) : [node];
			const lost = untold(
				grammar,
				told,
				leaves.flatMap((leaf) => {
					const text = nodeText(leaf as never)!;
					if (!/[\p{L}\p{N}]/u.test(text)) return [];
					const path = pathOf(leaf);
					return [{ text, ...(path === undefined ? {} : { path }) }];
				}).sort((a, b) => b.text.length - a.text.length)
			);
			return lost.length === 0 ? [] : [`${strict.trivia.kindName(node.$type)} ${JSON.stringify(strict.render(node).toString())} reads as ${JSON.stringify(value, (_, held: unknown) => (typeof held === 'bigint' ? String(held) : held))}, without ${lost.join(', ')}`];
		});
		expect(read.length).toBeGreaterThan(1000);
		expect(missing).toEqual([]);
	});

	it.runIf(Object.hasOwn(KNOWN_DIFFERENCES, grammar))('builds back with the same characters', () => {
		const differing = new Map<string, string>();
		let same = 0;
		for (const { node, value } of read) {
			const source = strict.render(node).toString();
			if (!isStructure(value) || /^\.?\d/.test(source)) continue;
			const build = value.$path.split('.').reduce<Builder | undefined>((at, part) => at?.[part], portable.build);
			if (typeof build !== 'function') continue;
			let built: string;
			try {
				built = portable.render(build(value)).toString();
			} catch {
				continue;
			}
			if ([built, `${built};`].map(spelled).includes(spelled(source))) same++;
			else differing.set(source, built);
		}
		expect(same).toBeGreaterThan(500);
		expect(withoutHeld(differing)).toEqual(KNOWN_DIFFERENCES[grammar]);
	});
});
