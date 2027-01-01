// A read node crosses with its present slots in the model's slot order,
// whichever of them are optional, and with no key for an absent one; a
// presence slot is never absent, since it holds its boolean either way.
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { nativeEngineOf, type NativeModuleLike } from '@semmetree/common/engine';

const native = createRequire(import.meta.url)('../native/index.cjs') as NativeModuleLike;
const engine = nativeEngineOf(native);

function firstStatement(source: string): object {
	const { treeId } = JSON.parse(engine.parse(source)) as { treeId: number };
	try {
		const root = engine.read(treeId, 0, Infinity);
		if (typeof root !== 'object' || !('_statements' in root)) throw new Error('expected the root to read as a node with statements');
		return (root._statements as object[])[0]!;
	} finally {
		native.disposeTree(treeId);
	}
}

describe('a read node', () => {
	it('writes a present optional slot between required ones, in slot order, and every presence slot', () => {
		expect(Object.keys(firstStatement('fn f() -> u8 {}'))).toEqual(['$type', '$_layout', '_defaultness', '_const', '_async', '_unsafe', '_name', '_parameters', '_return_type', '_body']);
	});

	it('writes every slot it holds in the order the model declares them', () => {
		expect(Object.keys(firstStatement('struct S<T> where T: X { a: T }'))).toEqual([
			'$type',
			'$_layout',
			'_name',
			'_type_parameters',
			'_where_clause',
			'_body'
		]);
	});
});
