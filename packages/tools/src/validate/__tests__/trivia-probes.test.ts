import { afterAll, describe, expect, it, vi } from 'vitest';
import { createEngine } from '@semmetree/common';
import { languageByName } from '../../languages.ts';
import { loadLanguageForGrammar, treeParser } from '../common.ts';
import { detachedRenderer } from './helpers/detached-renderer.ts';
import { ORPHANS, PROBES } from './helpers/trivia-sources.ts';
import { releaseTrackedEngines } from '../../../tests/helpers/track-engines.ts';

vi.mock('@semmetree/common', async (importOriginal) => (await import('../../../tests/helpers/track-engines.ts')).trackingEngines(await importOriginal<typeof import('@semmetree/common')>()));
afterAll(releaseTrackedEngines);

async function sourceRenderer(grammar: string): Promise<(source: string, deep: boolean) => string> {
	const engine = await createEngine(await languageByName(grammar));
	return (source, deep) => (engine.parse(source, { depth: deep ? Infinity : 1 }) as unknown as { $render(): string }).$render();
}

describe('trivia probes', () => {
	for (const [grammar, probes] of Object.entries(PROBES)) {
		for (const { source, detached, owner } of probes) {
			const name = `${grammar}: ${JSON.stringify(source)}${owner === undefined ? '' : ` (comment is ${owner})`}`;
			it(`${name} renders byte-exact from its read, and detached as its layout`, async () => {
				const render = await sourceRenderer(grammar);
				expect(render(source, false)).toBe(source);
				expect(render(source, true)).toBe(source);
				expect((await detachedRenderer(grammar))(source)).toBe(detached);
			});
		}
	}

	for (const [grammar, cases] of Object.entries(ORPHANS)) {
		for (const [source, detached] of cases) {
			it(`${grammar}: ${JSON.stringify(source)} keeps a comment beside a scalar-stored leaf, framing the leaf by its sides`, async () => {
				const rendered = (await detachedRenderer(grammar))(source);
				expect(rendered).toBe(detached);
				using parser = treeParser(await loadLanguageForGrammar(grammar));
				using tree = parser.parse(rendered);
				expect(tree.root.hasError).toBe(false);
			});
		}
	}
});
