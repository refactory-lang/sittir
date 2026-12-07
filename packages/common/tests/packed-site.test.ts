import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cellFormatOf, packedSite, unpackedSite, type NodeIdFormat } from '../src/record-cell.ts';
import { getActiveBackend } from '../../rust/src/backend.ts';

const fixture = JSON.parse(readFileSync(new URL('../../../rust/crates/sittir-core/src/arena/cell-forms.json', import.meta.url), 'utf8')) as {
	readonly linkLimits: { readonly read: readonly { readonly site: readonly [number, number] | null; readonly words: readonly number[] }[] };
};

function nodeIdFormat(): NodeIdFormat {
	const status = getActiveBackend();
	if (status.name !== 'native') throw new Error(`native backend unavailable: ${status.reason}`);
	const format = cellFormatOf(status.native);
	if (format === undefined) throw new Error('the addon has no record codec');
	return format.nodeId;
}

describe('a packed site', () => {
	it("packs and unpacks each site at the limits of a node's id as a link record holds it", () => {
		const format = nodeIdFormat();
		for (const { site, words } of fixture.linkLimits.read) {
			expect(packedSite(site ?? undefined, format)).toBe(words[2]);
			if (site !== null) expect(unpackedSite(words[2]!, format)).toEqual(site);
		}
	});

	it('refuses a word or an item no node id holds, a fraction among them', () => {
		const format = nodeIdFormat();
		for (const word of [0, -1, 1.5, 2 ** format.wordBits, Number.NaN]) expect(() => packedSite([word, 0], format)).toThrow(`a site names word ${word},`);
		for (const item of [-1, 1.5, Number.NaN]) expect(() => packedSite([2, item], format)).toThrow(`a site names item ${item}, which is no whole number`);
		expect(() => packedSite([2, 2 ** format.itemBits], format)).toThrow(`at item ${2 ** format.itemBits}, past the`);
	});
});
