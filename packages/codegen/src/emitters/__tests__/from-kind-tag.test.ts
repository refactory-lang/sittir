import { describe, expect, it } from 'vitest';
import { emitFrom } from '../../__tests__/helpers/emit-from.ts';
import { makeMinimalNodeMap, withGeneratedIdTables } from '../../__tests__/helpers/node-map-fixtures.ts';

describe('a `$type` tag is a kind id', () => {
	const emitted = emitFrom({ grammar: 'synth', ...withGeneratedIdTables((kindEntries) => makeMinimalNodeMap(kindEntries))});

	it('keeps no name reading and no supertype default arm', () => {
		expect(emitted).not.toContain('_kindNameOf');
		expect(emitted).not.toContain('_SUPERTYPE_KIND_TAGS');
	});

	it('hands the shared resolvers its kind names and bare-accept rows, and reads no `kind` key itself', () => {
		expect(emitted).toContain('kindNames: KIND_NAMES,');
		expect(emitted).toContain('bareAccepts: _BARE_ACCEPTS,');
		expect(emitted).not.toContain('"kind" in');
	});
});
