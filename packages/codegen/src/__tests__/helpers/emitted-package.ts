import { join } from 'node:path';
import { NO_JOINS } from '@sittir/model/join-seams';
import { resolveRenderRules, whitespaceTextOf } from '../../compiler/model/render-rules.ts';
import { collectKindEntries } from '../../compiler/model/kind-discriminant.ts';
import { collectSitePreferences } from '../../compiler/model/site-preferences.ts';
import { computeNodeSCC } from '../../compiler/scc.ts';
import { emitAll, type EmitAllResult } from '../../emitters/emit.ts';
import { optionSlotsEmitInput } from '../../emitters/option-slots.ts';
import { emitThroughPin } from '../../emitters/pinned/__tests__/support.ts';
import { stampStaticSpacing } from '../../emitters/templates.ts';
import { printTypesInput } from '../../emitters/types.ts';
import { REPO_ROOT } from '../../grammars.ts';
import { probeDiagnostics, type TypeCheckDiagnostic } from '../../typecheck.ts';
import { assemblePredicted, rawIdTablesOf, withFixtureLexicalRanks } from './linked.ts';
import { coerceText } from './emit-from.ts';
import { evaluateTempGrammar } from './temp-grammar.ts';
import { IR_STAND_IN } from './ir-stand-in.ts';

export type EmittedPackage = EmitAllResult & { readonly optionSlots: string | undefined };

export async function emitted(grammar: { rules: readonly string[]; options: string }): Promise<{ factories: string; loose: string; pkg: EmittedPackage }> {
	const raw = await evaluateTempGrammar({ extras: '/\\s/', rules: grammar.rules.join(', ') }, grammar.options);
	const { nodeMap, generatedIdTables } = assemblePredicted(raw, withFixtureLexicalRanks(rawIdTablesOf(raw)));
	nodeMap.scc = computeNodeSCC(nodeMap);
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const rulesConfig = { nodeMap, kindEntries, options: raw.options, whitespaceText: whitespaceTextOf(raw.renderAs, nodeMap) };
	const renderRules = resolveRenderRules(rulesConfig, (spaced) => stampStaticSpacing(nodeMap, 'demo', spaced, kindEntries, NO_JOINS)).seamed;
	collectSitePreferences({ nodeMap, kindEntries, renderRules, options: raw.options });
	const pkg = emitAll({ grammar: 'demo', nodeMap, generatedIdTables, joins: NO_JOINS, options: raw.options, renderAs: raw.renderAs, triviaKinds: [] });
	const optionSlots = optionSlotsEmitInput(nodeMap, kindEntries);
	return { factories: pkg.factories, loose: coerceText(pkg.from), pkg: { ...pkg, optionSlots: optionSlots === undefined ? undefined : emitThroughPin('src/factories/option-slots.ts', optionSlots).text! } };
}

const flatSpecifiers = (text: string): string => text.replace(/from ['"](?:\.\.?\/)+([^'"]+)\.js['"]/g, "from './$1.ts'");

export async function typeProbe(pkg: EmittedPackage, probe: string): Promise<TypeCheckDiagnostic[]> {
	return probeDiagnostics(
		{
			extends: join(REPO_ROOT, 'tsconfig.json'),
			sources: {
				'types.ts': flatSpecifiers(printTypesInput(pkg.types)),
				'types-internal.ts': flatSpecifiers(printTypesInput(pkg.typesInternal)),
				'kinds.ts': flatSpecifiers(emitThroughPin('src/kinds.ts', pkg.kinds).text!),
				'is.ts': flatSpecifiers(emitThroughPin('src/is.ts', pkg.is).text!),
				'objects.ts': flatSpecifiers(pkg.factories),
				'data.ts': flatSpecifiers(pkg.factoriesData),
				'with.ts': flatSpecifiers(pkg.factoriesWith),
				'factories.ts': "export * from './objects.ts';",
				...(pkg.optionSlots === undefined ? {} : { 'option-slots.ts': flatSpecifiers(pkg.optionSlots) }),
				'from.ts': flatSpecifiers(coerceText(pkg.from)),
				'raw.ts': flatSpecifiers(pkg.factoriesDispatch),
				'ir.ts': IR_STAND_IN,
				'probe.ts': probe
			}
		},
		REPO_ROOT
	);
}
