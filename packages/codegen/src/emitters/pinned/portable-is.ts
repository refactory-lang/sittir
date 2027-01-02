import type { GuardedPath, ListedModifier, PortableIsEmitInput, SteppedGuard } from '../inputs/portable-is.ts';
import type { B, Expression, Operand, Statement } from './code.ts';
import type { PinnedKinds } from './engine.ts';
import type { EmitBuilt } from './index.ts';
import { readKitOf } from './portable-read-kit.ts';

interface PathNode {
	path?: GuardedPath;
	stepped?: SteppedGuard;
	readonly children: Map<string, PathNode>;
}

export function emitPortableIs(builders: B, input: PortableIsEmitInput, pin: string, kinds: PinnedKinds): EmitBuilt {
	const { t, id, call, str, num, binary, paren, ret, block, constant, constantOf, lambda, or, and, value, fromPaths, planOf, strings, kindIn, kindTest, kindSetFunctions, numbers, object, pair, moduleOf } = readKitOf(builders, input, input.imports, pin, kinds);
	const exported = (name: string, held: Expression) => t.exportStatementDefaultDeclaration({ content: constant(name, held) });

	const namedTests = (base: string, parameter: string) => {
		const names = new Map<string, string>();
		const functions: Statement[] = [];
		const testFor = (among: readonly string[]) => {
			const key = JSON.stringify(among);
			let name = names.get(key);
			if (name === undefined) {
				name = `${base}${names.size}`;
				names.set(key, name);
				functions.push(constant(name, lambda(or(among.map((held) => binary(id(parameter), '===', str(held)))), parameter)));
			}
			return id(name);
		};
		return { functions, testFor };
	};
	const pathTests = namedTests('paths', 'path');
	const textTests = namedTests('texts', 'text');
	const pathIn = (path: Expression, among: readonly string[]): Operand => (among.length === 1 ? binary(path, '===', str(among[0]!)) : call(pathTests.testFor(among), path));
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

	const listedTests = new Map(input.listed.map(({ name }, i) => [name, `lists${i}`]));
	const listedFunctions = input.listed.map(({ name, tests: held }: ListedModifier): Statement => {
		const answers = held.map(({ kind, plan }) => {
			const test = planOf(plan, { node: 'node', kind });
			return { kind, answer: constantOf(test) === true ? t.true : and([binary(id('node'), '!==', id('undefined')), test]) };
		});
		const cases = [...Map.groupBy(answers, ({ answer }) => String(answer)).values()].flatMap((alike) => alike.map(({ kind, answer }, i) => t.switchCase({ labels: num(kind), statements: i < alike.length - 1 ? [] : [ret(answer)] })));
		return constant(
			listedTests.get(name)!,
			cases.length === 0 ? t.arrowFunction.callSignature({ parameters: t.formalParameters(), body: t.false }) : lambda(block(t.switchStatement({ value: paren(id('kind')), body: t.switchBody(...cases, t.switchDefault({ statements: [ret(t.false)] })) })), 'kind', 'node')
		);
	});

	const root: PathNode = { children: new Map() };
	for (const held of input.paths) {
		let at = root;
		for (const segment of held.path.split('.')) at = at.children.get(segment) ?? at.children.set(segment, { children: new Map() }).get(segment)!;
		at.path = held;
	}
	for (const held of input.stepped) held.path.split('.').reduce((at, segment) => at.children.get(segment)!, root).stepped = held;
	const nested = ({ children }: PathNode): Expression =>
		object(
			...[...children].map(([segment, node]) => {
				const { path, namespace, kinds: always, test, texts } = node.path!;
				const beneath = node.children.size === 0 && texts === undefined ? [] : [nested(node)];
				const guard = call(id(namespace ? 'namespace' : 'path'), str(path), test === undefined ? kindTest(always) : id(test), ...beneath, ...(texts === undefined ? [] : [textTests.testFor(texts)]));
				if (node.stepped === undefined) return pair(segment, guard);
				const { values, listed } = node.stepped;
				return pair(segment, call(id('stepped'), guard, t.array(...values.map((fact) => object(...Object.entries(fact).map(([name, narrower]) => pair(name, strings(narrower)))))), object(...listed.map((name) => pair(name, id(listedTests.get(name)!))))));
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
	const tree = constant('tree', lambda(paren(nested(root)), 'path', 'namespace', ...(input.stepped.length === 0 ? [] : ['stepped'])));
	const portableKinds = exported('portableKinds', call(value('pathKinds'), id('tree')));
	const portableGuards = exported('portableGuards', lambda(call(value('pathGuards'), id('tree'), id('kindsOfText'), id('language')), 'language'));
	return { root: moduleOf([...kindSetFunctions, ...pathTests.functions, ...textTests.functions, ...listedFunctions, ...tests, kindsOfText, tree, portableKinds, portableGuards]), diagnostics: [] };
}
