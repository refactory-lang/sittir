import { beforeAll, describe, expect, it } from 'vitest';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import type { PortableIsEmitInput } from '../../inputs/portable-is.ts';
import { emitThroughPin } from './support.ts';

const laidOut = (text: string): string => text.replace(/\s+/g, ' ');

const CALL = 1;
const METHOD = 2;
const FUNCTION = 3;

const input: PortableIsEmitInput = {
	imports: { values: '@semmetree/common/portable/guards', paths: './paths.js' },
	paths: [
		{ path: 'declaration', namespace: true, kinds: [METHOD, FUNCTION], tested: [] },
		{ path: 'declaration.function', namespace: false, kinds: [FUNCTION], tested: [] },
		{ path: 'declaration.function.public', namespace: false, kinds: [], tested: [{ kind: FUNCTION, byId: false, holds: ['declaration.function.public'], fails: ['declaration.function', null] }], test: 'reads0' },
		{ path: 'expression', namespace: false, kinds: [CALL], tested: [{ kind: METHOD, byId: true, holds: ['expression.call', 'expression.call.member'], fails: ['declaration.function'] }], test: 'reads1' }
	],
	texts: [['+', [CALL, METHOD]]],
	hoisted: {},
	querySlots: {},
	slots: {},
	stepped: [],
	listed: []
};

const withSteps: PortableIsEmitInput = {
	...input,
	querySlots: { [FUNCTION]: [['async', 0]], [METHOD]: [['async', 1]] },
	stepped: [{ path: 'declaration.function', values: [{ public: ['restricted'] }, { static: [] }], listed: ['ambient', 'async'] }],
	listed: [
		{ name: 'ambient', tests: [] },
		{
			name: 'async',
			tests: [
				{ kind: CALL, plan: { op: 'and', of: [] } },
				{ kind: METHOD, plan: { op: 'present', slots: { [METHOD]: 1 } } },
				{ kind: FUNCTION, plan: { op: 'present', slots: { [FUNCTION]: 0 } } }
			]
		}
	]
};

describe.skipIf(!isBootstrapped(bootstrapDir()))('the guards module', () => {
	let text: string;
	beforeAll(() => {
		const written = emitThroughPin('src/portable/is.ts', input);
		expect(written.diagnostics).toEqual([]);
		text = laidOut(written.text!);
	});

	it('decides a path by the kind where the kind is enough, and calls no path function there', () => {
		expect(text).toContain("declaration: namespace('declaration', (kind: number) => kind === 2 || kind === 3, {");
		expect(text).toContain("function: path('declaration.function', (kind: number) => kind === 3, {");
	});

	it('compares the path a node reads as with the paths that hold, listed, and never by a prefix', () => {
		expect(text).toContain("kind === 3 && node !== undefined && pathOf3(node) === 'declaration.function.public'");
		expect(text).not.toContain('startsWith');
	});

	it('takes a bare kind id where its own read holds the path, and compares with the one path that fails where there is one', () => {
		expect(text).toContain("export const reads1 = (kind: number, node: any) => kind === 1 || (kind === 2 && (node === undefined || pathOf2(node) !== 'declaration.function'));");
	});

	it('gives a kind its modifiers: those its paths keep, each with its narrower ones, and those it lists, each with its test', () => {
		const stepped = laidOut(emitThroughPin('src/portable/is.ts', withSteps).text!);
		expect(stepped).toContain("function: stepped(path('declaration.function', (kind: number) => kind === 3, {");
		expect(stepped).toContain("[{ public: ['restricted'] }, { static: [] }], { ambient: lists0, async: lists1 })");
		expect(stepped).toContain('const tree = (path: any, namespace: any, stepped: any) =>');
		expect(text).toContain('const tree = (path: any, namespace: any) =>');
	});

	it('tests a listed modifier by the kind where it always has it, else by the node, once for the kinds that hold it alike', () => {
		const stepped = laidOut(emitThroughPin('src/portable/is.ts', withSteps).text!);
		expect(stepped).toContain('const lists0 = () => false;');
		expect(stepped).toContain('const lists1 = (kind: number, node: any): any => { switch (kind) { case 1: return true; case 2: case 3: return node !== undefined && (presentItems(node.async())).some(');
	});

	it('imports only the path functions a guard calls, and lists the kinds each text spells', () => {
		expect(text).toContain("import { pathOf2, pathOf3 } from './paths.js';");
		expect(text).toContain("case '+': return [1, 2];");
	});

	it('nests the paths by segment, each with its test', () => {
		expect(text).toContain("public: path('declaration.function.public', reads0)");
		expect(text).toContain("expression: path('expression', reads1)");
	});

	it('writes a test for the texts a claim reads as a path, once for the paths that list the same texts, and none for any other path', () => {
		const written = emitThroughPin('src/portable/is.ts', {
			...input,
			paths: [
				{ path: 'type', namespace: true, kinds: [CALL], tested: [], texts: ['int', 'str'] },
				{ path: 'type.primitive', namespace: true, kinds: [CALL], tested: [], texts: ['int', 'str'] },
				{ path: 'type.primitive.string', namespace: false, kinds: [CALL], tested: [], texts: ['str'] },
				{ path: 'type.reference', namespace: false, kinds: [CALL], tested: [] }
			]
		});
		const claimed = laidOut(written.text!);
		expect(claimed).toContain("const texts0 = (text: string | undefined) => text === 'str';");
		expect(claimed).toContain("const texts1 = (text: string | undefined) => text === 'int' || text === 'str';");
		expect(claimed).toContain("string: path('type.primitive.string', (kind: number) => kind === 1, {}, texts0)");
		expect(claimed.match(/, texts1\)/g)).toHaveLength(2);
		expect(claimed).toContain("reference: path('type.reference', (kind: number) => kind === 1)");
	});

	it('writes one test for the paths that share it, and one function for the kinds or the paths several tests list', () => {
		const tested = [{ kind: CALL, byId: false, holds: ['a.b', 'a.c'], fails: ['d', null] }];
		const written = emitThroughPin('src/portable/is.ts', {
			...input,
			paths: [
				{ path: 'a', namespace: false, kinds: [4, 5, 6, 7], tested, test: 'reads0' },
				{ path: 'e', namespace: false, kinds: [4, 5, 6, 7], tested, test: 'reads0' },
				{ path: 'f', namespace: false, kinds: [4, 5, 6, 7], tested: [] }
			]
		});
		const shared = laidOut(written.text!);
		expect(shared.match(/export const reads/g)).toHaveLength(1);
		expect(shared).toContain("const paths0 = (path: any) => path === 'a.b' || path === 'a.c';");
		expect(shared).toContain('kinds0(kind) || (kind === 1 && node !== undefined && paths0(pathOf1(node)))');
		expect(shared).toContain("f: path('f', kinds0)");
	});
});
