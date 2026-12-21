import type { WithEnrichedShape } from '../../../dsl/enrich.ts';
import type { RustGrammarShape } from '../../grammar-shape.rust.ts';
import type { RustEnrichedShape } from '../../../../../rust/.sittir/enriched-shape.ts';

declare const base: RustGrammarShape & WithEnrichedShape<RustEnrichedShape>;
export default base;
