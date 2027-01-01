import { createEngine } from '@semmetree/common';
import { describe, expect, it } from 'vitest';
import { loadCorpusEntries } from '../../src/validate/common.ts';
import { calleeOf, GRAMMARS, isNode, refusals, slotsOf, slotType, typedSlot, type Builder, type Call, type Root } from './typed-calls.ts';

/** `[]` leaves an optional list out, and a kind may need one of several slots filled: its types don't say which. */
const FORM_LEFT_EMPTY = /: fills none of/;

describe.each(GRAMMARS)('an array given for a node (%s)', (grammar) => {
	it('type-checks only where it builds', async () => {
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		using engine = await createEngine(lang, { nodeStorage: 'object', verifyStructure: 'runtime' });
		const names = new Map(Object.entries(engine.kinds as unknown as Record<string, number>).map(([name, kind]) => [kind, name]));
		const builders = engine.build as unknown as Record<string, Builder | undefined>;
		const cases = new Map<string, readonly [whole: Call, ...arrays: Call[]]>();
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
						const held = given.length === 1 && Array.isArray(given[0]![1]) ? { key: given[0]![0], items: given[0]![1] as readonly unknown[] } : undefined;
						const what = alone ? `${name}(${kind}, …)` : `${name}({ ${key}: ${kind} })`;
						if (cases.has(`${what} ${held === undefined}`)) continue;
						const node = `null as never as T.${kind}.Bound`;
						const beside = slots.flatMap(([other]) => (other === key ? [] : [typedSlot(name, other)]));
						const call = (label: string, text: string, input: unknown): Call => ({
							what: `${what} as ${label}`,
							text: `build.${calleeOf(name)}(${alone ? `${node}, ${text}` : `{ ${[...beside, `${key}: ${text}`].join(', ')} }`});`,
							build: () => (alone ? build(item, input) : build({ ...Object.fromEntries(slots), [key]: input }))
						});
						const items = held === undefined ? undefined : slotType(kind, held.key);
						cases.set(`${what} ${held === undefined}`, [
							call('the node', node, item),
							call('[]', '[]', []),
							call('[node, node]', `[${node}, ${node}]`, [item, item]),
							...(held === undefined || items === undefined
								? []
								: [call('its items', items, held.items), call('one of its items', `[(${items})[0]]`, held.items.slice(0, 1))])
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
		const compared = [...cases.values()].filter(([whole]) => !refused.has(whole) && failure(whole) === undefined).flatMap(([, ...arrays]) => arrays);
		expect(compared.length).toBeGreaterThan(0);
		expect(
			compared.flatMap((array) => {
				const thrown = refused.has(array) ? undefined : failure(array);
				return thrown === undefined || FORM_LEFT_EMPTY.test(thrown) ? [] : [`${array.what}: type-checks and throws: ${thrown.slice(0, 120)}`];
			})
		).toEqual([]);
	}, 240_000);
});
