import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import typescript from '../src/index.ts';

const ts = await sharedEngine(() => createEngine(typescript));
const before = (operator: '++' | '--') => ts.build.updateExpression.prefix({ argument: 'i', operator });
const after = (operator: '++' | '--') => ts.build.updateExpression.postfix({ argument: 'i', operator });

describe('++ and -- keep to their operand and leave the space around it alone', () => {
	it.each([
		['y + ++i', () => ts.build.binaryExpression({ left: 'y', operator: '+', right: before('++') })],
		['y - --i', () => ts.build.binaryExpression({ left: 'y', operator: '-', right: before('--') })],
		['i++ + y', () => ts.build.binaryExpression({ left: after('++'), operator: '+', right: 'y' })],
		['i-- - y', () => ts.build.binaryExpression({ left: after('--'), operator: '-', right: 'y' })],
		['x = ++i', () => ts.build.assignmentExpression({ left: 'x', right: before('++') })],
		['a ? ++i : --i', () => ts.build.ternaryExpression({ condition: 'a', consequence: before('++'), alternative: before('--') })],
		['i++ ? a : b', () => ts.build.ternaryExpression({ condition: after('++'), consequence: 'a', alternative: 'b' })],
		['i++ as T', () => ts.build.asExpression({ expression: after('++'), type: 'T' })],
		['await ++i', () => ts.build.awaitExpression(before('++'))],
		['return ++i;', () => ts.build.returnStatement(before('++'))],
		['f(++i, i++)', () => ts.build.callExpression.call({ callee: 'f', arguments: [before('++'), after('++')] })],
		['a[i++]', () => ts.build.subscriptExpression({ object: 'a', index: after('++') })],
		['(++i)', () => ts.build.parenthesizedExpression(before('++'))]
	] as const)('%s', (text, build) => {
		expect(String(build().$render())).toBe(text);
	});

	it.each([
		['+', '++'],
		['-', '--']
	] as const)('a %s before a prefix %s reads back as the two operators it was built from', (operator, update) => {
		const text = ts.build.binaryExpression({ left: 'y', operator, right: before(update) }).$render();
		const read = ts.parse(`${text};\n`).$query().$descendants;
		expect([...read.ofType(ts.kinds.UpdateExpressionPrefix)]).toHaveLength(1);
	});
});
