import type { WithEnrichedShape } from '../../../../dsl/enrich.ts';
import type { TypescriptGrammarShape } from '../../../grammar-shape.typescript.ts';
import type { TypescriptEnrichedShape } from '../../../../../../typescript/.sittir/enriched-shape.ts';

declare const base: TypescriptGrammarShape & WithEnrichedShape<TypescriptEnrichedShape>;
export default base;
