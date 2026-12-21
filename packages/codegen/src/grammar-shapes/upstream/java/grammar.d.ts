import type { WithEnrichedShape } from '../../../dsl/enrich.ts';
import type { JavaGrammarShape } from '../../grammar-shape.java.ts';
import type { JavaEnrichedShape } from '../../../../../java/.sittir/enriched-shape.ts';

declare const base: JavaGrammarShape & WithEnrichedShape<JavaEnrichedShape>;
export default base;
