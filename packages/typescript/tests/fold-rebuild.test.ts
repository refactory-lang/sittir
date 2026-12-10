import typescript from '../src/index.ts';
import { describeFoldRebuild } from '../../common/tests/support/fold-rebuild.ts';

describeFoldRebuild(typescript, [
	['qualified_identifier', 'let x: Iterable.Keyed<K, V>;\n'],
	['qualified_identifier', 'let x: typeof a.b;\n']
]);
