import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import typescript from '../src/index.ts';

const engine = await sharedEngine(() => createEngine(typescript));
const errorsOf = (source: string): number => engine.parse(source).$errors.length;

describe('what a class extends is what tsc reads there, a LeftHandSideExpression', () => {
	it.each(['A', 'A<T>', 'a.b<T>', 'f()<T>', 'a[0]<T>', 'new A()', 'a?.b', 'A!', '(A as B)', 'null', 'class {}', '{}', 'import("m")', 'a.b!.c[0]()', 'f`a`', 'function () {}', 'this.x', 'new.target', '[a][0]'])('takes %s', (base) => {
		const source = `class C extends ${base} {}`;
		const parsed = engine.parse(source);
		expect(parsed.$errors).toEqual([]);
		expect(String(engine.render(parsed))).toBe(source);
		expect(errorsOf(`let x = class extends ${base} {};`)).toBe(0);
	});

	it.each(['A + B', 'A = B', 'A as B', 'A, B', '() => 1', 'async () => {}', 'await f()', 'typeof a', '<T>a', 'a++', 'a ? b : c'])('refuses %s', (base) => {
		expect(errorsOf(`class C extends ${base} {}`)).toBeGreaterThan(0);
	});
});
