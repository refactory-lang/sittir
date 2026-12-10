import { describe, expect, it } from 'vitest';
import { compileGrammar } from '../compile.ts';
import { loadPackageIdTables } from '../generated-metadata.ts';
import { NO_JOINS } from '../model/join-seams/index.ts';
import { AbstractAssembledCompound, AssembledList, storageNodeOf } from '../model/node-map.ts';
import type { NodeMap } from '../types.ts';
import { resolveRenderRules, whitespaceTextOf } from '../model/render-rules.ts';
import { collectSitePreferences } from '../model/site-preferences.ts';
import { collectKindEntries } from '../../emitters/kind-discriminant.ts';
import { stampStaticSpacing } from '../../emitters/templates.ts';
import { allGrammars, grammarPackage } from '../../grammars.ts';
import { FULL_PIPELINE_TIMEOUT } from '../../__tests__/helpers/timeouts.ts';

const compiled = async (grammar: string) => {
	const pkg = grammarPackage(grammar);
	return compileGrammar({ package: pkg, generatedIdTables: await loadPackageIdTables(pkg) });
};

const listsOf = (nodeMap: NodeMap): AssembledList[] =>
	[...nodeMap.nodes.values()].flatMap((node) => {
		const storage = storageNodeOf(node);
		return storage === node && storage instanceof AssembledList ? [storage] : [];
	});

describe('the stamps a compiled model holds', () => {
	it.each([
		['python', 'string_start'],
		['rust', 'raw_string_literal_start']
	])('answers config slots for the delimiter token of %s', async (grammar, kind) => {
		const { nodeMap } = await compiled(grammar);
		const node = storageNodeOf(nodeMap.nodes.get(kind));
		if (!(node instanceof AbstractAssembledCompound)) throw new Error(`${kind} is not a compound`);
		expect(node.configSlots.map((slot) => slot.name)).toEqual(['prefix']);
	}, FULL_PIPELINE_TIMEOUT);

	it.each(allGrammars())('holds every declared list arm of %s before the renderer resolves its sites', async (grammar) => {
		const { nodeMap, raw, generatedIdTables } = await compiled(grammar);
		const arms = () => listsOf(nodeMap).map((list) => [list.kind, list.resolvedDelimiterArm, list.resolvedSeparatorArm]);
		const held = arms();
		const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
		const renderRules = resolveRenderRules(
			{ nodeMap, kindEntries, options: raw.options, whitespaceText: whitespaceTextOf(raw.renderAs, nodeMap) },
			(spaced) => stampStaticSpacing(nodeMap, grammar, spaced, kindEntries, NO_JOINS)
		).seamed;
		const sites = collectSitePreferences({ nodeMap, kindEntries, renderRules, options: raw.options });
		const armOf = (list: AssembledList, source: 'delimiter' | 'separator') =>
			sites.find((site) => site.source === source && storageNodeOf(nodeMap.nodes.get(site.kind)) === list)?.defaultArm;
		expect(held).toEqual(listsOf(nodeMap).map((list) => [list.kind, armOf(list, 'delimiter'), armOf(list, 'separator')]));
	}, FULL_PIPELINE_TIMEOUT);
});
