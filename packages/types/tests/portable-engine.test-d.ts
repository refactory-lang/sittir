import type { WithFeatures } from '../src/index.ts';

declare const classes: WithFeatures<{ classes: true }>;
const x = { $path: 'identifier', $value: 'x' } as const;

classes.build.statement.return({ expression: x });
// @ts-expect-error a bare 1 is one language's short form, not every language's
classes.build.statement.return({ expression: 1 });
classes.build.declaration.type.class({ name: x, members: [] });
// @ts-expect-error the contract has no structs, so the path builds nothing
classes.build.declaration.type.struct({ name: x });
// @ts-expect-error a slot takes no kind the contract lacks
classes.build.statement.if({ condition: x, statements: [{ $path: 'declaration.type.struct', name: x }] });

export function read(source: string) {
	const file = classes.parse(source);
	const [item] = file.statements ?? [];
	if (item !== undefined) classes.build.statement.if({ condition: x, statements: [item] });
	if (classes.is.statement.return(item)) {
		const path: 'statement.return' | `statement.return.${string}` = item.$path;
		return [path, item.expression] as const;
	}
	// @ts-expect-error a value outside the contract may have this path too, so only a guard looks into it
	if (typeof item === 'object' && '$path' in item && item.$path === 'statement.return') return item.expression;
	if (classes.is.expression.call(item)) return item.callee;
	return undefined;
}

export function methodsComeWithClasses(engine: WithFeatures<{ classes: true }>) {
	return engine.build.declaration.member.method({ name: x, parameters: [] });
}

export function aGuardSaysNothingItCannot(kind: number, other: unknown) {
	if (!classes.is.statement.return(kind)) {
		const stillANumber: [typeof kind] extends [never] ? never : true = true;
		return stillANumber;
	}
	if (classes.is.statement.return(other)) {
		// @ts-expect-error an unknown value may be a kind id or a node, which has no `$path`
		return other.$path;
	}
	return undefined;
}

export function aProjectionKeepsAPathTheContractLacks(node: { readonly $type: number }) {
	const value = classes.project(node);
	return typeof value === 'object' && '$path' in value && value.$path === 'declaration.type.struct';
}
