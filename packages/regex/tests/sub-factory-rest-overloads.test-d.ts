/**
 * Type-level pin: a sub-factory forwarding to a coercer whose overloads mix an
 * readonly array form with a rest form takes the rest form's own elements
 * and preserves its non-empty cardinality.
 *
 * Compile-time only: `pnpm --filter @semmetree/regex type-check`.
 */

import regex from '@semmetree/regex';
import type { Term } from '@semmetree/regex';
import { createEngine } from '@semmetree/common';

const rx = await createEngine(regex);

declare const term: Term.Bound;
rx.build.pattern.alternation(term, term);
rx.build.pattern.alternation([term, term]);
// @ts-expect-error an alternation requires two terms, as its rule does
rx.build.pattern.alternation(term);
// @ts-expect-error an alternation requires two terms in one array as well
rx.build.pattern.alternation([term]);
declare const middle: Term.Bound[];
const existing = rx.build.alternation(term, term);
rx.build.pattern.alternation(existing);
rx.build.pattern.alternation(term, ...middle, term);
rx.build.pattern.alternation([term, ...middle, term]);
rx.build.pattern({ content: { $type: rx.kinds.Alternation, terms: [term, term] } });
rx.build.pattern({ content: { $type: rx.kinds.Alternation, terms: [term, ...middle, term] } });
// @ts-expect-error a nested alternation config's lone term is no list of two
rx.build.pattern({ content: { $type: rx.kinds.Alternation, terms: term } });
// @ts-expect-error a nested alternation config's list of one term is refused
rx.build.pattern({ content: { $type: rx.kinds.Alternation, terms: [term] } });
// @ts-expect-error an alternation requires terms
rx.build.pattern.alternation();
// @ts-expect-error a number is not an alternation term
rx.build.pattern.alternation(42);
