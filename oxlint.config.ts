import { defineConfig } from 'oxlint';
import { allGrammars } from './packages/codegen/src/grammars.ts';

export default defineConfig({
	$schema: './node_modules/oxlint/configuration_schema.json',
	plugins: ['typescript', 'unicorn', 'oxc', 'import'],
	categories: {
		correctness: 'error'
	},
	rules: {
		'only-used-in-recursion': 'off',
		// Enforced per-directory below, not repo-wide: the generated grammar
		// packages are acyclic, the codegen compiler is not yet.
		'import/no-cycle': 'off'
	},
	overrides: [
		{
			// The generated grammar packages are acyclic and must stay that
			// way. Node construction reaches the render engine through
			// utils -> boundary, so a back-edge into wrap or factories would
			// leave module init reading half-built exports as `undefined` —
			// which surfaces as an opaque "cannot read properties of
			// undefined", not as an import error.
			files: allGrammars().map((grammar) => `packages/${grammar}/src/**`),
			rules: {
				'import/no-cycle': 'error',
				// The generated text-leaf guards embed each grammar's own lexer
				// patterns, which name control code points on purpose (a range such
				// as `[^\x00-\x1F\s]` has no control-free spelling).
				'no-control-regex': 'off'
			}
		},
		{
			// A descriptor imports its own module namespace: that namespace is
			// the language, which its guards compare a node's engine against
			// and its createEngine hands to the engine. It reads no export at
			// module init. Any other module importing a descriptor still gets
			// the cycle check.
			files: ['packages/*/src/descriptor.ts'],
			rules: {
				'import/no-cycle': 'off'
			}
		},
		{
			// Each kind namespace declares an unexported `NonEmptySlots` proof
			// that only type-check reads: it fails to compile when a non-empty
			// list's surface accepts `[]`.
			files: ['packages/*/src/types.ts'],
			rules: {
				'no-unused-vars': ['error', { varsIgnorePattern: '^NonEmptySlots$' }]
			}
		},
		{
			// The portable build imports `NarrowingMember`, the key a fold's
			// narrowed surface carries, so that the declaration of an export
			// whose inferred type holds that key can name it. Only declaration
			// emit reads it.
			files: ['packages/*/src/portable/build.ts'],
			rules: {
				'no-unused-vars': ['error', { varsIgnorePattern: '^NarrowingMember$' }]
			}
		},
		{
			// The generated reader gives every arm function one parameter list, binds
			// every route's candidate and fit test before any test reads it, and emits
			// a path function per literal kind whether or not a dispatch reads it, so
			// each arm leaves some of them unread. The emitter does not yet drop an
			// unread binding; until it does, these named identifiers are exempt.
			files: ['packages/*/src/portable/project.ts'],
			rules: {
				'no-unused-vars': [
					'error',
					{
						varsIgnorePattern: '^(pathOf|pathOfId\\d+|element|meaningFacets|kinds\\d+|node_\\w+|.+_(has\\d+|value))$',
						argsIgnorePattern: '^(node|position|element|held|placed|carried|mode|extra|fit\\d+_at)$'
					}
				]
			}
		},
		{
			// Every vocabulary kind interface declares the grammar map `G` and
			// its path `K`, and declaration merging needs the same parameters
			// on every declaration of a kind, including ones that read neither.
			files: ['packages/types/src/vocabulary/**'],
			rules: {
				'no-unused-vars': ['error', { varsIgnorePattern: '^(G|K)$' }]
			}
		},
		{
			// A pending write or create is PromiseLike on purpose: awaiting
			// it is what commits it.
			files: ['packages/common/src/pending.ts'],
			rules: {
				'unicorn/no-thenable': 'off'
			}
		}
	],
	env: {
		builtin: true
	},
	ignorePatterns: [
		'scratch/**',
		'scratchpad/**',
		// Probes committed with their design: a record, not project source.
		'docs/superpowers/probes/**',
		'**/tests/nodes.test.ts',
		'**/.sittir/**',
		'specs/**',
		'node_modules/',
		'dist/',
		'target/',
		'.agents/**',
		'.claude/**',
		'.specify/**',
		'**/grammar.sittir.ts',
		'**/grammar.bindings.ts',
		'tests/format-roundtrip/fixtures/**',
		// Render fixtures for emit-factory-source: deliberately not real code.
		'packages/tools/tests/emit/__fixtures__/**',
		'archive/**'
	]
});
