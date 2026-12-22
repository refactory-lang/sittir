import type { ValueExpression } from '../inputs/value-expression.ts';
import { codeKit, type B, type Expression } from './code.ts';

export interface VerbatimValues {
	readonly read: (text: string) => Expression;
}

export function valueNodeOf(t: B, value: ValueExpression, verbatim: VerbatimValues): Expression {
	const { id, dot, call, str, num, key } = codeKit(t);
	const again = (inner: ValueExpression): Expression => valueNodeOf(t, inner, verbatim);
	switch (value.kind) {
		case 'nameValue':
			return id(value.name);
		case 'memberValue':
			return dot(again(value.object) as Parameters<typeof dot>[0], value.property);
		case 'callValue':
			return call(again(value.callee) as Parameters<typeof call>[0], ...value.arguments.map(again));
		case 'newValue':
			return t.newExpression({ function: again(value.callee) as never, arguments: t.arguments(...(value.arguments.map(again) as never[])) });
		case 'arrayValue':
			return t.array(...(value.elements.map(again) as never[]));
		case 'stringValue':
			return str(value.value);
		case 'numberValue':
			return num(value.value);
		case 'verbatimValue':
			return verbatim.read(value.text);
		case 'objectValue': {
			const object = t.object(...value.members.map((member) => ('spread' in member ? t.spreadElement(again(member.spread)) : t.pair({ key: /^\d+$/.test(member.key) ? num(Number(member.key)) : key(member.key), value: again(member.value) }))));
			return value.asConst ? t.asExpression({ expression: object, type: 'const' }) : object;
		}
	}
}
