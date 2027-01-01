import { describe, expect, it } from 'vitest';
import rust from '@semmetree/rust';
import { createEngine } from '../src/create-engine.ts';

describe.each(['arena', 'object'] as const)('rendered strings (%s)', (nodeStorage) => {
	it.each([
		['ASCII', 'end'],
		['UTF-8', 'café 🚀']
	])('keeps large %s output and CRLF intact through edits, scope release and engine disposal', async (_, suffix) => {
		const source = `fn before() {\r\n    log("${'a'.repeat(8192)}${suffix}");\r\n}\r\n`;
		let original: string;
		let edited: string;
		{
			using engine = await createEngine(rust, { nodeStorage, render: { layout: { newline: '\r\n' } } });
			{
				using _scope = engine.scope();
				const root = engine.parse(source);
				expect(root.$errors).toHaveLength(0);
				original = root.$render();
				const fn = root.statements()[0];
				if (fn === undefined || !engine.is.functionItem(fn)) throw new Error('expected a function');
				const renamed = fn.$with.name(engine.build.identifier('after'));
				using result = engine.render(root.$with.statements(renamed));
				edited = result.toString();
			}
			const replacement = source.replace('a'.repeat(8192), 'b'.repeat(8192));
			expect(engine.parse(replacement).$render()).toBe(replacement);
		}
		expect(original).toBe(source);
		expect(edited).toBe(source.replace('before', 'after'));
	});
});
