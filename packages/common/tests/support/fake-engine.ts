import type { AnyUntypedNode, EngineIdentity, Rendered, TriviaFacts } from '@sittir/types';
import type { EngineHandle, LiveEngine } from '../../src/engine-scope.ts';
import { asReadOutput, holdParsedTree } from '../../src/node-data.ts';
import { mintTreeToken } from '../../src/tree-token.ts';

/** `data` marked as a read gives what it returns: read provenance and a tree token. */
export function asRead<T extends object>(data: T): T {
	holdParsedTree(asReadOutput(data), mintTreeToken(0));
	return data;
}

export function triviaFacts(comment?: (text: string) => AnyUntypedNode): TriviaFacts {
	return {
		kindName: (type) => (type === 9 ? 'comment' : undefined),
		kinds: new Set(['comment']),
		innerKinds: new Set<string>(),
		rebuildWrappers: new Set<number>(),
		listKinds: new Set<number>(), layout: new Set<number>(), innerRegions: new Map<number, readonly string[]>(), namedUnits: new Set<number>(),
		...(comment === undefined ? {} : { comment })
	};
}

export function liveHandle(
	options: { readonly render?: (node: AnyUntypedNode | number) => string; readonly trivia?: TriviaFacts } = {}
): EngineHandle {
	const live: LiveEngine = {
		language: { name: 'fake', fileTypes: [], is: {}, kinds: {}, load: () => Promise.reject(new Error('type-only')) },
		renderModuleHash: 'hash',
		options: undefined,
		trivia: options.trivia ?? triviaFacts(),
		rootKinds: [],
		render: (node) => ({ toString: () => options.render?.(node) ?? '' }) as Rendered,
		query: () => {
			throw new Error('fake engine has no parsed trees');
		},
		write: () => {
			throw new Error('fake engine writes no files');
		}
	};
	return { current: live, settle: (node) => node, admit: () => undefined };
}

export function detach(handle: EngineHandle): EngineIdentity {
	const { render: _render, query: _query, ...identity } = handle.current as LiveEngine;
	handle.current = identity;
	return identity;
}
