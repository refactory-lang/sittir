import type { WithEnrichedShape } from '../../../dsl/enrich.ts';
import type { PythonGrammarShape } from '../../grammar-shape.python.ts';
import type { PythonEnrichedShape } from '../../../../../python/.sittir/enriched-shape.ts';

declare const base: PythonGrammarShape & WithEnrichedShape<PythonEnrichedShape>;
export default base;
