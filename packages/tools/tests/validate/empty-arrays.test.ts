import { createEngine } from '@sittir/common';
import { describe, expect, it } from 'vitest';
import { loadCorpusEntries } from '../../src/validate/common.ts';
import { calleeOf, GRAMMARS, refusals, slotsOf, typedSlot, type Builder, type Call, type Node, type Root } from './typed-calls.ts';

describe.each(GRAMMARS)('an empty array (%s)', (grammar) => {
	it('builds in a builder what it builds in a setter', async () => {
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		using engine = await createEngine(lang, { nodeStorage: 'object' });
		const names = new Map(Object.entries(engine.kinds as unknown as Record<string, number>).map(([name, kind]) => [kind, name]));
		const builders = engine.build as unknown as Record<string, Builder | undefined>;
		const textOf = ({ build }: Call): string => {
			try {
				return String(build());
			} catch (error) {
				return `throws ${(error as Error).message.slice(0, 120)}`;
			}
		};
		const cases = new Map<string, readonly [builder: Call, setter: Call]>();
		for (const entry of loadCorpusEntries(grammar)) {
			const root = engine.parse(entry.source) as unknown as Root;
			for (const holder of [root, ...root.$query().$descendants]) {
				const name = names.get(holder.$type);
				const build = name === undefined ? undefined : builders[calleeOf(name)];
				if (name === undefined || typeof build !== 'function') continue;
				const slots = slotsOf(holder);
				const given = Object.fromEntries(slots);
				for (const [key] of slots) {
					const what = `${name}.${key}`;
					if (cases.has(what)) continue;
					const beside = slots.flatMap(([other]) => (other === key ? [] : [typedSlot(name, other)]));
					cases.set(what, [
						{ what, text: `build.${calleeOf(name)}({ ${[...beside, `${key}: []`].join(', ')} });`, build: () => build({ ...given, [key]: [] }) },
						{ what, text: `(null as never as T.${name}.Bound).$with.${key}([]);`, build: () => ((build(given) as Node).$with![key] as Builder)([]) }
					]);
				}
			}
		}
		const refused = refusals(grammar, [...cases.values()].flat());
		const compared = [...cases.values()].filter((pair) => !pair.some((call) => refused.has(call)));
		expect(compared.length).toBeGreaterThan(0);
		expect(
			compared.flatMap(([builder, setter]) => {
				const [built, set] = [textOf(builder), textOf(setter)];
				return built === set ? [] : [`${builder.what}: the builder writes ${JSON.stringify(built)}, the setter ${JSON.stringify(set)}`];
			})
		).toEqual([]);
	}, 240_000);
});
