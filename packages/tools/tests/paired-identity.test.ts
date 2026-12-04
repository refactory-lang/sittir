import { describe, expect, it } from 'vitest';
import type { Version } from '../src/profile/paired-gate.ts';
import { judgeIdentity, type IdentityRun } from '../src/profile/paired-identity.ts';

const versions: readonly Version[] = [
	{ name: 'base', tree: '/t/base', storage: 'object' },
	{ name: 'master', tree: '/t/master', storage: 'object' },
	{ name: 'feature', tree: '/t/feature', storage: 'object' },
	{ name: 'feature-arena', tree: '/t/feature', storage: 'arena' }
];

const ran = (version: string, rendered: string, edit = 'e', leaves = '3'): IdentityRun => ({
	version,
	kind: 'corpus',
	grammar: 'regex',
	byEntry: [{ name: 'alternation', rendered, edits: { term: edit } }],
	facts: { leaves }
});

const all = (rendered: Partial<Record<string, string>> = {}) => versions.map((v) => ran(v.name, rendered[v.name] ?? 'r'));

describe('the identity rule', () => {
	it('passes versions that all hold the base', () => {
		const verdict = judgeIdentity(versions, 'base', all());
		expect(verdict.mismatches).toEqual([]);
		expect(verdict.differs).toEqual([]);
	});

	it('names a version holding other output than the identity tree, by grammar, entry and key', () => {
		const verdict = judgeIdentity(versions, 'base', all({ master: 'x' }));
		expect(verdict.mismatches).toEqual([{ version: 'master', kind: 'corpus', grammar: 'regex', against: 'base', apart: [{ entry: '#0 alternation', key: 'render' }] }]);
	});

	it('lets a version hold the base only where the identity tree differs from it, listing those entries', () => {
		const verdict = judgeIdentity(versions, 'feature', all({ feature: 'new', 'feature-arena': 'new' }));
		expect(verdict.mismatches).toEqual([]);
		expect(verdict.differs).toEqual([{ kind: 'corpus', grammar: 'regex', entry: '#0 alternation', key: 'render' }]);
		expect(verdict.held).toEqual([
			{ version: 'base', atIdentity: 0, atBase: 1 },
			{ version: 'master', atIdentity: 0, atBase: 1 },
			{ version: 'feature', atIdentity: 1, atBase: 0 },
			{ version: 'feature-arena', atIdentity: 1, atBase: 0 }
		]);
	});

	it('fails a version holding neither', () => {
		const verdict = judgeIdentity(versions, 'feature', all({ feature: 'new', 'feature-arena': 'new', master: 'third' }));
		expect(verdict.mismatches.map((m) => m.version)).toEqual(['master']);
	});

	it('holds a tree read in arena storage to the same tree in object storage', () => {
		const verdict = judgeIdentity(versions, 'feature', all({ feature: 'new' }));
		expect(verdict.mismatches.map((m) => [m.version, m.against])).toEqual([['feature-arena', 'feature']]);
	});

	it('holds every run of a version to its first, whole-batch facts and missing keys included', () => {
		const verdict = judgeIdentity(versions, 'base', [...all(), ran('master', 'r', 'e', '4')]);
		expect(verdict.mismatches).toEqual([{ version: 'master', kind: 'corpus', grammar: 'regex', against: 'its first run', apart: [{ entry: 'batch', key: 'leaves' }] }]);
		const gone = judgeIdentity(versions, 'base', [...all().slice(0, 3), { ...ran('feature-arena', 'r'), byEntry: [] }]);
		expect(gone.mismatches[0]!.apart.map((a) => a.key)).toEqual(['render', 'edit term']);
	});

	it('refuses an identity that names no measured version', () => {
		expect(() => judgeIdentity(versions, 'other', all())).toThrow('--identity other');
	});
});
