import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import java from '../src/index.ts';

const engine = await sharedEngine(() => createEngine(java));
const is = java.is.portable;
const K = java.kinds;

type Program = { toplevelStatements(): readonly { body(): { classBodyDeclarations(): readonly { returnType(): unknown }[] } }[] };

describe("java's portable guards read a kind id of java", () => {
	it('classify a keyword leaf by its kind', () => {
		expect(is.type.primitive.boolean(K.BooleanType)).toBe(true);
		expect(is.type.primitive(K.BooleanType)).toBe(true);
		expect(is.type.primitive.integral.int8(K.ByteKeyword)).toBe(true);
		expect(is.type.primitive.integral.int8(K.BooleanType)).toBe(false);
	});

	it('classify a kind id read from a parsed node', () => {
		const method = (engine.parse('class A { boolean f() { return true; } }\n') as unknown as Program).toplevelStatements()[0]!.body().classBodyDeclarations()[0]!;
		expect(typeof method.returnType()).toBe('number');
		expect(is.type.primitive.boolean(method.returnType() as never)).toBe(true);
	});
});
