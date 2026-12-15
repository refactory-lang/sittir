import { createEngine } from '@sittir/common';
import { portableRuntime } from '@sittir/common/engine';
import { describe, expect, it } from 'vitest';
import { languageByName } from '../languages.ts';
import { writeTypedModule } from '../portable/conformance.ts';
import { loadCorpusEntries } from '../validate/common.ts';

const GRAMMARS = ['go', 'java', 'python', 'rust', 'typescript'] as const;

const INPUT_FAULTS: ReadonlySet<string> = new Set(['unclaimed', 'error']);

describe('a raw read', () => {
	it.each(GRAMMARS)('%s: every node the corpus read carries raw is a raw arm its typed module declares, for that kind and reason', async (grammar) => {
		const typed = await writeTypedModule(grammar);
		if (typed === undefined) throw new Error(`${grammar} emitted no typed module`);
		const declared = new Set<string>();
		for (const [, at] of typed.exact) for (const [, set] of at) for (const arm of set.raw) for (const reason of arm.reasons) declared.add(`${arm.kind} ${reason}`);
		using engine = await createEngine(await languageByName(grammar), { api: 'strict' });
		const runtime = await portableRuntime(engine);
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
