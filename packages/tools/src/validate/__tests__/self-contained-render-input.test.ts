import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import { PLAIN_KINDS } from '@semmetree/common/utils';
import python from '../../../../python/src/index.ts';
import { disposeNativeEngines, kindViewOf, loadNativeEngine, loadSlotAccessorOf, materializeDetached, parseNativeTree, readNodeOf } from '../common.ts';
import { selfContainedRenderInput } from '../read-render-parse.ts';

afterAll(disposeNativeEngines);

const K = (await sharedEngine(() => createEngine(python))).kinds;
const engine = await loadNativeEngine('python');
const accessorOf = await loadSlotAccessorOf('python');
const readNode = await readNodeOf('python');

function input(source: string): Record<string, unknown> {
	return selfContainedRenderInput(materializeDetached(readNode(parseNativeTree(engine, source)), accessorOf), kindViewOf(engine)) as Record<string, unknown>;
}

const COORDINATE_KEYS = ['$treeHandle', '$node', '$end', '$site'];

/** The paths under `value`, its layout included, of every value that names a node by a coordinate. */
function coordinatesIn(value: unknown, path = ''): string[] {
	if (Array.isArray(value)) return value.flatMap((entry, index) => coordinatesIn(entry, `${path}[${index}]`));
	if (value === null || typeof value !== 'object') return [];
	const own = COORDINATE_KEYS.some((key) => key in value) ? [path] : [];
	return [...own, ...Object.entries(value).flatMap(([key, held]) => coordinatesIn(held, `${path}.${key}`))];
}

/** Every trivia entry under `value`, on the side that holds it. */
function triviaIn(value: unknown): { readonly side: string; readonly entry: unknown }[] {
	if (Array.isArray(value)) return value.flatMap(triviaIn);
	if (value === null || typeof value !== 'object') return [];
	const record = value as Record<string, unknown>;
	const trivia = (record.$_layout as { readonly trivia?: Record<string, readonly unknown[]> } | undefined)?.trivia ?? {};
	const own = Object.entries(trivia).flatMap(([side, entries]) => entries.map((entry) => ({ side, entry })));
	return [...own, ...Object.entries(record).flatMap(([key, held]) => (key === '$_layout' ? [] : triviaIn(held)))];
}

describe('selfContainedRenderInput', () => {
	it('names no tree, and keeps storage', () => {
		const out = input('def f(x):\n    return x  # c\n');
		expect(coordinatesIn(out)).toEqual([]);
		expect(out._statements).toEqual([expect.objectContaining({ $type: K.FunctionDefinition, _name: { $type: K.Identifier, $text: 'f' } })]);
	});

	it('turns a storage-less trivia entry into its text and kind', () => {
		expect(triviaIn(input('x = 1 + \\\n    2\n'))).toContainEqual({ side: 'leading', entry: { $type: K.LineContinuationNewline, $text: '\\\n' } });
	});

	it('detaches a comment on either side to its node, with no row stamp', () => {
		const trivia = triviaIn(input('# a\nx = 1  # b\n'));
		expect(trivia).toContainEqual({ side: 'leading', entry: { $type: K.Comment, _content: ' a' } });
		expect(trivia).toContainEqual({ side: 'trailing', entry: { $type: K.Comment, _content: ' b' } });
	});

	it('keeps what a spelled slot stores, not the member its reader spells', () => {
		const prefixes = JSON.stringify(input("x = UR'a'\ny = B\"b\"\n")).match(/"_prefix":"[^"]*"/g);
		expect(prefixes).toEqual(['"_prefix":"UR"', '"_prefix":"B"']);
	});

	it.each([
		['with', 'f(a, b,)\n', true],
		['without', 'f(a, b)\n', false]
	])("keeps each list's own trailing choice: the arguments', read %s a last separator, and the statement line's", (_, source, choice) => {
		const choices = [...JSON.stringify(input(source)).matchAll(/"\$_layout":\{"trailing":(true|false)\}/g)].map(([, kept]) => kept);
		expect(choices).toEqual([String(choice), 'false']);
	});

	it('keeps a storage-less compound as its identity, never as text', () => {
		expect(selfContainedRenderInput({ $type: 9, $_layout: { at: { $treeHandle: 1, $span: { start: 2, end: 4 }, $type: 9 } } }, PLAIN_KINDS)).toEqual({ $type: 9 });
	});
});
