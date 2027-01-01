import { join } from 'node:path';
import { NO_JOINS } from '@semmetree/model/join-seams';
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

const sourceSpecifiers = (text: string): string => text.replace(/(from ['"]\.\.?\/[^'"]+)\.js(['"])/g, '$1.ts$2');

export async function typeProbe(pkg: EmittedPackage, probe: string): Promise<TypeCheckDiagnostic[]> {
	return probeDiagnostics(
		{
			extends: join(REPO_ROOT, 'tsconfig.json'),
			sources: {
				'types.ts': sourceSpecifiers(printTypesInput(pkg.types)),
				'types-internal.ts': sourceSpecifiers(printTypesInput(pkg.typesInternal)),
				'kinds.ts': sourceSpecifiers(emitThroughPin('src/kinds.ts', pkg.kinds).text!),
				'is.ts': sourceSpecifiers(emitThroughPin('src/is.ts', pkg.is).text!),
				'objects/build.ts': sourceSpecifiers(pkg.factories),
				'objects/views.ts': sourceSpecifiers(pkg.objectViews),
				'factories/data.ts': sourceSpecifiers(pkg.factoriesData),
				'factories/with.ts': sourceSpecifiers(pkg.factoriesWith),
				'factories.ts': "export * from './objects/build.ts';",
				...(pkg.optionSlots === undefined ? {} : { 'factories/option-slots.ts': sourceSpecifiers(pkg.optionSlots) }),
				'factories/coerce.ts': sourceSpecifiers(coerceText(pkg.from)),
				'from.ts': "export * from './factories/coerce.ts';",
				'factories/raw.ts': sourceSpecifiers(pkg.factoriesDispatch),
				'ir.ts': IR_STAND_IN,
				'probe.ts': probe
			}
		},
		REPO_ROOT
	);
}
