import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import java from '../src/index.ts';
import * as raw from '../src/factories/raw.ts';
import { TOKEN_INTERIORS } from '../src/consts.ts';
import { interiorPattern, type TokenInterior } from '@sittir/common/utils';

const e = await sharedEngine(() => createEngine(java));

interface Fields {
	readonly prefix?: string;
	readonly content?: string;
	readonly content2?: string;
	readonly content3?: string;
	readonly suffix?: string;
}

type Literal = { $verbatim?: string; $render(): string; $with: Record<string, (value: string) => { $render(): string }> } & Record<string, unknown>;

const FIELDS = ['prefix', 'content', 'content2', 'content3', 'suffix'] as const;

const kindIds = java.kinds as unknown as Record<string, number>;

const builders = raw as unknown as Record<string, (config: Fields) => Literal>;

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
	['0b1_0', 'BinaryIntegerLiteral', { prefix: '0b', content: '1_0' }],
	['07_1', 'OctalIntegerLiteral', { prefix: '0', content: '7_1' }],
	['1_2.3', 'DecimalFloatingPointLiteralArm1', { content: '1_2', content2: '3' }],
	['0e1_2', 'DecimalFloatingPointLiteralArm3Arm1', { content: '0e', content2: '1_2' }],
	['1e1_2', 'DecimalFloatingPointLiteralArm3Arm2', { content: '1e', content2: '1_2' }],
	['1_2.3_4e5_6', 'DecimalFloatingPointLiteralArm1', { content: '1_2', content2: '3_4e5_6' }],
	['1.2e1_2', 'DecimalFloatingPointLiteralArm1', { content: '1', content2: '2e1_2' }],
	['0x1_0.0p1', 'HexFloatingPointLiteralArm2', { prefix: '0x', content: '1_0', content3: '0p1' }],
	['0x1_0.0_0p1', 'HexFloatingPointLiteralArm2', { prefix: '0x', content: '1_0', content3: '0_0p1' }]
];

const CONTROLS: readonly (readonly [string, string, Fields])[] = [
	['0b10', 'BinaryIntegerLiteral', { prefix: '0b', content: '10' }],
	['.1_5', 'DecimalFloatingPointLiteralArm2', { content: '1_5' }],
	['12.5', 'DecimalFloatingPointLiteralArm1', { content: '12', content2: '5' }]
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
		['binary_integer_literal', ['0b_1', '0b1_', '0b1__0', '0b_']],
		['octal_integer_literal', ['07_', '07__1']],
		['decimal_floating_point_literal_arm1', ['_1.5', '1_.5', '1._5', '1_2._3', '1.5_']],
		['decimal_floating_point_literal_arm2', ['._1', '.1_']],
		['decimal_floating_point_literal_arm3_arm1', ['0e_1', '0e1_']],
		['hex_floating_point_literal_arm2', ['0x_1.0p1', '0x1_.0p1', '0x1.0_p1']]
	];

	it.each(REFUSED.flatMap(([kind, texts]) => texts.map((text) => [kind, text] as const)))('%s refuses %s', (kind, text) => {
		expect(interiorPattern((TOKEN_INTERIORS as unknown as Record<string, TokenInterior>)[kind]!).test(text)).toBe(false);
	});
});
