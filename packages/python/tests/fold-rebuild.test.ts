import python from '../src/index.ts';
import { describeFoldRebuild } from '../../common/tests/support/fold-rebuild.ts';

describeFoldRebuild(python, [
	['spread_pattern', 'match objects:\n    case [first, *objects]:\n        pass\n'],
	['spread_pattern', 'first, *rest = values\n'],
	['map_spread_pattern', 'match x:\n    case {"a": 1, **rest}:\n        pass\n'],
	['map_spread_pattern', 'def f(**rest):\n    pass\n'],
	['lambda_expression', '[a for a in lambda: b]\n'],
	['lambda_expression', 'f = lambda: b\n'],
	['lambda_expression', 'lambda x, y: x\n'],
	['bare_tuple_pattern', 'match x:\n    case a, b:\n        pass\n'],
	['bare_tuple_pattern', 'a, b = c\n']
]);
