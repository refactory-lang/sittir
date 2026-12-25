import { describe, expect, it, vi } from 'vitest';
import type { AnyUntypedNode } from '@sittir/types';
import { inEngine } from '../src/engine-scope.ts';
import { asReadOutput, carryParsed, holdParsedTree, isParsed } from '../src/node-data.ts';
import { mintTreeToken } from '../src/tree-token.ts';
import { factoryNode } from './support/factory-node.ts';
import { liveHandle } from './support/fake-engine.ts';
import { withMembers as withMethods } from './support/members.ts';
import * as utils from '../src/utils.ts';
import {
	isNode,
	Source,
	hasKind,
	coerceBooleanKeywordStorage,
	coerceBitflagStorage,
	isErrorNode,
	ERROR_KIND_ID
} from '../src/utils.ts';

describe('@sittir/common/utils runtime surface', () => {
	it('exports the shared runtime helpers', () => {
		expect(typeof isNode).toBe('function');
		expect(typeof hasKind).toBe('function');
		expect(typeof coerceBooleanKeywordStorage).toBe('function');
		expect(typeof coerceBitflagStorage).toBe('function');
	});

	it('exports no guard that asks whether a parser or a builder made a node', () => {
		expect(Object.keys(utils).filter((name) => name === 'isParsedNode' || name === 'isFactoryNode')).toEqual([]);
	});

	it('renders through the engine in scope', () => {
		const render = vi.fn(() => 'rendered');
		const trivia = { kindName: (type: AnyUntypedNode['$type']) => `k${type}`, kinds: new Set(['k1', 'k2', 'k3']), innerKinds: new Set<string>(), rebuildWrappers: new Set<number>(), layout: new Set<number>(), innerRegions: new Map<number, readonly string[]>(), namedUnits: new Set<number>() };
		const node = inEngine(liveHandle({ render, trivia }), () => withMethods(factoryNode({ $type: 1, _name: 'x' })));

		expect(node.$render()).toBe('rendered');
		expect(node.$trivia.trailing(node)).toBe(node);
		expect((node as unknown as { $_layout?: { trivia?: unknown } }).$_layout?.trivia).toEqual({ trailing: [node] });
		const triviaNodeA: AnyUntypedNode = factoryNode({ $type: 2, $text: 'a' });
		const triviaNodeB: AnyUntypedNode = factoryNode({ $type: 3, $text: 'b' });
		expect(node.$trivia.leading(triviaNodeA, triviaNodeB)).toBe(node);
		expect((node as unknown as { $_layout?: { trivia?: unknown } }).$_layout?.trivia).toEqual({ trailing: [node], leading: [triviaNodeA, triviaNodeB] });
		expect(render).toHaveBeenCalledTimes(1);
		expect(render).toHaveBeenCalledWith(node);
	});

	it('isNode never reads a text member, and a text member makes no node', () => {
		const text = vi.fn(() => 'x');
		expect(isNode(factoryNode({ $type: 1, $text: text }))).toBe(true);
		expect(isNode({ $type: 1, $text: text })).toBe(false);
		expect(isNode({ $type: 1, $text: 'x' })).toBe(false);
		expect(text).not.toHaveBeenCalled();
	});

	it('guards and coercers behave consistently', () => {
		expect(isNode(factoryNode({ $type: 1, _name: 'x' }))).toBe(true);
		expect(isNode({ $type: 1, $source: 2, _name: 'x' })).toBe(false);
		expect(isNode({ $type: 1 })).toBe(false);
		const read = { $type: 1, $text: 'x' };
		holdParsedTree(asReadOutput(read), mintTreeToken(1));
		expect(isNode(read)).toBe(true);
		expect(isParsed(read)).toBe(true);
		expect(isParsed({ ...read })).toBe(false);
		expect(Object.keys(read)).toEqual(['$type', '$text']);
		const frozen = carryParsed(read, Object.freeze({ $type: 1, $text: 'y' }));
		expect(isParsed(frozen)).toBe(true);
		expect(isParsed({ ...frozen })).toBe(false);
		expect(isParsed({ $type: 1, $source: Source.Ts })).toBe(false);
		expect(isNode(factoryNode({ $type: 1 }))).toBe(true);
		expect(isNode({ $type: 1, $source: Source.Factory })).toBe(false);
		expect(isNode({ $type: 1, _name: 'x' })).toBe(false);
		expect(hasKind({ kind: 'node' })).toBe(true);
		expect(hasKind({ kind: 1 })).toBe(false);
		expect(coerceBooleanKeywordStorage(undefined)).toBe(false);
		expect(coerceBooleanKeywordStorage(false)).toBe(false);
		expect(coerceBooleanKeywordStorage([])).toBe(false);
		expect(coerceBooleanKeywordStorage(['x'])).toBe(true);
		expect(coerceBitflagStorage('a', ['a', 'b'])).toBe(1);
		expect(coerceBitflagStorage(['a', 'b'], ['a', 'b'])).toBe(3);
		expect(coerceBitflagStorage(false, ['a'])).toBeUndefined();
	});
});

describe('isErrorNode', () => {
	it('accepts a node of the error kind, whatever made it, and nothing else', () => {
		const error = { $type: ERROR_KIND_ID, $text: '1 $', $_layout: { at: { $treeHandle: 2, $span: { start: 4, end: 7 }, $type: ERROR_KIND_ID } } };
		holdParsedTree(asReadOutput(error), mintTreeToken(1));
		expect(isErrorNode(error)).toBe(true);
		expect(isErrorNode(factoryNode({ $type: ERROR_KIND_ID, $text: '1 $' }))).toBe(true);
		expect(isErrorNode(factoryNode({ $type: 1, $text: 'x' }))).toBe(false);
		expect(isErrorNode({ $type: ERROR_KIND_ID, $text: '1 $' })).toBe(false);
		expect(isErrorNode({ $type: 1, $source: Source.Ts, $text: 'x' })).toBe(false);
		expect(isErrorNode(ERROR_KIND_ID)).toBe(false);
	});
});
