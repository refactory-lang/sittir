import { describe, expect, it } from 'vitest';
import typescript from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const ts = await createEngine(typescript);
const tsStrict = await createEngine(typescript, { api: 'strict' });

describe('statement terminator', () => {
	it('takes either layout keyword as a kind id', () => {
		expect(
			tsStrict.build.expressionStatement(tsStrict.build.identifier('x'), { terminator: ts.kinds.AutomaticSemicolon })
				.$render()
		).toBe('x\n');
		expect(tsStrict.build.expressionStatement(tsStrict.build.identifier('x'), { terminator: ts.kinds.Semi }).$render()).toBe(
			'x;'
		);
	});
});

describe('an authored field over a rule with variant forms', () => {
	it('takes a variant form as the field value', () => {
		const built = tsStrict.build.forInStatement({
			target: tsStrict.build.forDeclaration.blockScoped({
				kind: ts.kinds.ConstKeyword,
				declarators: tsStrict.build.forBinding(tsStrict.build.identifier('item'))
			}),
			operator: ts.kinds.OfKeyword,
			iterable: tsStrict.build.identifier('items'),
			body: tsStrict.build.statementBlock({ terminator: ts.kinds.AutomaticSemicolon })
		});
		expect(built.$render()).toBe('for (const item of items) {}\n');
	});
	it('refuses an unbuilt variant config on the strict route', () => {
		const refused = () =>
			tsStrict.build.forInStatement({
				// @ts-expect-error a strict field takes a built variant
				target: { kind: ts.kinds.ConstKeyword, name: tsStrict.build.identifier('item') },
				operator: ts.kinds.OfKeyword,
				iterable: tsStrict.build.identifier('items'),
				body: tsStrict.build.statementBlock({ terminator: ts.kinds.AutomaticSemicolon })
			});
		expect(refused).toBeDefined();
	});
});

describe('a reserved word built as a leaf', () => {
	const word = (text: string) => tsStrict.build.identifier(text);

	it('builds the leaf, which checks the loosest wordset its kind appears under', () => {
		expect(word('for').$render()).toBe('for');
	});

	it('places it after a dot, where the property wordset admits it', () => {
		const member = (property: string) =>
			tsStrict.build.memberExpression({ object: word('x'), operator: ts.kinds.Dot, property: word(property) });
		expect(member('for').$render()).toBe('x.for');
		expect(member('class').$render()).toBe('x.class');
	});
});
