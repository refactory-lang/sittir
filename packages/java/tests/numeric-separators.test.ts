import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { scopeBuilders } from '@semmetree/common/engine';
import { sharedEngine } from '@semmetree/common/testing';
import java from '../src/index.ts';
import * as raw from '../src/factories/raw.ts';
import type { NodeModelRecord } from '@semmetree/model/node-model';
import { interiorPattern } from '@semmetree/common/utils';

const model = JSON.parse(readFileSync(new URL('../.smtree/node-model.json5', import.meta.url), 'utf8')) as NodeModelRecord;
const interiorOf = (kind: string) => model.nodes.flatMap((node) => ('tokenInterior' in node && node.kind === kind ? [node.tokenInterior!] : []))[0]!;

const e = await sharedEngine(() => createEngine(java));

interface Fields {
	readonly radixPrefix?: string;
	readonly content?: string;
	readonly integer?: string;
	readonly fraction?: string;
	readonly marker?: string;
	readonly exponentSign?: string;
	readonly exponent?: string;
	readonly suffix?: string;
}

type Literal = { $verbatim?: string; $render(): string; $with: Record<string, (value: string) => { $render(): string }> } & Record<string, unknown>;

const FIELDS = ['radixPrefix', 'content', 'integer', 'fraction', 'marker', 'exponentSign', 'exponent', 'suffix'] as const;

const kindIds = java.kinds as unknown as Record<string, number>;

const builders = scopeBuilders(e, { ...raw }) as unknown as Record<string, (config: Fields) => Literal>;

function literalOf(text: string, kind: string): Literal {
	const tree = e.parse(`class A { double x = ${text}; }`);
	expect((tree as unknown as { $errors: readonly unknown[] }).$errors).toHaveLength(0);
	const [node] = [...tree.$query().$descendants.ofType(kindIds[kind] as never)];
	if (node === undefined) throw new Error(`${text} parsed no ${kind}`);
	return node as unknown as Literal;
}

function fieldsOf(node: Literal): Fields {
	const read = (name: string): string | undefined => (node[name] as (() => string | undefined) | undefined)?.();
	return Object.fromEntries(FIELDS.flatMap((name) => (read(name) === undefined ? [] : [[name, read(name)]])));
}

const SEPARATED: readonly (readonly [string, string, Fields])[] = [
	['0b1_0', 'BinaryIntegerLiteral', { radixPrefix: '0b', content: '1_0' }],
	['0b1__0', 'BinaryIntegerLiteral', { radixPrefix: '0b', content: '1__0' }],
	['07_1', 'OctalIntegerLiteral', { content: '7_1' }],
	['07__1', 'OctalIntegerLiteral', { content: '7__1' }],
	['1_2.3', 'DecimalFloatingPointLiteralPoint', { integer: '1_2', fraction: '3' }],
	['0e1_2', 'DecimalFloatingPointLiteralScientific', { integer: '0', marker: 'e', exponent: '1_2' }],
	['1e1_2', 'DecimalFloatingPointLiteralScientific', { integer: '1', marker: 'e', exponent: '1_2' }],
	['1_2.3_4e5_6', 'DecimalFloatingPointLiteralPoint', { integer: '1_2', fraction: '3_4', marker: 'e', exponent: '5_6' }],
	['1.2e-1_2', 'DecimalFloatingPointLiteralPoint', { integer: '1', fraction: '2', marker: 'e', exponentSign: '-', exponent: '1_2' }],
	['0x1_0.0p1', 'HexFloatingPointLiteral', { content: '0x1_0.0p1' }],
	['0x1_0.0_0p1f', 'HexFloatingPointLiteral', { content: '0x1_0.0_0p1', suffix: 'f' }]
];

const CONTROLS: readonly (readonly [string, string, Fields])[] = [
	['0b10', 'BinaryIntegerLiteral', { radixPrefix: '0b', content: '10' }],
	['.1_5', 'DecimalFloatingPointLiteralLeadingPoint', { fraction: '1_5' }],
	['12.5', 'DecimalFloatingPointLiteralPoint', { integer: '12', fraction: '5' }]
];

describe('a Java numeric literal with separators', () => {
	it.each([...CONTROLS, ...SEPARATED])('%s keeps its model fields and no verbatim fallback', (text, kind, fields) => {
		const node = literalOf(text, kind);
		expect(node.$verbatim).toBeUndefined();
		expect(fieldsOf(node)).toEqual(fields);
		expect(node.$render()).toBe(text);
	});

	it.each([...CONTROLS, ...SEPARATED])('%s is written back to its bytes by the template', (text, kind, fields) => {
		const node = literalOf(text, kind);
		const [first] = Object.keys(fields);
		const written = node.$with[first as string]!(fields[first as keyof Fields] as string);
		expect(written.$render()).toBe(text);
	});

	it.each(SEPARATED)(
		'%s builds fresh with the fields the parse reads',
		(text, kind, fields) => {
			const built = builders[`build${kind}`]!(fields);
			expect(built.$verbatim).toBeUndefined();
			expect(fieldsOf(built)).toEqual(fieldsOf(literalOf(text, kind)));
			expect(String(e.render(built as never))).toBe(text);
		}
	);
});

describe('the matcher of each literal form refuses a separator where the grammar rule has none', () => {
	const REFUSED: readonly (readonly [string, readonly string[]])[] = [
		['binary_integer_literal', ['0b_1', '0b1_', '0b_']],
		['octal_integer_literal', ['07_', '08']],
		['decimal_floating_point_literal_point', ['_1.5', '1_.5', '1._5', '1_2._3', '1.5_']],
		['decimal_floating_point_literal_leading_point', ['._1', '.1_']],
		['decimal_floating_point_literal_scientific', ['0e_1', '0e1_']],
		['hex_floating_point_literal', ['0x_1.0p1', '0x1_.0p1', '0x1.0_p1']]
	];

	it.each(REFUSED.flatMap(([kind, texts]) => texts.map((text) => [kind, text] as const)))('%s refuses %s', (kind, text) => {
		expect(interiorPattern(interiorOf(kind)).test(text)).toBe(false);
	});
});
