/**
 * A character literal's content reads one part of a string: its text, or an escape as a string holds it.
 */

import type * as V from '@semmetree/types/vocabulary';
import type { GoMap } from '../src/portable/map.ts';

type Holds<S, A> = [Extract<S, A>] extends [never] ? false : true;
type Content = GoMap['overrides']['literal.character']['content'];

export const text: Holds<Content, string> = true;
export const escape: Holds<Content, V.Read<GoMap, 'literal.string.escape'>> = true;
