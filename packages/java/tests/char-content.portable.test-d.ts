/**
 * A character literal's content reads one part of a string: its text, or an escape as a string holds it.
 */

import type * as V from '@semmetree/types/vocabulary';
import type { JavaMap } from '../src/portable/map.ts';

type Holds<S, A> = [Extract<S, A>] extends [never] ? false : true;
type Content = JavaMap['overrides']['literal.character']['content'];

export const text: Holds<Content, string> = true;
export const escape: Holds<Content, V.Read<JavaMap, 'literal.string.escape'>> = true;
