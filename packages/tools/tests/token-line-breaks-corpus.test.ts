// The line breaks a render writes, over every grammar's corpus: of a file as its
// source stands, and through the templates, which write each token by itself.
// A break inside a token is spelled as its source spells it, and any other is
// layout, spelled as the render's line ending. An entry with LF line ends
// written under CRLF and its CRLF copy written under LF therefore hold the same
// breaks, each spelled the other way round, and are the same text otherwise;
// and where the source's line ends are the render's, each break is spelled so.
import { afterAll, describe, expect, it, vi } from 'vitest';
import { createEngine } from '@semmetree/common';
import { FULL_PIPELINE_TIMEOUT } from '@semmetree/model/timeouts';
import { languageByName } from '../src/languages.ts';
import { loadCorpusEntries } from '../src/validate/common.ts';
import { releaseTrackedEngines } from './helpers/track-engines.ts';

vi.mock('@semmetree/common', async (importOriginal) => (await import('./helpers/track-engines.ts')).trackingEngines(await importOriginal<typeof import('@semmetree/common')>()));
afterAll(releaseTrackedEngines);

const GRAMMARS = ['rust', 'typescript', 'python', 'java', 'csharp', 'go', 'scm', 'regex'] as const;

const toLf = (text: string): string => text.replace(/\r\n?/g, '\n');
const toCrlf = (text: string): string => toLf(text).replaceAll('\n', '\r\n');
const respelled = (text: string): string => text.replace(/\r\n|\n/g, (spelled) => (spelled === '\n' ? '\r\n' : '\n'));

/** Go reads the end of a top-level declaration as `/\n+/`, which takes the blank line after it in an LF source alone, so blank lines are left out of its comparison. */
const compared = (grammar: string, text: string): string => (grammar === 'go' ? text.replace(/(\r\n){2,}/g, '\r\n').replace(/\n{2,}/g, '\n') : text);

const ROUTES = {
	'as its source stands': (engine: any, root: unknown): string => String(engine.render(root)),
	'through its templates': (engine: any, root: unknown): string => engine.diagnostics.renderTemplates(root)
};

describe.each(GRAMMARS)("the line breaks a render of %s's corpus writes", (grammar) => {
	const routes = (['object', 'arena'] as const).flatMap((nodeStorage) => Object.entries(ROUTES).map(([route, write]) => [route, nodeStorage, write] as const));

	it.each(routes)("keep a token's spelling and give layout the line ending, %s, in %s storage", async (_, nodeStorage, write) => {
		const language = await languageByName(grammar);
		const writer = async (newline: '\n' | '\r\n') => {
			const engine = await createEngine(language, { nodeStorage, render: { layout: { newline } } });
			return (source: string): string => {
				try {
					return compared(grammar, write(engine, engine.parse(source)));
				} catch (error) {
					return `refused: ${(error as Error).message.replace(/\d+/g, 'N')}`;
				}
			};
		};
		const [underCrlf, underLf] = [await writer('\r\n'), await writer('\n')];
		const entries = loadCorpusEntries(grammar).filter(({ source }) => /[\r\n]/.test(source));
		expect(entries.length).toBeGreaterThan(0);
		const apart = entries.flatMap(({ name, source }) => {
			const [lf, crlf] = [toLf(source), toCrlf(source)];
			const pairs = [
				['an LF source under CRLF', respelled(underCrlf(lf)), 'its CRLF copy under LF', underLf(crlf)],
				['an LF source under LF', toCrlf(underLf(lf)), 'its CRLF copy under CRLF', underCrlf(crlf)]
			] as const;
			return pairs.flatMap(([one, first, other, second]) => (first === second ? [] : [{ name, [`${one}, each break respelled`]: first, [other]: second }]));
		});
		expect(apart).toEqual([]);
	}, FULL_PIPELINE_TIMEOUT);
});
