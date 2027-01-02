import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { scopeBuilders } from '@semmetree/common/engine';
import { portableOn } from '@semmetree/common/testing';
import python from '../src/index.ts';
import { buildStringEnd } from '../src/factories/raw.ts';

type End = { content(): string | undefined; quote(): string };
type Read = { contents(): readonly unknown[]; stringEnd(): End };

const bytes = (hex: string): string => String.fromCharCode(...hex.split(' ').map((byte) => Number.parseInt(byte, 16)));

const PREFIXES = ['r', 'R', 'rb', 'rB', 'Rb', 'RB', 'br', 'bR', 'Br', 'BR', 'rf', 'rF', 'Rf', 'RF', 'fr'] as const;
const BREAKS = ['\r\n', '\r', '\n'] as const;

const SINGLE = ['"', "'"] as const;
const TRIPLE = ['"""', "'''"] as const;

const ENDS = [
	...SINGLE.flatMap((quote) => BREAKS.flatMap((lineBreak) => [`\\${lineBreak}`, `\\\\\\${lineBreak}`].map((content) => ({ quote, content })))),
	...TRIPLE.flatMap((quote) => BREAKS.flatMap((lineBreak) => [`\\${lineBreak}`, `\\\\${lineBreak}`, `\\\\\\${lineBreak}`].map((content) => ({ quote, content }))))
];

describe.each([
	['arena records', {}],
	['objects', { nodeStorage: 'object' }]
] as const)('a raw string end the scanner closes after a line break, under %s', (_storage, storage) => {
	const open = () => createEngine(python, { api: 'strict', ...storage });
	const readEnd = async (engine: Awaited<ReturnType<typeof open>>, source: string): Promise<{ read: Read; carried: string[]; value: unknown; errors: unknown }> => {
		const runtime = await portableOn(engine);
		const carried: string[] = [];
		const parsed = engine.parse(source) as unknown as { readonly $errors: unknown };
		const portable = runtime.read(parsed as never, (node, carry) => carried.push(`${engine.trivia.kindName(node.$type)}:${carry.reason}`)) as { readonly statements: readonly unknown[] };
		const statements = (engine.parse(source) as unknown as { statements(): readonly { statements(): readonly { content(): Read }[] }[] }).statements();
		return { read: statements[0]!.statements()[0]!.content(), carried, value: portable.statements[0], errors: parsed.$errors };
	};

	it.each([
		['72 22 5c 0d 0a 22', '5c 0d 0a', '22'],
		['72 22 22 22 5c 5c 0d 22 22 22', '5c 5c 0d', '22 22 22'],
		['72 22 22 22 5c 5c 0a 22 22 22', '5c 5c 0a', '22 22 22'],
		['72 22 5c 0a 22', '5c 0a', '22']
	])('reads the end of %s as content %s and quote %s, with no opaque carry', async (source, content, quote) => {
		using engine = await open();
		const { read, carried, value, errors } = await readEnd(engine, `${bytes(source)}\n`);
		expect(errors).toEqual([]);
		expect(carried).toEqual([]);
		expect(value).toMatchObject({ $value: bytes(content) });
		expect(read.stringEnd().content()).toBe(bytes(content));
		expect(read.stringEnd().quote()).toBe(bytes(quote));
		expect(read.contents().map(String).join('')).toBe('');
	});

	it(`reads all ${ENDS.length} end spellings under every raw prefix with the exact content and closing quote`, async () => {
		using engine = await open();
		const failures: string[] = [];
		for (const prefix of PREFIXES) {
			for (const { quote, content } of ENDS) {
				const source = `${prefix}${quote}${content}${quote}\n`;
				const { read, carried, value, errors } = await readEnd(engine, source);
				const held = read.stringEnd().content();
				const projected = (value as { readonly $value?: unknown }).$value;
				if (JSON.stringify(errors) !== '[]' || (!/f/i.test(prefix) && projected !== content) || carried.length > 0 || held !== content || read.stringEnd().quote() !== quote || read.contents().length > 0) failures.push(`${JSON.stringify(source)} -> ${JSON.stringify(held)} ${JSON.stringify(carried)}`);
			}
		}
		expect(failures).toEqual([]);
	});
});

describe('a built string end', () => {
	it.each([['\n'], ['\n\n'], ['\r'], ['a\n'], ['\\\\\n\n']])('refuses the content %j, since the scanner only passes a line break straight after a backslash', async (content) => {
		using engine = await createEngine(python, { api: 'strict' });
		const builders = scopeBuilders(engine, { buildStringEnd });
		expect(() => builders.buildStringEnd({}, { content, quote: '"' })).toThrow('string_end.content: text does not match pattern');
	});

	it.each([['\\\n'], ['\\\r\n'], ['\\\r'], ['\\\\\n'], ['']])('builds the content %j', async (content) => {
		using engine = await createEngine(python, { api: 'strict' });
		const builders = scopeBuilders(engine, { buildStringEnd });
		expect(() => builders.buildStringEnd({}, { content, quote: '"' })).not.toThrow();
	});
});
