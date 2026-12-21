import type { WithEnrichedShape } from '../../../dsl/enrich.ts';
import type { RegexGrammarShape } from '../../grammar-shape.regex.ts';
import type { RegexEnrichedShape } from '../../../../../regex/.sittir/enriched-shape.ts';

declare const base: RegexGrammarShape & WithEnrichedShape<RegexEnrichedShape>;
export default base;
