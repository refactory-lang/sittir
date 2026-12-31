import type { PredefinedTypeName } from './type-expression.ts';

export type ObjectValueMember = { readonly key: string; readonly value: ValueExpression } | { readonly computed: ValueExpression; readonly value: ValueExpression } | { readonly spread: ValueExpression };

export interface ArrowParameter {
	readonly name: string;
	readonly type?: PredefinedTypeName;
}

export type ValueExpression =
	| { readonly kind: 'nameValue'; readonly name: string }
	| { readonly kind: 'memberValue'; readonly object: ValueExpression; readonly property: string; readonly optional?: true }
	| { readonly kind: 'callValue'; readonly callee: ValueExpression; readonly arguments: readonly ValueExpression[]; readonly optional?: true }
	| { readonly kind: 'assertedValue'; readonly expression: ValueExpression; readonly type: 'any' | 'never' }
	| { readonly kind: 'nonNullValue'; readonly expression: ValueExpression }
	| { readonly kind: 'nullishValue'; readonly left: ValueExpression; readonly right: ValueExpression }
	| { readonly kind: 'spreadValue'; readonly expression: ValueExpression }
	| { readonly kind: 'newValue'; readonly callee: ValueExpression; readonly arguments: readonly ValueExpression[] }
	| { readonly kind: 'arrowValue'; readonly parameters: readonly ArrowParameter[]; readonly body: ValueExpression }
	| { readonly kind: 'kindTestValue'; readonly kinds: readonly ValueExpression[] }
	| { readonly kind: 'sequenceValue'; readonly expressions: readonly ValueExpression[] }
	| { readonly kind: 'assignmentValue'; readonly target: ValueExpression; readonly value: ValueExpression }
	| { readonly kind: 'subscriptValue'; readonly object: ValueExpression; readonly index: ValueExpression }
	| { readonly kind: 'nullValue' }
	| { readonly kind: 'booleanValue'; readonly value: boolean }
	| { readonly kind: 'arrayValue'; readonly elements: readonly ValueExpression[] }
	| { readonly kind: 'stringValue'; readonly value: string }
	| { readonly kind: 'numberValue'; readonly value: number }
	| { readonly kind: 'objectValue'; readonly members: readonly ObjectValueMember[]; readonly asConst: boolean }
	| { readonly kind: 'verbatimValue'; readonly text: string };
