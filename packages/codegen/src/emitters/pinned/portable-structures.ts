import type { PortableStructuresEmitInput } from '../inputs/portable-structures.ts';
import type { B, Expression, Operand, Statement } from './code.ts';
import type { PinnedKinds } from './engine.ts';
import type { EmitBuilt } from './index.ts';
import { readKitOf } from './portable-read-kit.ts';

type Guarded = PortableStructuresEmitInput['paths'][number];

interface PathNode {
	path?: Guarded;
	readonly children: Map<string, PathNode>;
}

const NO_SLOTS = { hoisted: {}, querySlots: {}, slots: {} };

export function emitPortableStructures(builders: B, input: PortableStructuresEmitInput, pin: string, kinds: PinnedKinds): EmitBuilt {
	const { t, id, call, dot, str, binary, paren, constant, lambda, or, value, object, pair, moduleOf } = readKitOf(builders, NO_SLOTS, input.imports, pin, kinds);

	const tests: Statement[] = [];
	const names = new Map<string, string>();
	const nameOf = new Map<string, string>();
	const testFor = ({ path, structure = { own: [path], of: [] } }: Guarded): Expression => {
		const calls = structure.of.map((child) => nameOf.get(child)!);
		const key = JSON.stringify([structure.own, calls]);
		let name = names.get(key);
		if (name === undefined) {
			name = `structures${names.size}`;
			names.set(key, name);
			const held: Operand[] = [...structure.own.map((read) => binary(id('path'), '===', str(read))), ...calls.map((test) => call(id(test), id('path')))];
			tests.push(constant(name, lambda(or(held), 'path')));
		}
		nameOf.set(path, name);
		return id(name);
	};

	const root: PathNode = { children: new Map() };
	for (const held of input.paths) {
		let at = root;
		for (const segment of held.path.split('.')) at = at.children.get(segment) ?? at.children.set(segment, { children: new Map() }).get(segment)!;
		at.path = held;
	}
	const nested = ({ children }: PathNode, guards: Expression): Expression =>
		object(
			...[...children].map(([segment, node]) => {
				const guard = dot(guards, segment);
				const beneath = node.children.size === 0 ? [] : [nested(node, guard)];
				return pair(segment, call(value('structureGuard'), guard, testFor(node.path!), ...beneath));
			})
		);

	const tree = paren(call(dot(id('Object'), 'freeze'), nested(root, id('is'))));
	const made = t.exportStatementDefaultDeclaration({ content: constant('portableStructures', lambda(tree, 'is')) });
	return { root: moduleOf([...tests, made]), diagnostics: [] };
}
