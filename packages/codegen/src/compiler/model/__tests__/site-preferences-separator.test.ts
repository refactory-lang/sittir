import { CHOICE, PATTERN, STRING, SYMBOL } from '../../../types/rule-types.ts'; // @rule-type-consts
import { describe, expect, it } from 'vitest';
import { AssembledList, AssembledPattern, separatorCandidateTexts, type AssembledNode, type SeparatedListElementRule, storageNodeOf } from '../node-map.ts';
import type { RenderRule, SimplifiedRule } from '../../../types/rule.ts';
import { makeNodeMapWith } from '../../../__tests__/helpers/node-map-fixtures.ts';
import { collectSitePreferences, registerOptions, undeclaredSeparatorSites, type SitePreferencesConfig } from '../site-preferences.ts';
import { preference } from '../../../dsl/primitives/preference.ts';

const SIMPLIFIED: SimplifiedRule = { type: SYMBOL, name: 'member' };
const RENDER: RenderRule = { type: SYMBOL, name: 'member' };
const SEP: RenderRule = {
	type: CHOICE,
	members: [
		{ type: STRING, value: ',' },
		{ type: STRING, value: ';' }
	]
};
const kindEntries = [
	{ kind: 'member_list', member: 'MemberList', id: 1 },
	{ kind: 'member', member: 'Member', id: 2 },
	{ kind: 'comma', member: 'Comma', id: 3, symbolName: ',', literalText: ',', anon: true },
	{ kind: 'semi', member: 'Semi', id: 4, symbolName: ';', literalText: ';', anon: true }
];

function listNodeMap(separatorRule: RenderRule | undefined, newlinePattern = '\\n+') {
	const rule: SeparatedListElementRule = {
		type: SYMBOL,
		name: 'member',
		multiplicity: 'nonEmptyArray',
		separator: { value: separatorRule ?? { type: STRING, value: ',' }, trailing: 'optional' }
	};
	const nodes = new Map<string, AssembledNode>();
	nodes.set('member_list', new AssembledList('member_list', rule, { kindEntries }, { kindEntries, separatorRule, simplifiedRule: SIMPLIFIED, renderRule: RENDER }));
	nodes.set('member', new AssembledPattern('member', { type: PATTERN, value: '[a-z]+' }, { kindEntries }));
	nodes.set('newline', new AssembledPattern('newline', { type: PATTERN, value: newlinePattern }, { kindEntries }));
	return makeNodeMapWith(nodes);
}

function registeredSites(config: SitePreferencesConfig) {
	registerOptions(config);
	return collectSitePreferences(config);
}

describe('collectSitePreferences — the options block', () => {
	const withOptions = (options: object) =>
		registeredSites({
			nodeMap: listNodeMap(SEP),
			kindEntries,
			options: options as never
		});

	it('declares a site the render rules never see, and refuses one that names nothing', () => {
		const sites = withOptions({ member_list: { 'member:/separator/kind': preference('comma') } });
		expect(sites.find((s) => s.source === 'separator')?.defaultArm).toBe('comma');
		expect(() => withOptions({ member_list: { 'member:/nowhere': preference('comma') } })).toThrow(/names no site/);
	});

	it('refuses an arm no site it names admits', () => {
		expect(() => withOptions({ member_list: { 'member:/separator/kind': preference('newline') } })).toThrow(
			/which no site it names admits/
		);
	});
});

describe('collectSitePreferences — separator sites', () => {
	it('a list with a choice separator is a site whose arms are the literal kinds and whose default is the declared one', () => {
		const sites = registeredSites({
			nodeMap: listNodeMap(SEP),
			kindEntries,
			options: { member_list: { 'member:/separator/kind': preference('semi') } } as never
		});
		const site = sites.find((s) => s.source === 'separator')!;
		expect(site).toEqual({
			kind: 'member_list',
			slot: 'member',
			address: 'member_separator',
			label: 'separator',
			arms: [
				{ value: 'comma', kind: 'comma', separatorArm: { type: STRING, value: ',' } },
				{ value: 'semi', kind: 'semi', separatorArm: { type: STRING, value: ';' } }
			],
			defaultArm: 'semi',
			origin: 'preference',
			source: 'separator'
		});
	});

	it('an undeclared choice separator is no option site and stamps no default; undeclaredSeparatorSites reports it with its arms', () => {
		const nodeMap = listNodeMap(SEP);
		expect(collectSitePreferences({ nodeMap, kindEntries }).some((s) => s.source === 'separator')).toBe(false);
		const list = nodeMap.nodes.get('member_list');
		const listStorage = list === undefined ? undefined : storageNodeOf(list);
		expect(listStorage instanceof AssembledList ? listStorage.resolvedSeparatorArm : 'not a list').toBeUndefined();
		expect(undeclaredSeparatorSites({ nodeMap: listNodeMap(SEP), kindEntries }).map((s) => [s.kind, s.arms.map((a) => a.value)])).toEqual([
			['member_list', ['comma', 'semi']]
		]);
		expect(undeclaredSeparatorSites({ nodeMap: listNodeMap(SEP), kindEntries, options: { member_list: { 'member:/separator/kind': preference('semi') } } as never })).toEqual([]);
	});

	it('undeclaredSeparatorSites skips an address that names no site in its view, which lacks the spacing sites', () => {
		expect(undeclaredSeparatorSites({ nodeMap: listNodeMap(SEP), kindEntries, options: { member_list: { 'member:/nowhere': preference('comma') } } as never })).toHaveLength(1);
	});

	it('a foreign arm and a declaration naming no site are build errors', () => {
		expect(() =>
			registeredSites({
				nodeMap: listNodeMap(SEP),
				kindEntries,
				options: { member_list: { 'member:/separator/kind': preference('colon') } } as never
			})
		).toThrow(/which no site it names admits \(comma, semi\)/);
		expect(() =>
			registeredSites({
				nodeMap: listNodeMap(undefined),
				kindEntries,
				options: { member_list: { 'member:/separator/kind': preference('comma') } } as never
			})
		).toThrow(/names no site/);
	});

	it('a terminal symbol arm resolves to its catalog kind; one the catalog lacks is a build error', () => {
		const withSymbolArm: RenderRule = { type: CHOICE, members: [{ type: STRING, value: ',' }, { type: SYMBOL, name: 'newline', kindId: 5 }] };
		const sites = registeredSites({
			nodeMap: listNodeMap(withSymbolArm),
			kindEntries: [...kindEntries, { kind: 'newline', member: 'Newline', id: 5 }],
			options: { member_list: { 'member:/separator/kind': preference('newline') } } as never
		});
		expect(sites.find((s) => s.source === 'separator')?.arms).toEqual([
			{ value: 'comma', kind: 'comma', separatorArm: { type: STRING, value: ',' } },
			{ value: 'newline', kind: 'newline', separatorArm: { type: SYMBOL, name: 'newline', kindId: 5 } }
		]);
		expect(() => collectSitePreferences({ nodeMap: listNodeMap(withSymbolArm), kindEntries })).toThrow(
			/separator token 'newline' of member_list has no kind in the catalog/
		);
	});
});

describe('separatorCandidateTexts', () => {
	const withSymbolArm: RenderRule = { type: CHOICE, members: [{ type: STRING, value: ',' }, { type: SYMBOL, name: 'newline', kindId: 5 }] };
	const list = (newlinePattern: string) => {
		const nodeMap = listNodeMap(withSymbolArm, newlinePattern);
		return { nodeMap, list: nodeMap.nodes.get('member_list') as AssembledList };
	};

	it("writes a string arm's value and a pattern kind's one shortest text", () => {
		const { nodeMap, list: members } = list('\\n+');
		expect(separatorCandidateTexts(members, nodeMap)).toEqual([
			{ name: ',', text: ',' },
			{ name: 'newline', text: '\n' }
		]);
	});

	it('refuses a separator kind whose pattern has no one shortest text', () => {
		const { nodeMap, list: members } = list('[\\r\\n]+');
		expect(() => separatorCandidateTexts(members, nodeMap)).toThrow(/separator-without-text: separator kind 'newline' of member_list has no text/);
	});
});
