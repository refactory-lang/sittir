// A list's separator that is a line break is layout: it takes the render's
// line ending wherever a template writes it, in a render through the templates
// and in a copy whose list an edit gave. None of these sources holds a break
// inside a token, so what is written under one line ending is what is written
// under the other with each break spelled anew.
import { afterAll, describe, expect, it, vi } from 'vitest';
import { createEngine } from '@sittir/common';
import { languageByName } from '../src/languages.ts';
import { releaseTrackedEngines } from './helpers/track-engines.ts';

vi.mock('@sittir/common', async (importOriginal) => (await import('./helpers/track-engines.ts')).trackingEngines(await importOriginal<typeof import('@sittir/common')>()));
afterAll(releaseTrackedEngines);

const NEWLINES = ['\n', '\r\n'] as const;

interface ListHolder {
	readonly $with: Record<string, (...items: readonly unknown[]) => unknown>;
	readonly [slot: string]: any;
}
interface Case {
	readonly grammar: 'typescript' | 'go';
	readonly label: string;
	readonly source: string;
	/** The kind that holds the list, and the list's slot. */
	readonly kind: string;
	readonly slot: string;
}

const CASES: readonly Case[] = [
	{ grammar: 'typescript', label: "an object type's members", source: 'type S = {\n  a: number\n  b: string\n}\n', kind: 'ObjectType', slot: 'members' },
	{ grammar: 'typescript', label: "an interface's members", source: 'interface I {\n  a(): void\n  b: string\n}\n', kind: 'InterfaceBody', slot: 'members' },
	{ grammar: 'go', label: "a constant group's rows", source: 'package main\n\nconst (\n\ta = 1\n\tb = 2\n)\n', kind: 'ConstDeclarationArm', slot: 'constSpecs' },
	{ grammar: 'go', label: "a type group's rows", source: 'package main\n\ntype (\n\ta b\n\tc d\n)\n', kind: 'TypeDeclarationGroup', slot: 'elements' }
];

describe.each(['object', 'arena'] as const)('a list separator that is a line break, in %s storage', (nodeStorage) => {
	const spellings = CASES.flatMap((entry) => NEWLINES.map((own) => [entry.label, own, entry] as const));

	it.each(spellings)('%s, read with %j, are parted by the line ending', async (_, own, { grammar, source, kind, slot }) => {
		const language = await languageByName(grammar);
		const written = [];
		for (const newline of NEWLINES) {
			const engine = (await createEngine(language, { nodeStorage, render: { layout: { newline } } })) as any;
			const root = engine.parse(source.replaceAll('\n', own));
			const [holder] = [...root.$query().$descendants.ofType(engine.kinds[kind])] as ListHolder[];
			if (holder === undefined) throw new Error(`no ${kind} in the source`);
			const items = [...holder[slot]()];
			expect(items).toHaveLength(2);
			written.push([engine.diagnostics.renderTemplates(root), engine.render(holder.$with[slot]!(...items.toReversed())).toString()]);
		}
		const [lf, crlf] = written as [string[], string[]];
		for (const text of lf) expect(text).not.toContain('\r');
		expect(crlf).toEqual(lf.map((text) => text.replaceAll('\n', '\r\n')));
	});
});
