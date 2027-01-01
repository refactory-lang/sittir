import { describe, expect, it } from 'vitest';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import type { FieldIdsEmitInput, KindIdsEmitInput } from '../../inputs/id-tables.ts';
import { emitThroughPin } from './support.ts';

const written = (input: FieldIdsEmitInput): string => {
	const { text, diagnostics } = emitThroughPin('src/render/field_ids.rs', input);
	expect(diagnostics).toEqual([]);
	return text!;
};

const HEAD = '// @generated from packages/rust/.smtree/src/parser.c - do not hand-edit.\n\nuse ::semmetree_core::types::FieldId;\n';

describe.skipIf(!isBootstrapped(bootstrapDir()))('the field id module through the pinned builders', () => {
	it('writes the header, the type it names and one constant per field', () => {
		expect(
			written({
				grammar: 'rust',
				fields: [
					{ name: 'NAME', id: 1 },
					{ name: 'RETURN_TYPE', id: 3 }
				]
			})
		).toBe(`${HEAD}\npub const NAME: FieldId = FieldId(1);\npub const RETURN_TYPE: FieldId = FieldId(3);\n`);
	});

	it('writes the header and the import alone for a grammar with no fields', () => {
		expect(written({ grammar: 'rust', fields: [] })).toBe(HEAD);
	});
});

const KIND_IDS: KindIdsEmitInput = {
	grammar: 'rust',
	kinds: [
		{ name: 'IDENTIFIER', id: 1 },
		{ name: 'ERROR', id: 65535 }
	],
	errorConstant: 'ERROR',
	surface: { lists: [1, 2], wrappers: [], units: [3], layout: [], indent: 0, dedent: 0, inner: [1], namedExtras: true },
	roots: [1],
	claimed: [1, 3, 4, 5, 7, 8],
	folded: [
		{ display: 1, grammarIds: [22, 38] },
		{ display: 8, grammarIds: [29] }
	],
	names: [
		{ id: 1, shown: 'identifier', kind: 'identifier' },
		{ id: 2, shown: '"\\\n\u0000', kind: 'escaped' }
	]
};

const kindIds = (input: KindIdsEmitInput): string => {
	const { text, diagnostics } = emitThroughPin('src/render/kind_ids.rs', input);
	expect(diagnostics).toEqual([]);
	return text!;
};

describe.skipIf(!isBootstrapped(bootstrapDir()))('the kind id module through the pinned builders', () => {
	it('writes the constants, the error assertion and the surface and root kinds', () => {
		const text = kindIds(KIND_IDS);
		expect(text).toContain("// @generated from packages/rust/.smtree/src/parser.c - do not hand-edit.\n// Per-kind numeric ID constants matching the TS-side `TSKindId` enum.\n//\n");
		expect(text).toContain('\n\nuse ::semmetree_core::types::KindId;\n\npub const IDENTIFIER: KindId = KindId(1);\npub const ERROR: KindId = KindId(65535);\n\nconst _: () = assert!(ERROR.get() == KindId::ERROR.get());\n\n/// The surface kinds:');
		expect(text).toContain(
			'pub const SURFACE_KINDS: ::semmetree_core::trivia_table::SurfaceKinds = ::semmetree_core::trivia_table::SurfaceKinds { lists: &[KindId(1), KindId(2)], wrappers: &[], units: &[KindId(3)], layout: &[], indent: KindId(0), dedent: KindId(0), inner: &[KindId(1)], named_extras: true, };\n'
		);
		expect(text).toContain("/// The grammar's root kinds: a render whose root is one of them is a document.\npub const ROOT_KINDS: &[KindId] = &[KindId(1)];\n");
	});

	it('writes each run of claimed ids as one pattern, and every name with its escapes and its kind', () => {
		const text = kindIds(KIND_IDS);
		expect(text).toContain(
			'#[must_use]\npub fn decided_kind(grammar: KindId, display: KindId) -> KindId {\n    match (grammar.0, display.0) {\n        (_, 1 | 3..=5 | 7 | 8) => display,\n        (22 | 38, 1) => display,\n        (29, 8) => display,\n        _ => grammar,\n    }\n}\n'
		);
		expect(text).toContain('    match id.0 {\n        1 => "identifier", // "identifier"\n        2 => "\\"\\\\\\n\\u{0}", // "escaped"\n        _ => "<unknown>",\n    }\n}\n');
	});

	it('writes a kind id table with nothing claimed, folded or named', () => {
		const text = kindIds({ ...KIND_IDS, claimed: [], folded: [], names: [] });
		expect(text).toContain('pub fn decided_kind(grammar: KindId, _display: KindId) -> KindId {\n    grammar\n}\n');
		expect(text).toContain('match id.0 {\n        _ => "<unknown>",\n    }');
	});
});
