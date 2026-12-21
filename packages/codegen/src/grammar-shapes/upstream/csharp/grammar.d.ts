import type { WithEnrichedShape } from '../../../dsl/enrich.ts';
import type { CsharpGrammarShape } from '../../grammar-shape.csharp.ts';
import type { CsharpEnrichedShape } from '../../../../../csharp/.sittir/enriched-shape.ts';

declare const base: CsharpGrammarShape & WithEnrichedShape<CsharpEnrichedShape>;
export default base;
