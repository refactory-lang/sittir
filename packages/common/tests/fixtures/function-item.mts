// The first statement of a rust parse as a function item, and a function
// item's name as an identifier, narrowed by `$type`: each throws with the kind
// it got instead.
import type { Engine } from '../../../rust/src/index.ts';
import { TSKindId } from '../../../rust/src/kinds.ts';

type Root = ReturnType<Engine['parse']>;

export function kindOf(node: unknown): string {
	return typeof node === 'object' && node !== null && '$type' in node ? `kind ${String(node.$type)}` : typeof node;
}

export function functionItemOf(root: Root) {
	const [statement] = root.statements();
	if (typeof statement !== 'object' || statement.$type !== TSKindId.FunctionItem) throw new Error(`expected a function item, got ${kindOf(statement)}`);
	return statement;
}

export function identifierOf(item: ReturnType<typeof functionItemOf>) {
	const name = item.name();
	if (name.$type !== TSKindId.Identifier) throw new Error(`expected an identifier, got ${kindOf(name)}`);
	return name;
}
