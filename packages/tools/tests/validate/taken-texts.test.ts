import { createEngine } from '@sittir/common';
import { describe, expect, it } from 'vitest';
import { loadCorpusEntries } from '../../src/validate/common.ts';
import { calleeOf, GRAMMARS, isNode, refusals, slotsBeside, slotsOf, typedSlot, type Builder, type Call, type Node, type Root } from './typed-calls.ts';

const PLAIN = ['a', '1', '"a"', "'a'", 'a.b'];
const ANY_TEXT = 'null as never as string';
const UNROUTED: Readonly<Record<string, readonly string[]>> = {
	go: ['fieldDeclarationNamed.tag', 'importDeclaration(text)', 'importDeclaration.names', 'importSpec(text)', 'importSpec.module', 'importSpecList(text)', 'importSpecList.importSpecs', 'importSpecs(text)', 'importSpecs.items'],
	csharp: ['conditionalAccessExpression.content']
};

interface Place {
	readonly call: Call;
	readonly ways: ((text: string) => unknown)[];
	readonly seen: Set<string>;
}

interface Engine {
	readonly build: unknown;
	readonly kinds: unknown;
	readonly parse: (source: string) => unknown;
}

const throws = (run: () => unknown): string | undefined => {
	try {
		String(run());
		return undefined;
	} catch (error) {
		return (error as Error).message;
	}
};

function declaredSlots(build: Builder, filled: readonly (readonly [string, unknown])[]): readonly (readonly [string, unknown])[] {
	const extra = /undeclared config key '([^']+)'/.exec(throws(() => build(Object.fromEntries(filled))) ?? '')?.[1];
	return extra === undefined ? filled : declaredSlots(build, filled.filter(([key]) => key !== extra));
}

const partsOf = (text: string): readonly string[] => Array.from({ length: text.length }, (_, start) => Array.from({ length: text.length - start }, (_, length) => text.slice(start, start + length + 1))).flat();

function placesOf(grammar: string, engines: readonly Engine[]): { readonly places: ReadonlyMap<string, Place>; readonly texts: ReadonlySet<string> } {
	const places = new Map<string, Place>();
	const texts = new Set(PLAIN);
	const placeAt = (what: string, text: string, way: (text: string) => unknown): Set<string> => {
		const place = places.get(what) ?? { call: { what, text, build: () => undefined }, ways: [], seen: new Set<string>() };
		places.set(what, place);
		if (place.ways.length < 3) place.ways.push(way);
		return place.seen;
	};
	const engine = engines[0]!;
	const names = new Map(Object.entries(engine.kinds as Record<string, number>).map(([name, kind]) => [kind, name]));
	const buildersOf = ({ build }: Engine) => build as Readonly<Record<string, Builder | undefined>>;
	const inEach = (run: (builders: ReturnType<typeof buildersOf>) => unknown): unknown => {
		const errors = engines.map((each) => throws(() => run(buildersOf(each))));
		if (errors.every((error) => error !== undefined)) throw new Error(errors[0]);
		return '';
	};
	for (const { source } of loadCorpusEntries(grammar)) {
		const root = engine.parse(source) as Root;
		for (const holder of [root, ...root.$query().$descendants]) {
			if (!isNode(holder)) continue;
			const name = names.get(holder.$type);
			const callee = name === undefined ? '' : calleeOf(name);
			const build = buildersOf(engine)[callee];
			if (name === undefined || typeof build !== 'function') continue;
			const whole = String(holder);
			if (whole.length <= 24) texts.add(whole);
			const given = placeAt(`${callee}(text)`, `build.${callee}(${ANY_TEXT});`, (text) => inEach((builders) => builders[callee]!(text)));
			if (given.size < 8 && whole.length < 80) given.add(whole);
			const filled = declaredSlots(build, slotsOf(holder));
			for (const [key, value] of filled) {
				const beside = slotsBeside(filled, key).filter(([other]) => other !== key);
				const others = Object.fromEntries(beside);
				const config = [...beside.map(([other]) => typedSlot(name, other)), `${key}: ${ANY_TEXT}`].join(', ');
				const inConfig = placeAt(`${callee}.${key}`, `build.${callee}({ ${config} });`, (text) => inEach((builders) => builders[callee]!({ ...others, [key]: text })));
				const set = placeAt(`${callee}.$with.${key}`, `(null as never as T.${name}.Bound).$with.${key}(${ANY_TEXT});`, (text) => ((holder as Node).$with![key] as Builder)(text));
				for (const item of (Array.isArray(value) ? value : [value]).slice(0, 2)) {
					const text = isNode(item) || typeof item === 'string' ? String(item) : '';
					if (text === '' || text.length >= 80) continue;
					for (const seen of [inConfig, set]) if (seen.size < 8) seen.add(text);
				}
			}
		}
	}
	return { places, texts };
}

describe.each([...GRAMMARS, 'regex'])('%s: a slot whose type takes any text', (grammar) => {
	it('has a text that builds there', { timeout: 120_000 }, async () => {
		const lang = ((await import(`../../../${grammar}/src/index.ts`)) as { default: Parameters<typeof createEngine>[0] }).default;
		using checked = await createEngine(lang, { nodeStorage: 'object', verifyStructure: 'runtime' });
		using plain = await createEngine(lang, { nodeStorage: 'object' });
		const { places, texts } = placesOf(grammar, [checked, plain] as unknown as readonly Engine[]);
		const refused = refusals(grammar, [...places.values()].map(({ call }) => call));
		const taken = [...places.values()].filter(({ call }) => !refused.has(call));
		expect(taken.length).toBeGreaterThan(20);
		const builds = ({ ways, seen }: Place): boolean => {
			const any = (candidates: Iterable<string>): boolean => [...candidates].some((text) => ways.some((way) => throws(() => way(text)) === undefined));
			return any([...PLAIN, ...seen]) || any(texts) || any([...seen].flatMap(partsOf));
		};
		expect(taken.filter((place) => !builds(place)).map(({ call }) => call.what).sort()).toEqual(UNROUTED[grammar] ?? []);
	});
});
