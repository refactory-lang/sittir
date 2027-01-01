import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cellFormatOf, packedSite, unpackedSite, type NodeIdFormat } from '../src/record-cell.ts';
import { getActiveBackend } from '../../rust/src/backend.ts';

const fixture = JSON.parse(readFileSync(new URL('../../../rust/crates/semmetree-core/src/arena/cell-forms.json', import.meta.url), 'utf8')) as {
	readonly packedSites: readonly { readonly site: readonly [number, number] | null; readonly packed: number }[];
};

function nodeIdFormat(): NodeIdFormat {
	const status = getActiveBackend();
	if (status.name !== 'native') throw new Error(`native backend unavailable: ${status.reason}`);
	const format = cellFormatOf(status.native);
	if (format === undefined) throw new Error('the addon has no record codec');
	return format.nodeId;
}

describe('a packed site', () => {
	it("packs and unpacks each site at the limits of a node's id as the native codec packs it", () => {
		const format = nodeIdFormat();
		for (const { site, packed } of fixture.packedSites) {
			expect(packedSite(site ?? undefined, format)).toBe(packed);
			if (site !== null) expect(unpackedSite(packed, format)).toEqual(site);
		}
	});

	it('refuses a word or an item no node id holds, a fraction among them', () => {
		const format = nodeIdFormat();
		for (const word of [0, -1, 1.5, 2 ** format.wordBits, Number.NaN]) expect(() => packedSite([word, 0], format)).toThrow(`a site names word ${word},`);
		for (const item of [-1, 1.5, Number.NaN]) expect(() => packedSite([2, item], format)).toThrow(`a site names item ${item}, which is no whole number`);
		expect(() => packedSite([2, 2 ** format.itemBits], format)).toThrow(`at item ${2 ** format.itemBits}, past the`);
	});
});
