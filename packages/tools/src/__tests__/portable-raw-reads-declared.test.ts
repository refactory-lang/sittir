import { createEngine } from '@semmetree/common';
import { portableOn } from '@semmetree/common/testing';
import { describe, expect, it } from 'vitest';
import { languageByName } from '../languages.ts';
import { generatedMap } from '../portable/admission.ts';
import { loadCorpusEntries } from '../validate/common.ts';

const GRAMMARS = ['go', 'java', 'python', 'rust', 'typescript'] as const;

const INPUT_FAULTS: ReadonlySet<string> = new Set(['unclaimed', 'error']);

describe('a raw read', () => {
	it.each(GRAMMARS)('%s: every node the corpus read carries raw is a raw arm its map declares, for that kind and reason', async (grammar) => {
		const map = await generatedMap(grammar);
		if (map === undefined) throw new Error(`${grammar} has no portable map`);
		const declared = new Set<string>();
		for (const [, at] of map.exact) for (const [, set] of at) for (const arm of set.raw) for (const reason of arm.reasons) declared.add(`${arm.kind} ${reason}`);
		using engine = await createEngine(await languageByName(grammar), { api: 'strict' });
		const runtime = await portableOn(engine);
		const undeclared = new Set<string>();
		for (const { source } of loadCorpusEntries(grammar))
			runtime.read(engine.parse(source) as never, (node, carry) => {
				if (INPUT_FAULTS.has(carry.reason)) return;
				const key = `${engine.trivia.kindName(node.$type)} ${carry.reason}`;
				if (!declared.has(key)) undeclared.add(key);
			});
		expect([...undeclared].sort()).toEqual([]);
	}, 600_000);
});
