import { expectTypeOf } from 'vitest';
import type { WireConfig } from '../../dsl/wire/wire.ts';
import type { EnrichedGrammar } from '../../dsl/enrich.ts';
import type rustBase from 'tree-sitter-rust/grammar.js';

// `wire` receives the ENRICHED schema (`enrich(base)` emits `EnrichedGrammar<…>`),
// and `WireConfig` reads its schema's rules directly. So a rule callback's
// `previous`/`original` is the rule's POST-ENRICH shape — preserved precisely,
// not flattened to `any`/`GrammarRule`.
type Enriched = EnrichedGrammar<typeof rustBase>;
type Rules = NonNullable<WireConfig<Enriched>['rules']>;
type BinPrev = Rules['binary_expression'] extends (($: any, p: infer P) => any) | undefined ? P : never;

expectTypeOf<BinPrev>().toEqualTypeOf<Enriched['rules']['binary_expression']>();
