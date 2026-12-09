import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const CODEGEN_SRC = join(HERE, '..', '..'); // packages/codegen/src
const TOOLS_SRC = join(HERE, '..', '..', '..', '..', 'tools', 'src'); // packages/tools/src

// Restricted real-shape identifiers. `makeRuleMetadata` (write) is NOT
// listed — it is the unrestricted construct seam (see module header).
const READER_MODULES = ['annotations'];

/** Exports that take or return a rule, or an opaque bag, and never a readable one. */
const RULE_WRITERS = ['mergeAnnotations', 'mergeOwnAnnotations', 'aliasedAnnotations', 'makeAnnotations', 'withAnnotations', 'withOwnAnnotations', 'withEmptyChoices', 'withHoistedAnnotation', 'withoutDefinedBy', 'withoutSelfVariant'];
const RESTRICTED_NAMES = READER_MODULES.flatMap((module) =>
	[...readFileSync(join(CODEGEN_SRC, 'dsl', `${module}.ts`), 'utf8').matchAll(/^export (?:async )?(?:function|const|interface|type|class) (\w+)/gm)]
		.map((match) => match[1]!)
		.filter((name) => !RULE_WRITERS.includes(name))
);

/** Directories/files (relative to `packages/codegen/src`) sanctioned to
 *  import the restricted real-shape accessors: enrich, wire (incl. transform
 *  machinery — the DSL's override-patch resolver). `.test.ts` files are
 *  exempted separately above, so they don't need an entry here. */
const SANCTIONED_CODEGEN_DIRS = ['dsl/', 'compiler/diagnostics/', 'compiler/assemble.ts', 'compiler/model/'];

/** Diagnostics-emission surface under packages/tools/src — validator +
 *  probe + discover modules read facts to REPORT, never to drive codegen. */
const SANCTIONED_TOOLS_DIRS = ['validate/', 'probe/', 'discover/'];

/**
 * Explicit, individually-justified exceptions outside the sanctioned dirs.
 * Each entry MUST cite the reason and a follow-up pointer — this list is
 * the ONLY escape hatch; anything else failing the scan is a real
 * violation to fix, not to allowlist.
 *
 * Empty as of debt PR-0c: the last exception (`emitters/templates.ts`'s
 * §D-2a spacing stopgap) was converted to a structural read
 * (`RuleBase.splicedBody`, a declared top-level flag — see that field's doc
 * comment in types/rule.ts) and no longer imports `readRuleMetadata`. The
 * gate is exception-free; any future entry here needs the same bar this one
 * met (individually justified, with a tracked follow-up) before landing.
 */
const ALLOWLIST: ReadonlyMap<string, string> = new Map([
	['bindings/grammar-bindings.ts', 'the bindings compiler reads the group-lift helpers until it leaves the compiler project'],
	['bindings/input.ts', 'the bindings compiler reads the group-lift helpers until it leaves the compiler project']
]);

function walk(dir: string, out: string[]): void {
	for (const name of readdirSync(dir)) {
		if (name === 'node_modules' || name === 'dist') continue;
		const full = join(dir, name);
		const st = statSync(full);
		if (st.isDirectory()) {
			walk(full, out);
		} else if (name.endsWith('.ts')) {
			out.push(full);
		}
	}
}

function importsRestrictedNames(source: string): string[] {
	const modulePath = String.raw`['"][^'"]*annotations\.ts['"]`;
	const named = new RegExp(String.raw`(?:import|export)\s+(?:type\s+)?\{([^}]*)\}\s+from\s+${modulePath}`, 'g');
	const namespace = new RegExp(String.raw`(?:import|export)\s+(?:type\s+)?\*\s+(?:as\s+\w+\s+)?from\s+${modulePath}|import\s+(?:type\s+)?\*\s+as\s+\w+\s+from\s+${modulePath}`);
	const hits: string[] = [];
	let m: RegExpExecArray | null;
	while ((m = named.exec(source)) !== null) {
		const names = m[1]!.split(',').map((s) => s.replace(/^\s*type\s+/, '').trim().split(/\s+as\s+/)[0]!.trim());
		for (const n of names) {
			if (RESTRICTED_NAMES.includes(n)) hits.push(n);
		}
	}
	if (namespace.test(source)) hits.push('*');
	return hits;
}

describe('dsl/annotations.ts layering gate', () => {
	it('every reader of the rule bag is imported ONLY from sanctioned dirs, tests, or the explicit allowlist', () => {
		const files: string[] = [];
		walk(CODEGEN_SRC, files);
		try {
			walk(TOOLS_SRC, files);
		} catch {
			// packages/tools/src may not exist in every checkout context —
			// the codegen-side scan is the load-bearing half of this gate.
		}

		const violations: string[] = [];
		for (const file of files) {
			const relCodegen = relative(CODEGEN_SRC, file);
			const relTools = relative(TOOLS_SRC, file);
			const isUnderCodegen = !relCodegen.startsWith('..');
			const relPath = isUnderCodegen ? relCodegen : relTools;

			const source = readFileSync(file, 'utf8');
			const hits = importsRestrictedNames(source);
			if (hits.length === 0) continue;

			// The module's own definition file is exempt (it doesn't import
			// itself, but guard anyway for robustness).
			if (relPath === 'dsl/annotations.ts') continue;
			// Test files are legitimate diagnostics-adjacent readers.
			if (relPath.endsWith('.test.ts') || relPath.endsWith('.test-d.ts')) continue;

			const sanctioned = isUnderCodegen
				? SANCTIONED_CODEGEN_DIRS.some((d) => relPath.startsWith(d))
				: SANCTIONED_TOOLS_DIRS.some((d) => relPath.startsWith(d));
			if (sanctioned) continue;

			if (ALLOWLIST.has(relPath)) continue;

			violations.push(`${relPath} imports [${hits.join(', ')}] — not sanctioned, not allowlisted`);
		}

		expect(violations).toEqual([]);
	});


	it('sees a renamed import, a namespace import and a re-export of a reader', () => {
		const reader = RESTRICTED_NAMES[0]!;
		expect(importsRestrictedNames(`import { ${reader} as inspect } from '../dsl/annotations.ts';`)).toEqual([reader]);
		expect(importsRestrictedNames(`import * as bag from '../dsl/annotations.ts';`)).toEqual(['*']);
		expect(importsRestrictedNames(`export { ${reader} } from '../dsl/annotations.ts';`)).toEqual([reader]);
		expect(importsRestrictedNames("import { makeAnnotations } from '../dsl/annotations.ts';")).toEqual([]);
	});
});
