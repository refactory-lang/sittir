import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { JoinFacts } from '@semmetree/model/join-seams';
import { compileGrammar } from '../compiler/compile.ts';
import { JOIN_SEAMS_FILE, printJoinSeams, readJoinSeams } from '../compiler/model/join-seams/file.ts';
import { deriveJoinSeams, joinArmOf, joinFactsOf, joinSeamInputOf, joinsOutsideLists } from '../compiler/model/join-seams/index.ts';
import { collectKindEntries } from '../compiler/model/kind-discriminant.ts';
import { isMultiple } from '../compiler/model/node-map.ts';
import { resolveRenderRules, whitespaceTextOf } from '../compiler/model/render-rules.ts';
import { ruleIdsWithin } from '../dsl/rule-attrs.ts';
import { renderModuleSrcDir } from '../emitters/render-module-paths.ts';
import { runTemplateEmitter, stampStaticSpacing } from '../emitters/templates.ts';
import { allGrammars, grammarPackage, REPO_ROOT, semmetreeDirOf } from '../grammars.ts';
import { JOIN_DERIVATION_TIMEOUT } from './helpers/timeouts.ts';

describe.each(allGrammars())('the committed join seams of %s', (grammar) => {
	const pkg = grammarPackage(grammar);
	let compiled: ReturnType<typeof compileGrammar> | undefined;
	const compile = () => (compiled ??= compileGrammar({ package: pkg }));

	it(
		'are what the derivation gives from its parser now',
		async () => {
			const { nodeMap, evaluated, generatedIdTables } = await compile();
			const derived = printJoinSeams(deriveJoinSeams(joinSeamInputOf(nodeMap, evaluated, generatedIdTables, grammar)));
			expect(
				derived,
				`${grammar}: delete packages/${grammar}/.smtree/${JOIN_SEAMS_FILE} and regenerate ${grammar}`
			).toBe(readFileSync(join(semmetreeDirOf(pkg), JOIN_SEAMS_FILE), 'utf8'));
		},
		JOIN_DERIVATION_TIMEOUT
	);

	it(
		'each reach a write, taken alone',
		async () => {
			const { raw, nodeMap, evaluated, generatedIdTables } = await compile();
			const { seams, ...file } = readJoinSeams(semmetreeDirOf(pkg))!;
			const facts = joinFactsOf({ seams, ...file }, joinSeamInputOf(nodeMap, evaluated, generatedIdTables, grammar));
			const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
			const { tight, tightAfter } = facts;
			const renderRules = resolveRenderRules(
				{ nodeMap, kindEntries, options: raw.options, whitespaceText: whitespaceTextOf(raw.renderAs, nodeMap), tight, tightAfter },
				(spaced) => stampStaticSpacing(nodeMap, grammar, spaced, kindEntries, facts)
			).seamed;
			const joins = joinsOutsideLists(facts, renderRules.noExtrasLists);
			const lists = [...nodeMap.nodes.values()].flatMap((node) => ('slots' in node ? node.slots.filter(isMultiple) : []));
			const bodiesOf = (given: JoinFacts) => runTemplateEmitter({ grammar, nodeMap, kindEntries, renderRules, joins: given }).bodies;
			const written = new Set([...bodiesOf(joins).keys()].flatMap((kind) => ruleIdsWithin(renderRules.rules[kind]!)));
			const writes = (given: JoinFacts): string => JSON.stringify([[...bodiesOf(given)], lists.map((slot) => joinArmOf(given, slot.sourceRuleIds))]);
			const unwritten = (['joinsPrevious', 'joinsNext'] as const).flatMap((side) => {
				const none = writes({ ...joins, [side]: new Set() });
				return seams.flatMap(({ seam }) => {
					const own = [...facts.seamIds.get(seam)!].filter((id) => joins[side].has(id));
					return !own.some((id) => written.has(id)) || writes({ ...joins, [side]: new Set(own) }) !== none ? [] : [`${seam} ${side}`];
				});
			});
			expect(unwritten).toEqual([]);
		},
		JOIN_DERIVATION_TIMEOUT
	);

	it('mark the tokens whose writer says they join what follows, and no other', () => {
		const source = readFileSync(join(REPO_ROOT, renderModuleSrcDir(grammar), 'node.rs'), 'utf8');
		const saying = source.split(/^fn /m).flatMap((fn) => (fn.includes('w.joins_next();') ? [/^\w+/.exec(fn)![0]] : []));
		const marked = readJoinSeams(semmetreeDirOf(pkg))!.tokens.map(({ token }) => `render_${token.replace(/^_/, '')}`);
		expect(saying.sort()).toEqual(marked.sort());
	});
});
