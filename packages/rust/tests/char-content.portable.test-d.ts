/**
 * A character literal's content reads one part of a string: its text, or an escape as a string holds it. Java's
 * character literal is one token until a grammar refinement splits its escapes from its text, so its content is text.
 */

import type * as V from '@semmetree/types/vocabulary';
import type { RustMap } from '../src/portable/map.ts';

type Holds<S, A> = [Extract<S, A>] extends [never] ? false : true;
type Content = RustMap['overrides']['literal.character']['content'];

export const text: Holds<Content, string> = true;
export const escape: Holds<Content, V.Read<RustMap, 'literal.string.escape'>> = true;
