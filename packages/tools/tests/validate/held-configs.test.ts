import { createEngine } from '@sittir/common';
import { describe, expect, it } from 'vitest';
import { loadCorpusEntries } from '../../src/validate/common.ts';
import { calleeOf, GRAMMARS, isNode, refusals, slotsOf, typedSlot, type Builder, type Call, type Root } from './typed-calls.ts';

/** A key only a config of another kind declares: the compiler checks a config in a union against the keys of every member. */
const FOREIGN_KEY = /undeclared config key/;

describe.each(GRAMMARS)('a config given for a node (%s)', (grammar) => {
	it('type-checks with its tag and without it exactly where it builds', async () => {
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		using engine = await createEngine(lang, { nodeStorage: 'object', verifyStructure: 'runtime' });
		const names = new Map(Object.entries(engine.kinds as unknown as Record<string, number>).map(([name, kind]) => [kind, name]));
		const builders = engine.build as unknown as Record<string, Builder | undefined>;
		const cases = new Map<string, readonly [whole: Call, ...configs: Call[]]>();
		for (const entry of loadCorpusEntries(grammar)) {
			const root = engine.parse(entry.source) as unknown as Root;
			for (const holder of [root, ...root.$query().$descendants]) {
				const name = names.get(holder.$type);
				const build = name === undefined ? undefined : builders[calleeOf(name)];
				if (name === undefined || typeof build !== 'function') continue;
				const slots = slotsOf(holder);
				for (const [key, value] of slots) {
					const alone = Array.isArray(value) && slots.length === 1;
					for (const item of alone ? value : [value]) {
						const kind = isNode(item) ? names.get(item.$type) : undefined;
						if (!isNode(item) || kind === undefined) continue;
						const given = slotsOf(item);
						const what = alone ? `${name}(${kind})` : `${name}({ ${key}: ${kind} })`;
						if (given.length === 0 || cases.has(what)) continue;
						const beside = slots.flatMap(([other]) => (other === key ? [] : [typedSlot(name, other)]));
						const call = (label: string, text: string, input: unknown): Call => ({
							what: label,
							text: `build.${calleeOf(name)}(${alone ? text : `{ ${[...beside, `${key}: ${text}`].join(', ')} }`});`,
							build: () => (alone ? build(input) : build({ ...Object.fromEntries(slots), [key]: input }))
						});
						const texts = given.map(([slot]) => typedSlot(kind, slot));
						const config = Object.fromEntries(given);
						cases.set(what, [
							call(what, `null as never as T.${kind}.Bound`, item),
							call(`${what} without its tag`, `{ ${texts.join(', ')} }`, config),
							call(`${what} with its tag`, `{ ${[`$type: kinds.${kind}`, ...texts].join(', ')} }`, { $type: item.$type, ...config })
						]);
					}
				}
			}
		}
		const refused = refusals(grammar, [...cases.values()].flat());
		const failure = ({ build }: Call): string | undefined => {
			try {
				engine.render(build() as never);
				return undefined;
			} catch (error) {
				return (error as Error).message;
			}
		};
		const compared = [...cases.values()].filter(([whole]) => !refused.has(whole) && failure(whole) === undefined).flatMap(([, ...configs]) => configs);
		expect(compared.length).toBeGreaterThan(0);
		expect(
			compared.flatMap((config) => {
				const thrown = failure(config);
				if (refused.has(config) === (thrown !== undefined) || FOREIGN_KEY.test(thrown ?? '')) return [];
				return [`${config.what}: ${thrown === undefined ? 'is a type error and builds' : `type-checks and throws: ${thrown}`}`];
			})
		).toEqual([]);
	}, 240_000);
});
