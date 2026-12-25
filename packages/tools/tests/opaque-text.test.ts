// A token whose text no form of its kind spells crosses to native code as its
// whole text alone, for every kind with a token interior: the text prints as it
// is, though the slots the kind requires are left out. Without the text those
// slots are still required.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { languageByName } from '../src/languages.ts';

const GRAMMARS = ['rust', 'typescript', 'python', 'java', 'csharp', 'go', 'regex', 'scm'] as const;

describe.each(GRAMMARS)('%s', (grammar) => {
	it.each(['object', 'arena'] as const)('prints an opaque token of each kind with an interior, in %s storage', async (nodeStorage) => {
		using engine = (await createEngine(await languageByName(grammar), { nodeStorage })) as any;
		const { records } = await import(`../../${grammar}/src/records.ts`);
		const interiors = Object.entries(records as Record<string, object>).flatMap(([name, record]) => ('verbatim' in record ? [name.replace(/Node$/, '')] : []));
		expect(interiors.length).toBeGreaterThan(0);
		const printed = interiors.map((name) => [name, String(engine.render({ $type: engine.kinds[name], $verbatim: '~~' })).trimEnd()]);
		expect(printed.filter(([, text]) => text !== '~~')).toEqual([]);
		expect(() => interiors.map((name) => String(engine.render({ $type: engine.kinds[name] })))).toThrow(/Missing field/);
	});
});
