import { afterAll, describe, expect, it, vi } from 'vitest';
import { createEngine, hostTemplateFor, applyHost } from '@sittir/common';
import { spanOf } from '@sittir/common/utils';
import { requireGrammarModule } from '../src/grammar-internals.ts';
import { compileGrammar } from '../../codegen/src/compiler/compile.ts';
import { grammarPackage } from '@sittir/codegen/grammars';
import { AbstractAssembledCompound, AssembledPattern, AssembledSupertype, storageNodeOf } from '../../codegen/src/compiler/model/node-map.ts';
import { patternDfa } from '../../codegen/src/compiler/model/pattern-automaton.ts';
import { shortestAccepted } from '@sittir/model/pattern-automaton';
import { releaseTrackedEngines } from './helpers/track-engines.ts';

vi.mock('@sittir/common', async (importOriginal) => (await import('./helpers/track-engines.ts')).trackingEngines(await importOriginal<typeof import('@sittir/common')>()));
afterAll(releaseTrackedEngines);

const pascal = (kind: string) => kind.replace(/(^|_)([a-z])/g, (_m, _s, c: string) => c.toUpperCase());

describe.each(['rust', 'typescript'])('%s: every delimited kind, written with its sample delimiters, parses in its host', (grammar) => {
	it('shows the kind spanning the whole sample', async () => {
		const { nodeMap } = await compileGrammar({ package: grammarPackage(grammar) });
		const engine: any = await createEngine((await import(`@sittir/${grammar}`)).default);
		const { REPARSE_HOSTS } = await requireGrammarModule(grammar, 'reparse-hosts.ts');
		const supertypes = new Map<string, string[]>();
		for (const node of nodeMap.nodes.values()) {
			const nodeStorage = storageNodeOf(node);
			if (nodeStorage instanceof AssembledSupertype) for (const sub of nodeStorage.subtypeNames) supertypes.set(sub, [...(supertypes.get(sub) ?? []), node.kind]);
		}
		const sampleOf = (end: { text?: string; slot?: string }, rule: unknown): string => {
			if (end.text !== undefined) return end.text;
			const leaf = nodeMap.nodes.get((rule as { name: string }).name);
			return shortestAccepted(patternDfa((leaf as AssembledPattern).textPattern!)!)!;
		};
		let checked = 0;
		for (const [kind, node] of nodeMap.nodes) {
			const nodeStorage = storageNodeOf(node);
			if (!(nodeStorage instanceof AbstractAssembledCompound)) continue;
			const delimited = nodeStorage.delimited;
			if (delimited === undefined) continue;
			const members = (nodeMap.normalizedRules[nodeStorage.kind] as { members: unknown[] }).members;
			const text = `${sampleOf(delimited.open, members[0])}test${sampleOf(delimited.close, members.at(-1))}`;
			const template = hostTemplateFor(kind, REPARSE_HOSTS, supertypes, { root: nodeMap.root ?? undefined }) ?? '$r';
			const hosted = applyHost(template, text);
			const root = engine.parse(hosted.text);
			expect(root.$errors, `${kind}: ${JSON.stringify(hosted.text)}`).toHaveLength(0);
			const id = Number(Object.entries(engine.kinds).find(([, name]) => name === pascal(kind))![0]);
			const found = [...engine.query(root).$descendants.ofType(id), ...(root.$trivia?.inner?.() ?? []).filter((n: { $type: number }) => n.$type === id)].find(
				(n: object) => spanOf(n)?.start === hosted.offset
			);
			expect(found, `${kind} at ${hosted.offset} in ${JSON.stringify(hosted.text)}`).toBeDefined();
			expect(spanOf(found)?.end).toBe(hosted.offset + text.length);
			checked++;
		}
		expect(checked).toBeGreaterThan(0);
	}, 120_000);
});
