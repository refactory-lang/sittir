import rust from '../src/index.ts';
import { describeFoldRebuild } from '../../common/tests/support/fold-rebuild.ts';

describeFoldRebuild(rust, [
	['qualified_identifier', 'fn f() -> io::Result<()> {}\n'],
	['qualified_identifier', 'fn f() {\n    a::b();\n}\n'],
	['qualified_identifier', 'type T = <T as a::B>::C;\n']
]);
