import { describe, expect, it } from 'vitest';
import type { PortableBuildTable, PortableSeat } from '@sittir/types';
import { portableBuilder } from '../src/portable/build.ts';

const [HOST, WORD, BOX, LIST] = [1, 2, 3, 4] as const;
const KINDS: Readonly<Record<number, string>> = { [HOST]: 'host', [WORD]: 'word', [BOX]: 'box', [LIST]: 'list' };

const valueSlot = (seats: readonly PortableSeat[], multiple: boolean) => ({ name: 'value', steps: [{ key: 'value' }], multiple, minimum: 2 as const, seats });
const boxed = { at: [BOX, 'items'], kinds: [WORD], many: true, within: [{ builder: 'box', key: 'items' }] } as const;
const table: PortableBuildTable = {
	builders: { host: 'config', list: 'config', word: 'nullary', box: 'spread' },
	paths: {
		'element.host': { root: true, arms: [{ kind: HOST, builder: 'host', when: [], slots: [valueSlot([{ at: [HOST, 'value'], kinds: [WORD] }, boxed], false)], presets: [], modifiers: {} }] },
		'element.list': { root: true, arms: [{ kind: LIST, builder: 'list', when: [], slots: [valueSlot([{ at: [LIST, 'value'], kinds: [WORD], many: true }], true)], presets: [], modifiers: {} }] },
		'element.word': { root: true, arms: [{ kind: WORD, builder: 'word', when: [], slots: [], presets: [], modifiers: {} }] }
	}
};
const builders = {
	host: ({ value }: { readonly value: unknown }) => ({ $type: HOST, value }),
	list: ({ value }: { readonly value: unknown }) => ({ $type: LIST, value }),
	word: () => ({ $type: WORD }),
	box: (...items: readonly unknown[]) => ({ $type: BOX, items })
};
const build = portableBuilder({ language: 'g', table, builders, kindName: (kind) => KINDS[kind], readsAs: () => true });
const word = { $path: 'element.word' };

describe('a slot that takes one item directly, or two or more in a list', () => {
	it('builds an item given alone in its direct place', () => {
		expect(build({ $path: 'element.host', value: word } as never)).toEqual({ $type: HOST, value: { $type: WORD } });
	});

	it('builds two items in the list, and refuses a list of one', () => {
		expect(build({ $path: 'element.host', value: [word, word] } as never)).toEqual({ $type: HOST, value: { $type: BOX, items: [{ $type: WORD }, { $type: WORD }] } });
		expect(() => build({ $path: 'element.host', value: [word] } as never)).toThrow('portable build: element.host: value requires at least two elements');
	});
});

it('refuses an item given alone where the slot takes only a list of two or more', () => {
	expect(() => build({ $path: 'element.list', value: word } as never)).toThrow('portable build: element.list: value requires at least two elements');
});
