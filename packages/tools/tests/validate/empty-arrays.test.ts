import { createEngine } from '@semmetree/common';
import { describe, expect, it } from 'vitest';
import { loadCorpusEntries } from '../../src/validate/common.ts';
import { calleeOf, GRAMMARS, isNode, itemsWithin, outcomeOf, refusals, slotsOf, typedSlot, type Builder, type Call, type Node, type Root } from './typed-calls.ts';

const kindAt = (node: unknown, key: string): unknown => ((node as Record<string, () => unknown>)[key]!() as { readonly $type?: unknown } | undefined)?.$type;

function freshList(build: Builder, given: Readonly<Record<string, unknown>>, key: string): unknown {
	const items = itemsWithin(given[key]) ?? [];
	try {
		const fresh = build({ ...given, [key]: items });
		return kindAt(fresh, key) === (given[key] as { readonly $type?: unknown }).$type ? fresh : build(given);
	} catch {
		return build(given);
	}
}

describe.each(GRAMMARS)('an empty array (%s)', (grammar) => {
	it('is taken by a setter where a builder takes it, and builds the same', async () => {
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		using engine = await createEngine(lang, { nodeStorage: 'object', verifyStructure: 'runtime' });
		const names = new Map(Object.entries(engine.kinds as unknown as Record<string, number>).map(([name, kind]) => [kind, name]));
		const builders = engine.build as unknown as Record<string, Builder | undefined>;
		const cases = new Map<string, readonly [builder: Call, setter: Call, filled: Call]>();
		for (const entry of loadCorpusEntries(grammar)) {
			const root = engine.parse(entry.source) as unknown as Root;
			for (const holder of [root, ...root.$query().$descendants]) {
				const name = names.get(holder.$type);
				const build = name === undefined ? undefined : builders[calleeOf(name)];
				if (name === undefined || typeof build !== 'function') continue;
				const filled = slotsOf(holder);
				for (const [key] of filled) {
					const what = `${name}.${key}`;
					if (cases.has(what)) continue;
					const slots = filled.filter(([other, value]) => other === key || !(isNode(value) && typeof value[key] === 'function'));
					const given = Object.fromEntries(slots);
					const beside = slots.flatMap(([other]) => (other === key ? [] : [typedSlot(name, other)]));
					cases.set(what, [
						{ what, text: `build.${calleeOf(name)}({ ${[...beside, `${key}: []`].join(', ')} });`, build: () => build({ ...given, [key]: [] }) },
						{ what, text: `(null as never as T.${name}.Bound).$with.${key}([]);`, build: () => ((freshList(build, given, key) as Node).$with![key] as Builder)([]) },
						{ what, text: `(null as never as T.${name}.Bound).$with.${key}([null as never]);`, build: () => undefined }
					]);
				}
			}
		}
		const refused = refusals(grammar, [...cases.values()].flat());
		const compared = [...cases.values()].filter(([builder, , filled]) => !refused.has(builder) && !refused.has(filled));
		expect(compared.length).toBeGreaterThan(0);
		expect(
			compared.flatMap(([builder, setter]) => {
				const built = outcomeOf(builder.build);
				if (refused.has(setter)) return built.startsWith('throws') ? [] : [`${builder.what}: the setter's types refuse it, the builder writes ${JSON.stringify(built)}`];
				const set = outcomeOf(setter.build);
				return built === set || (built.startsWith('throws') && set.startsWith('throws')) ? [] : [`${builder.what}: the builder writes ${JSON.stringify(built)}, the setter ${JSON.stringify(set)}`];
			})
		).toEqual([]);
	}, 240_000);
});
