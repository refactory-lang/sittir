import { isLive, type EngineHandle } from './engine-scope.ts';

export interface OpenScope {
	readonly number: number;
	closed: boolean;
}

export function closes(scopes: OpenScope[], scope: OpenScope, building: boolean, engine: EngineHandle['current']): boolean {
	if (!isLive(engine)) {
		for (const open of scopes) open.closed = true;
		scopes.length = 0;
		return false;
	}
	const inner = scopes.at(-1)!;
	if (inner !== scope) throw new Error(`commit scope ${scope.number} closed while scope ${inner.number}, opened inside it, is still open: close scope ${inner.number} first`);
	if (building) throw new Error(`commit scope ${scope.number} closed while a build is running`);
	scopes.pop();
	return (scope.closed = true);
}

export function runWithin<S extends OpenScope, T>(scopes: readonly S[], scope: S, close: (scope: S) => void, run: () => T): T {
	try {
		return run();
	} finally {
		for (let inner = scopes.at(-1); inner !== undefined && inner !== scope; inner = scopes.at(-1)) close(inner);
		close(scope);
	}
}
