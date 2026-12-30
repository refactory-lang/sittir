import type { PortableStructuresEmitInput } from '../inputs/portable-structures.ts';
import type { B, Expression, Primary } from './code.ts';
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

	const testFor = ({ path, structure: { under, also } }: Guarded): Expression =>
		under.length === 1 && under[0] === path && also.length === 0
			? call(value('pathsUnder'), str(path))
			: lambda(or([...under.map((root) => call(value('liesUnder'), id('path'), str(root))), ...also.map((read) => binary(id('path'), '===', str(read)))]), 'path');

	const anyOf = (reads: readonly string[]): Expression => lambda(or(reads.map((read) => call(read.split('.').reduce<Primary>((at, segment) => dot(at, segment), id('is')), id('value')))), 'value');

	const root: PathNode = { children: new Map() };
	const nodeAt = (path: string): PathNode => {
		let at = root;
		for (const segment of path.split('.')) at = at.children.get(segment) ?? at.children.set(segment, { children: new Map() }).get(segment)!;
		return at;
	};
	for (const held of input.paths) nodeAt(held.path).path = held;
	for (const unread of input.unread) nodeAt(unread.path).unread = unread;
	const nested = ({ children }: PathNode, guards: Primary): Expression =>
		object(
			...[...children].map(([segment, node]) => {
				const guard = dot(guards, segment);
				const beneath = node.children.size === 0 ? [] : [nested(node, guard)];
				if (node.path !== undefined) return pair(segment, call(value('structureGuard'), guard, testFor(node.path), ...beneath));
				const { through } = node.unread!;
				return pair(segment, through.length === 0 ? call(value('unreadGuard'), testFor(node.unread!), ...beneath) : call(value('structureGuard'), anyOf(through), testFor(node.unread!), ...beneath));
			})
		);

	type Member = Parameters<typeof object>[number];
	const frozen = (...members: Member[]): Expression => call(dot(id('Object'), 'freeze'), object(...members));
	const kindsAt = ({ children }: PathNode, source: Primary): Member[] =>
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
	return { root: moduleOf([made]), diagnostics: [] };
}
