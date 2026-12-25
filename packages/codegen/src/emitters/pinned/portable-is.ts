import type { GuardedPath, PortableIsEmitInput } from '../inputs/portable-is.ts';
import type { B, Expression, Operand, Statement } from './code.ts';
import type { PinnedKinds } from './engine.ts';
import type { EmitBuilt } from './index.ts';
import { readKitOf } from './portable-read-kit.ts';

interface PathNode {
	path?: GuardedPath;
	readonly children: Map<string, PathNode>;
}

const NO_SLOTS = { hoisted: {}, querySlots: {}, slots: {} };

export function emitPortableIs(builders: B, input: PortableIsEmitInput, pin: string, kinds: PinnedKinds): EmitBuilt {
	const { t, id, call, str, num, binary, paren, ret, block, constant, lambda, or, and, value, fromPaths, kindIn, kindTest, kindSetFunctions, numbers, object, pair, moduleOf } = readKitOf(builders, NO_SLOTS, input.imports, pin, kinds);
	const exported = (name: string, held: Expression) => t.exportStatementDefaultDeclaration({ content: constant(name, held) });

	const pathSets = new Map<string, string>();
	const pathSetFunctions: Statement[] = [];
	const pathIn = (path: Expression, paths: readonly string[]): Operand => {
		if (paths.length === 1) return binary(path, '===', str(paths[0]!));
		const key = JSON.stringify(paths);
		let name = pathSets.get(key);
		if (name === undefined) {
			name = `paths${pathSets.size}`;
			pathSets.set(key, name);
			pathSetFunctions.push(constant(name, lambda(or(paths.map((held) => binary(id('path'), '===', str(held)))), 'path')));
		}
		return call(id(name), path);
	};
	const readsOf = ({ kinds: always, tested }: GuardedPath): Expression => {
		const cases = tested.map(({ kind, byId, holds, fails }): Operand => {
			const read = call(fromPaths(`pathOf${kind}`), id('node'));
			const [only] = fails;
			const held = fails.length === 1 ? binary(read, '!==', only === null ? id('undefined') : str(only!)) : pathIn(read, holds);
			const given = binary(id('node'), byId ? '===' : '!==', id('undefined'));
			return paren(and([binary(id('kind'), '===', num(kind)), byId ? paren(or([given, held])) : and([given, held])]));
		});
		return lambda(or([...(always.length === 0 ? [] : [kindIn(id('kind'), always)]), ...cases]), 'kind', 'node');
	};

	const root: PathNode = { children: new Map() };
	for (const held of input.paths) {
		let at = root;
		for (const segment of held.path.split('.')) at = at.children.get(segment) ?? at.children.set(segment, { children: new Map() }).get(segment)!;
		at.path = held;
	}
	const nested = ({ children }: PathNode): Expression =>
		object(
			...[...children].map(([segment, node]) => {
				const { path, namespace, kinds: always, test } = node.path!;
				return pair(segment, call(id(namespace ? 'namespace' : 'path'), str(path), test === undefined ? kindTest(always) : id(test), ...(node.children.size === 0 ? [] : [nested(node)])));
			})
		);

	const tests = [...new Map(input.paths.flatMap((held) => (held.test === undefined ? [] : [[held.test, held] as const])))].map(([name, held]) => exported(name, readsOf(held)));
	const kindsOfText = constant(
		'kindsOfText',
		lambda(
			block(
				t.switchStatement({
					value: paren(id('text')),
					body: t.switchBody(...input.texts.map(([text, held]) => t.switchCase({ labels: str(text), statements: [ret(numbers(held))] })), t.switchDefault({ statements: [ret(t.array())] }))
				})
			),
			'text'
		)
	);
	const tree = constant('tree', lambda(paren(nested(root)), 'path', 'namespace'));
	const portableKinds = exported('portableKinds', call(value('pathKinds'), id('tree')));
	const portableGuards = exported('portableGuards', lambda(call(value('pathGuards'), id('tree'), id('kindsOfText'), id('language')), 'language'));
	return { root: moduleOf([...kindSetFunctions, ...pathSetFunctions, ...tests, kindsOfText, tree, portableKinds, portableGuards]), diagnostics: [] };
}
