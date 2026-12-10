import { describe, expect, it } from 'vitest';
import { compileGrammar } from '../compile.ts';
import { loadPackageIdTables } from '../generated-metadata.ts';
import { NO_JOINS } from '../model/join-seams/index.ts';
import { AbstractAssembledCompound, AssembledList, AssembledSupertype, storageNodeOf } from '../model/node-map.ts';
import type { NodeMap } from '../types.ts';
import { resolveRenderRules, whitespaceTextOf } from '../model/render-rules.ts';
import { collectSitePreferences, registerOptions } from '../model/site-preferences.ts';
import { preference } from '../../dsl/primitives/preference.ts';
import { collectKindEntries } from '../../emitters/kind-discriminant.ts';
import { stampStaticSpacing } from '../../emitters/templates.ts';
import { allGrammars, grammarPackage } from '../../grammars.ts';
import { FULL_PIPELINE_TIMEOUT } from '../../__tests__/helpers/timeouts.ts';

const compiled = async (grammar: string) => {
	const pkg = grammarPackage(grammar);
	return compileGrammar({ package: pkg, generatedIdTables: await loadPackageIdTables(pkg) });
};

type Compiled = Awaited<ReturnType<typeof compiled>>;

const emitSitesOf = ({ nodeMap, raw, generatedIdTables }: Compiled, grammar: string, options = raw.options) => {
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const renderRules = resolveRenderRules(
		{ nodeMap, kindEntries, options, whitespaceText: whitespaceTextOf(raw.renderAs, nodeMap) },
		(spaced) => stampStaticSpacing(nodeMap, grammar, spaced, kindEntries, NO_JOINS)
	).seamed;
	return collectSitePreferences({ nodeMap, kindEntries, renderRules, options });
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

	it.each(allGrammars())('holds every declared list and choice arm of %s before the renderer resolves its sites', async (grammar) => {
		const model = await compiled(grammar);
		const { nodeMap } = model;
		const arms = () => listsOf(nodeMap).map((list) => [list.kind, list.resolvedDelimiterArm, list.resolvedSeparatorArm]);
		const held = arms();
		const sites = emitSitesOf(model, grammar);
		const armOf = (list: AssembledList, source: 'delimiter' | 'separator') =>
			sites.find((site) => site.source === source && storageNodeOf(nodeMap.nodes.get(site.kind)) === list)?.defaultArm;
		expect(held).toEqual(listsOf(nodeMap).map((list) => [list.kind, armOf(list, 'delimiter'), armOf(list, 'separator')]));
		const choices = sites.filter((site) => site.source === 'choice');
		const registered = choices.map((site) => {
			const node = storageNodeOf(nodeMap.nodes.get(site.kind));
			if (node instanceof AssembledSupertype) return node.optionDefaultArm;
			return node instanceof AbstractAssembledCompound ? node.slots.find((slot) => slot.name === site.slot)?.optionDefaultArm : undefined;
		});
		expect(registered).toEqual(choices.map((site) => site.defaultArm));
	}, FULL_PIPELINE_TIMEOUT);

	it("ranks a single root's longer address over its prefix, from compile as from emit", async () => {
		const model = await compiled('typescript');
		const { nodeMap, raw, generatedIdTables } = model;
		const declared = raw.options as Record<string, Record<string, unknown>>;
		const options = {
			...declared,
			object_type_content: { ...declared.object_type_content, 'item:/separator': preference('comma') }
		} as NonNullable<typeof raw.options>;
		const list = storageNodeOf(nodeMap.nodes.get('object_type_content'));
		if (!(list instanceof AssembledList)) throw new Error('object_type_content is not a list');
		registerOptions({ nodeMap, kindEntries: collectKindEntries(nodeMap, generatedIdTables), options });
		expect(list.resolvedSeparatorArm).toBe('semi');
		const site = emitSitesOf(model, 'typescript', options).find((s) => s.source === 'separator' && s.kind === 'object_type_content');
		expect(site?.defaultArm).toBe('semi');
	}, FULL_PIPELINE_TIMEOUT);

	it('keeps declaration order between two addresses that do not extend each other', async () => {
		const model = await compiled('typescript');
		const { nodeMap, raw, generatedIdTables } = model;
		const declared = raw.options as Record<string, Record<string, unknown>>;
		const options = {
			...declared,
			object_type_content: { ...declared.object_type_content, 'item:/_/kind': preference('comma'), 'item:/separator': preference('comma') }
		} as NonNullable<typeof raw.options>;
		const list = storageNodeOf(nodeMap.nodes.get('object_type_content'));
		if (!(list instanceof AssembledList)) throw new Error('object_type_content is not a list');
		registerOptions({ nodeMap, kindEntries: collectKindEntries(nodeMap, generatedIdTables), options });
		expect(list.resolvedSeparatorArm).toBe('comma');
		const site = emitSitesOf(model, 'typescript', options).find((s) => s.source === 'separator' && s.kind === 'object_type_content');
		expect(site?.defaultArm).toBe('comma');
	}, FULL_PIPELINE_TIMEOUT);

	it('refuses at emit a pair from two roots that only spacing sites rank', async () => {
		const model = await compiled('typescript');
		const { nodeMap, raw, generatedIdTables } = model;
		const { _: shared, object_type_content: own, ...rest } = raw.options as Record<string, Record<string, unknown>>;
		const { 'item:/separator/kind': _kind, ...spacing } = own!;
		const options = {
			_: { ...shared, 'item:/separator/kind': preference('semi') },
			...rest,
			object_type_content: { ...spacing, 'item:/separator': preference('comma') }
		} as NonNullable<typeof raw.options>;
		registerOptions({ nodeMap, kindEntries: collectKindEntries(nodeMap, generatedIdTables), options });
		expect(() => emitSitesOf(model, 'typescript', options)).toThrow(
			/'_\/item:\/separator\/kind' gives .*'semi'.*'comma' from 'object_type_content\/item:\/separator'.*one address must extend the other/
		);
	}, FULL_PIPELINE_TIMEOUT);
});
