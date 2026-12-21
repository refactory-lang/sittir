import { portableBuild } from '../src/portable/build.ts';

const generic = { $path: 'type.generic', type: 'Vec', typeArguments: [{ $path: 'element.type_argument', argument: 'u8' }] } as const;
const binding = { $path: 'element.macro.token_binding', name: { $path: 'identifier.metavariable', $value: '$x' }, fragment: 'expr' } as const;

export const typeQualifier = portableBuild.clause.bounds.removed({ type: { $path: 'identifier.qualified', qualifier: generic, name: 'Item' } });

export const expressionQualifier = portableBuild.declaration.constant({
	name: 'C',
	type: 'u8',
	// @ts-expect-error a generic type qualifies a path in a type, and an expression's path takes the turbofish form
	value: { $path: 'identifier.qualified', qualifier: generic, name: 'new' }
});

export const structPatternQualifier = portableBuild.pattern.expression.call.construct({ type: { $path: 'identifier.qualified', qualifier: generic, name: 'V' }, fields: [] });

export const matcherBinding = portableBuild.declaration.macro({
	name: 'm',
	rules: [{ $path: 'clause.macro.rule', left: { $path: 'element.macro.token_tree.pattern.paren', tokens: [binding] }, right: { $path: 'element.macro.token_tree.brace', tokens: [] } }]
});

export const transcriberBinding = portableBuild.declaration.macro({
	name: 'm',
	rules: [
		{
			$path: 'clause.macro.rule',
			left: { $path: 'element.macro.token_tree.pattern.paren', tokens: [] },
			// @ts-expect-error a binding belongs to a matcher, and a transcriber tree takes none
			right: { $path: 'element.macro.token_tree.brace', tokens: [binding] }
		}
	]
});
