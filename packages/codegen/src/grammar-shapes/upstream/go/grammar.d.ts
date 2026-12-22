import type { WithEnrichedShape } from '../../../dsl/enrich.ts';
import type { GoGrammarShape } from '../../grammar-shape.go.ts';
import type { GoEnrichedShape } from '../../../../../go/.sittir/enriched-shape.ts';

declare const base: GoGrammarShape & WithEnrichedShape<GoEnrichedShape>;
export default base;
