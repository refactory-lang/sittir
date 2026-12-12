import { describe, expect, it } from 'vitest';
import { FULL_PIPELINE_TIMEOUT } from '../../__tests__/helpers/timeouts.ts';
import { allGrammars, grammarPackage } from '../../grammars.ts';
import { evaluatePackage } from '../../dsl/evaluate-package.ts';
import { copyBaseOf } from '../../dsl/automatic-variants.ts';
import { contentKeysOf, fieldContentsOf, judgeFields, recordedRenames, type FieldContents } from '../../__tests__/helpers/reauthored-fields.ts';

const symbolsOf = (rule: unknown, out = new Set<string>()): Set<string> => {
	if (Array.isArray(rule)) rule.forEach((r) => symbolsOf(r, out));
	else if (rule !== null && typeof rule === 'object') {
		const r = rule as Record<string, unknown>;
		if (r.type === 'SYMBOL') out.add(r.name as string);
		Object.values(r).forEach((v) => symbolsOf(v, out));
	}
	return out;
};

describe('a reauthored rule', () => {
	for (const grammar of allGrammars()) {
		it(`${grammar}: keeps every field its upstream rule declares, in itself, the rules it mints or the upstream rules the layer reauthors`, async () => {
			const raw = await evaluatePackage(grammarPackage(grammar));
			const upstream = raw.stages?.raw.grammar.rules ?? {};
			const baseOf = copyBaseOf(raw.splitFrom);
			const dropped = Object.entries(raw.ruleCauses ?? {}).flatMap(([name, declaration]) => {
				if (declaration.kind !== 'reauthored' || !(name in upstream)) return [];
				const kept: FieldContents = new Map();
				const pending = [name];
				const seen = new Set(pending);
				for (let rule = pending.pop(); rule !== undefined; rule = pending.pop()) {
					fieldContentsOf(raw.rules[rule], kept, baseOf);
					for (const ref of symbolsOf(raw.rules[rule])) {
						if (seen.has(ref) || !(ref in raw.rules) || (ref in upstream && raw.ruleCauses?.[ref]?.kind !== 'reauthored')) continue;
						seen.add(ref);
						pending.push(ref);
					}
				}
				const literalPatched = new Set(
					(raw.patchSites ?? []).filter((site) => site.form === 'literal').map((site) => site.ownerKind)
				);
				const unfielded = new Set<string>();
				if ([...seen].some((rule) => literalPatched.has(rule))) for (const rule of seen) contentKeysOf(raw.rules[rule], unfielded, baseOf);
				const renames = recordedRenames(upstream[name], (raw.patchSites ?? []).filter((site) => site.ownerKind === name));
				const declared = Object.entries(declaration.fields ?? {}).map(([path, to]) => ({ path, form: 'field' as const, name: to }));
				const moved = new Set(recordedRenames(upstream[name], declared).keys());
				const refusedForms = declaration.causes
					.filter((declared) => declared.cause === 'accepts-invalid-syntax')
					.flatMap((declared) => declared.witnesses ?? [])
					.filter((witness) => witness.kind === name)
					.map((witness) => witness.form);
				return judgeFields(fieldContentsOf(upstream[name]), kept, unfielded, renames, moved, refusedForms).dropped.map((field) => `${name}.${field}`);
			});
			expect(dropped).toEqual([]);
		}, FULL_PIPELINE_TIMEOUT);
	}
});
