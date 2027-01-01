import type { WithEnrichedShape } from '../../../dsl/enrich.ts';
import type { ScmGrammarShape } from '../../grammar-shape.scm.ts';
import type { ScmEnrichedShape } from '../../../../../scm/.smtree/enriched-shape.ts';

declare const base: ScmGrammarShape & WithEnrichedShape<ScmEnrichedShape>;
export default base;
