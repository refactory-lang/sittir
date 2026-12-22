export type ObjectValueMember = { readonly key: string; readonly value: ValueExpression } | { readonly spread: ValueExpression };

export type ValueExpression =
	| { readonly kind: 'nameValue'; readonly name: string }
	| { readonly kind: 'memberValue'; readonly object: ValueExpression; readonly property: string }
	| { readonly kind: 'callValue'; readonly callee: ValueExpression; readonly arguments: readonly ValueExpression[] }
	| { readonly kind: 'newValue'; readonly callee: ValueExpression; readonly arguments: readonly ValueExpression[] }
	| { readonly kind: 'arrayValue'; readonly elements: readonly ValueExpression[] }
	| { readonly kind: 'stringValue'; readonly value: string }
	| { readonly kind: 'numberValue'; readonly value: number }
	| { readonly kind: 'objectValue'; readonly members: readonly ObjectValueMember[]; readonly asConst: boolean }
	| { readonly kind: 'verbatimValue'; readonly text: string };
