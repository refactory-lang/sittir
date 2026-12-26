import { describe, expect, it } from 'vitest';
import { configEmitInput } from '../config.ts';
import { descriptorEmitInput, indexEmitInput } from '../index-file.ts';
import { reparseHostsEmitInput } from '../reparse-hosts.ts';
import { REPARSE_HOST_PRIORITY } from '../../dsl/wire/reparse-hosts.ts';

describe('configEmitInput', () => {
	it.each([true, false])('states whether the grammar is stable: %s', (stable) => {
		expect(configEmitInput({ grammar: 'rust', stable })).toEqual({ stable });
	});
});

describe('indexEmitInput', () => {
	it('states nothing: every grammar writes the same module', () => {
		expect(indexEmitInput()).toEqual({});
	});
});

describe('descriptorEmitInput', () => {
	it('states the grammar, its api type and its file types', () => {
		expect(descriptorEmitInput({ grammar: 'rust', nodeMap: { fileTypes: ['rs'] } as never })).toEqual({ grammar: 'rust', api: 'RustAPI', fileTypes: ['rs'] });
	});

	it('states no file types for a grammar whose model has none', () => {
		expect(descriptorEmitInput({ grammar: 'regex', nodeMap: { fileTypes: [] } as never }).fileTypes).toEqual([]);
	});

	it("names the portable surface's and guards' modules for a bound grammar", () => {
		expect(descriptorEmitInput({ grammar: 'rust', nodeMap: { fileTypes: ['rs'] } as never, portable: true }).portable).toEqual({ surface: './portable/index.js', is: './portable/is.js', map: { module: './portable/map.js', name: 'RustMap' } });
	});
});

describe('reparseHostsEmitInput', () => {
	it('is absent for a grammar without reparse hosts', () => {
		expect(reparseHostsEmitInput(undefined)).toBeUndefined();
	});

	it('states the hosts, with the default priority and no gated kinds', () => {
		expect(reparseHostsEmitInput({ hosts: { block: 'fn f() $0' } })).toEqual({ hosts: { block: 'fn f() $0' }, priority: REPARSE_HOST_PRIORITY, gated: [] });
	});

	it("keeps the grammar's own priority and gated kinds", () => {
		expect(reparseHostsEmitInput({ hosts: {}, priority: ['block'], gated: ['match_arm'] })).toEqual({ hosts: {}, priority: ['block'], gated: ['match_arm'] });
	});
});
