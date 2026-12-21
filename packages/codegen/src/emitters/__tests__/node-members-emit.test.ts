import { describe, expect, it } from 'vitest';
import { emitFactories } from '../../__tests__/helpers/emit-factories.ts';
import { makeMinimalNodeMap, withGeneratedIdTables } from '../../__tests__/helpers/node-map-fixtures.ts';
import { nodeMemberParts } from '../node-members.ts';

const functionBody = (source: string, name: string): string => {
	const start = source.indexOf(`function ${name}(`);
	expect(start).toBeGreaterThanOrEqual(0);
	return source.slice(start, source.indexOf('\n}\n', start));
};

describe('a node writes its member objects as literals, the receiver last', () => {
	const source = emitFactories({ grammar: 'synth', ...withGeneratedIdTables((kindEntries) => makeMinimalNodeMap(kindEntries))});

	it("a text leaf builder returns its literal stamped with its kind's view maker, whose view holds its holder's engine handle, its literal and its holder, and names shared members", () => {
		const builder = functionBody(source, 'buildIdentifier');
		expect(builder).toContain('return leafLiteral(');
		expect(builder).toContain('objectIdentifier$view)');
		expect(builder).not.toContain('$trivia');
		const view = functionBody(source, 'objectIdentifier$view');
		expect(view).toContain('function objectIdentifier$view(literal: Held, holder: Held)');
		expect(source).toContain('export function objectIdentifier$view(');
		expect(view).toContain('const handle = holder[HANDLE];');
		expect(view).toContain('$text: objectText,');
		expect(view).toContain('const node = {');
		expect(view).toContain('[LEAF_LITERAL]: literal,');
		expect(view).toContain('[LEAF_HOLDER]: holder,');
		expect(view).toContain('$render: objectRender,');
		expect(view).toContain('toString: handleToString,');
		expect(view).toContain('$trivia: undefined as unknown as object,');
		expect(view).toContain('[HANDLE]: handle,');
		expect(view).toContain('node.$trivia = { leading: objectLeading, trailing: objectTrailing, [RECEIVER]: node };');
		expect(view).toContain('$engine: handle && objectEngine,');
		expect(view).not.toContain('=>');
		expect(view).toContain('$_layout: undefined,');
		expect(view).not.toMatch(/withMethods|withAccessors|defineProperty/);
	});

	it('a field-carrying kind names its kind\'s readers and setters, holds its config and its dispatcher, and keeps only setters in $with', () => {
		const body = functionBody(source, 'buildCallExpression');
		expect(body).toContain('$with: undefined as unknown as object,');
		expect(body).toContain('[HANDLE]: handle,');
		expect(body).toContain('[INPUT]: config,');
		expect(body).toContain('[WITH]: buildCallExpression$with,');
		const members = body.split('\n').find((line) => line.includes('node.$with = {'))!;
		expect(members).toMatch(/^\s*node\.\$with = \{ callee: objectCallExpression\$with\$callee, [^;]*\[RECEIVER\]: node \};$/);
		expect(members).not.toContain('[WITH]');
		expect(members).not.toContain('=>');
		expect(functionBody(source, 'objectCallExpression$with$callee')).toContain('return callSetter(this, "callee", args);');
		const dispatch = functionBody(source, 'buildCallExpression$with');
		expect(dispatch).toContain('(node: Held, setter: string, args: readonly unknown[]): unknown {');
		expect(dispatch).toContain('const config = node[INPUT] as T.CallExpression.Config;');
		expect(dispatch).toMatch(/case "callee":\s+return applySetter\(args, \(value: [^)]*\) => rebuilt\(node, handle, \(\) => buildCallExpression\(\{ \.\.\.config, callee: value \}\)\)\);/);
		expect(body).toContain('callee: objectCallExpression$callee,');
		expect(functionBody(source, 'objectCallExpression$callee')).toContain('return objectSlot(this, "_callee");');
		expect(body).toContain('$_layout: undefined,');
		expect(body).not.toMatch(/withMethods|withAccessors|defineProperty/);
	});
});

describe('nodeMemberParts', () => {
	it('adds the inner side only where the kind has one, and never a named gap', () => {
		const text = (inner: boolean): string => {
			const parts = nodeMemberParts({ members: 'objectPair', accessors: [], trivia: { inner } });
			return [...parts.members, ...parts.after].join('\n');
		};
		expect(text(false)).not.toContain('inner:');
		expect(text(true)).toContain('inner: objectInner, [RECEIVER]: node');
		expect(text(true)).not.toContain('innerAt');
	});

	it('writes no $trivia for a kind that holds no trivia, and always holds the engine handle its shared members read', () => {
		const parts = nodeMemberParts({ members: 'objectPair', accessors: [], trivia: undefined });
		const text = [...parts.members, ...parts.after].join('\n');
		expect(text).not.toContain('$trivia');
		expect(text).not.toContain('objectLeading');
		expect(text).toContain('[HANDLE]: handle,');
		expect(text).toContain('$render: objectRender,');
	});

	it('holds what its setters read in the literal, hoists its dispatcher, and names the kind\'s setter functions', () => {
		const entry = { name: 'left', params: 'value: unknown', body: 'buildPair({ ...config, left: value }, options)' };
		const held = [
			{ local: 'config', type: 'T.Pair.Config', key: 'INPUT' as const },
			{ local: 'options', type: 'T.Pair.Options', key: 'OPTIONS' as const }
		];
		const parts = nodeMemberParts({ members: 'objectPair', memberLines: [], setters: { kind: 'pair', prefix: 'buildPair', entries: [entry], held, readers: ['  const readGroup_left = () => undefined;'] }, accessors: [], trivia: undefined });
		expect(parts.members).toEqual(expect.arrayContaining(['    [HANDLE]: handle,', '    [INPUT]: config,', '    [OPTIONS]: options,', '    [WITH]: buildPair$with,']));
		expect(parts.after).toEqual(['  node[SELF] = node;', '  node.$with = { left: objectPair$with$left, [RECEIVER]: node };']);
		expect(parts.hoisted).toEqual([
			'function buildPair$with(node: Held, setter: string, args: readonly unknown[]): unknown {',
			'  const handle = node[HANDLE];',
			'  const config = node[INPUT] as T.Pair.Config;',
			'  const options = node[OPTIONS] as T.Pair.Options;',
			'  const readGroup_left = () => undefined;',
			'  switch (setter) {',
			'    case "left":',
			'      return applySetter(args, (value: unknown) => rebuilt(node, handle, () => buildPair({ ...config, left: value }, options)));',
			'  }',
			'  throw new Error(`pair has no $with.${setter}`);',
			'}',
			'export function objectPair$with$left(this: WithMembers, ...args: unknown[]): unknown {',
			'  return callSetter(this, "left", args);',
			'}'
		]);
	});

	it('a form that does not own its kind\'s members names them and writes none', () => {
		const entry = { name: 'left', params: 'value: unknown', body: 'buildPairForm({ ...config, left: value })' };
		const parts = nodeMemberParts({ members: 'objectPair', setters: { kind: 'pair', prefix: 'buildPairForm', entries: [entry], held: [{ local: 'config', type: 'T.Pair.Config', key: 'INPUT' }] }, accessors: ['left'], trivia: undefined });
		expect(parts.members).toContain('    left: objectPair$left,');
		expect(parts.members).toContain('    [WITH]: buildPairForm$with,');
		expect(parts.after).toEqual(['  node[SELF] = node;', '  node.$with = { left: objectPair$with$left, [RECEIVER]: node };']);
		expect(parts.hoisted.join('\n')).not.toContain('objectPair$');
	});

	it('holds nothing for a $with with no setters', () => {
		const parts = nodeMemberParts({ members: 'objectEmpty', setters: { kind: 'empty', prefix: 'buildEmpty', entries: [], held: [{ local: 'config', type: 'object', key: 'INPUT' }] }, accessors: [], trivia: undefined });
		expect(parts.members.join('\n')).not.toMatch(/\[INPUT\]/);
		expect(parts.after).toEqual(['  node[SELF] = node;', '  node.$with = { [RECEIVER]: node };']);
		expect(parts.hoisted).toEqual([]);
	});
});

describe('a wrapped node writes its members in its literal', () => {
	it('a plain kind holds its engine handle, tree and data, names its kind\'s members, and rebuilds through its own dispatcher', async () => {
		const { emitWrap } = await import('../../__tests__/helpers/emit-wrap.ts');
		const wrap = emitWrap({ grammar: 'synth', ...withGeneratedIdTables((kindEntries) => makeMinimalNodeMap(kindEntries))});
		const body = functionBody(wrap, 'wrapCallExpression');
		expect(body).toContain('const handle = currentHandle();');
		expect(body).toContain('$render: objectRender,');
		expect(body).toContain('callee: O.objectCallExpression$callee,');
		expect(body).toMatch(/node\.\$with = \{ callee: O\.objectCallExpression\$with\$callee, [^;]*\[RECEIVER\]: node \};/);
		expect(body).toContain('[HANDLE]: handle,\n    [READ_TREE]: tree,\n    [INPUT]: data,\n    [WITH]: wrapCallExpression$with,\n    [SELF]: undefined as unknown as object,\n    [Symbol.dispose]: releaseNothing');
		const setter = functionBody(wrap, 'wrapCallExpression$with');
		expect(setter).toContain('const data = node[INPUT] as T.CallExpression;');
		expect(setter).toContain('const tree = node[READ_TREE] as TreeHandle;');
		expect(setter).toMatch(/rebuilt\(node, handle, \(\) =>\s+wrapCallExpression\(\{ \.\.\.\$edited\(data\)/);
		expect(body).not.toContain('$_layout: undefined');
		expect(body).not.toMatch(/withMethods|defineProperty/);
	});
});

describe('the grammar root saves itself, and a parsed root carries its errors', () => {
	const members = (spec: { readonly root?: boolean; readonly parsed?: true }): readonly string[] => nodeMemberParts({ members: 'objectRoot', accessors: [], trivia: undefined, ...spec }).members;

	it('a root has $save, parsed or built', () => {
		expect(members({ root: true, parsed: true })).toContain('    $save: handleSave,');
		expect(members({ root: true })).toContain('    $save: handleSave,');
	});

	it('only a parsed root has $errors', () => {
		expect(members({ root: true, parsed: true }).some((line) => line.includes('$errors'))).toBe(true);
		expect(members({ root: true }).some((line) => line.includes('$errors'))).toBe(false);
	});

	it('a node of another kind has neither', () => {
		expect(members({ parsed: true }).some((line) => line.includes('$save') || line.includes('$errors'))).toBe(false);
		expect(members({}).some((line) => line.includes('$save') || line.includes('$errors'))).toBe(false);
	});
});

describe('the parsed-only members, $query and $snapshot', () => {
	const members = (spec: { readonly parsed?: true; readonly text?: true; readonly leaf?: true }): string => nodeMemberParts({ members: 'objectNode', accessors: [], trivia: undefined, ...spec }).members.join('\n');

	it('a parsed node with structure has both, and so does a parsed text node that is no leaf (an ERROR)', () => {
		for (const spec of [{ parsed: true }, { parsed: true, text: true }] as const) {
			expect(members(spec)).toMatch(/^ {4}\$query: /m);
			expect(members(spec)).toMatch(/^ {4}\$snapshot: /m);
		}
	});

	it('a parsed leaf has neither, and a built node has neither', () => {
		expect(members({ parsed: true, text: true, leaf: true })).not.toMatch(/\$query|\$snapshot/);
		expect(members({ text: true })).not.toMatch(/\$query|\$snapshot/);
	});
});
