import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PACKAGES_DIR, allGrammars } from '@semmetree/codegen/grammars';
import { loadNodeModel } from '../src/validate/common.ts';

/** The text of each setter a grammar's `source` has for one kind, by the slot it sets; `undefined` for a kind without setters. */
function settersIn(source: string, typeName: string): ReadonlyMap<string, string> | undefined {
	const start = source.indexOf(`\nfunction with${typeName}(`);
	if (start < 0) return undefined;
	const [, ...parts] = source.slice(start, source.indexOf('\n}\n', start)).split(/\bcase '(\w+)':/);
	return new Map(parts.flatMap((slot, at) => (at % 2 === 0 ? [[slot, parts[at + 1]!] as const] : [])));
}

describe('list-valued $with setters', () => {
	it.each(allGrammars().map((grammar) => [grammar]))('%s: every one takes rest arguments', async (grammar) => {
		const source = readFileSync(join(PACKAGES_DIR, grammar, 'src/factories/setters.ts'), 'utf-8');
		const { slotMultiple, slotStorage, typeNames } = await loadNodeModel(grammar);
		const lists = Object.entries(slotMultiple).flatMap(([kind, slots]) => {
			const setters = settersIn(source, typeNames[kind]!);
			return setters === undefined ? [] : Object.keys(slots).filter((slot) => slots[slot] && slotStorage[kind]?.[slot] !== 'count').map((slot) => ({ name: `${kind}.${slot}`, setter: setters.get(slot) ?? '' }));
		});
		expect(lists.length).toBeGreaterThan(0);
		expect(lists.filter(({ setter }) => !/applySetter\(\s*args,\s*\(\s*\.\.\.\w+:/.test(setter)).map(({ name }) => name)).toEqual([]);
	});
});
