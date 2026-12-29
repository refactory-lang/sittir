import type { PortableStructuresEmitInput } from '../inputs/portable-structures.ts';
import type { B, Expression, Operand, Statement } from './code.ts';
import type { PinnedKinds } from './engine.ts';
import type { EmitBuilt } from './index.ts';
import { readKitOf } from './portable-read-kit.ts';

type Guarded = PortableStructuresEmitInput['paths'][number];
type Unread = PortableStructuresEmitInput['unread'][number];

interface PathNode {
	path?: Guarded;
	unread?: Unread;
	readonly children: Map<string, PathNode>;
}

const NO_SLOTS = { hoisted: {}, querySlots: {}, slots: {} };

const holdsUnread = ({ unread, children }: PathNode): boolean => unread !== undefined || [...children.values()].some(holdsUnread);

export function emitPortableStructures(builders: B, input: PortableStructuresEmitInput, pin: string, kinds: PinnedKinds): EmitBuilt {
	const { t, id, call, dot, str, binary, paren, constant, lambda, or, value, object, pair, spread, moduleOf } = readKitOf(builders, NO_SLOTS, input.imports, pin, kinds);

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
	const nodeAt = (path: string): PathNode => {
		let at = root;
		for (const segment of path.split('.')) at = at.children.get(segment) ?? at.children.set(segment, { children: new Map() }).get(segment)!;
		return at;
	};
	for (const held of input.paths) nodeAt(held.path).path = held;
	for (const unread of input.unread) nodeAt(unread.path).unread = unread;
	const nested = ({ children }: PathNode, guards: Expression): Expression =>
		object(
			...[...children].map(([segment, node]) => {
				const guard = dot(guards, segment);
				const beneath = node.children.size === 0 ? [] : [nested(node, guard)];
				return pair(segment, node.path === undefined ? call(value('unreadGuard'), ...beneath) : call(value('structureGuard'), guard, testFor(node.path), ...beneath));
			})
		);

	type Member = Parameters<typeof object>[number];
	const frozen = (...members: Member[]): Expression => call(dot(id('Object'), 'freeze'), object(...members));
	const kindsAt = ({ children }: PathNode, source: Expression): Member[] =>
		[...children]
			.filter(([, node]) => holdsUnread(node))
			.map(([segment, node]) => {
				const at = dot(source, segment);
				if (node.unread === undefined) return pair(segment, frozen(spread(at), ...kindsAt(node, at)));
				const beneath = node.children.size === 0 ? [] : [object(...kindsAt(node, at))];
				return pair(segment, call(value(node.unread.namespace ? 'namespaceKind' : 'pathKind'), str(node.unread.path), ...beneath));
			});

	const surface = frozen(pair('is', call(dot(id('Object'), 'freeze'), nested(root, id('is')))), pair('kinds', frozen(spread(id('kinds')), ...kindsAt(root, id('kinds')))));
	const made = t.exportStatementDefaultDeclaration({ content: constant('portableStructures', lambda(paren(surface), 'is', 'kinds')) });
	return { root: moduleOf([...tests, made]), diagnostics: [] };
}
