/**
 * Type-level pins: a form named after a token takes the value of the one slot it leaves, or the arguments of the
 * builder of the one kind that slot holds. The loose surface takes the config beside them.
 *
 * Compile-time only: `pnpm --filter @semmetree/regex type-check`.
 */

import regex from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const loose = await createEngine(regex);
const strict = await createEngine(regex, { api: 'strict' });

const term = strict.build.term(strict.build.term.group({ content: strict.build.patternCharacter('a') }));
const pattern = strict.build.pattern(term);

export function takesThePattern(): unknown[] {
	return [
		strict.build.lookaheadAssertion.eq(pattern),
		strict.build.lookbehindAssertion.bang(term),
		loose.build.lookaheadAssertion.bang(pattern),
		loose.build.lookaheadAssertion.bang(term),
		loose.build.lookaheadAssertion.bang({ pattern }),
		loose.build.term.group.startAssertion(),
		loose.build.term.group.anyCharacter(loose.build.zeroOrMore({}))
	];
}

export function refusals(): unknown[] {
	return [
		// @ts-expect-error the form leaves one slot, so it takes the pattern
		strict.build.lookaheadAssertion.eq({ pattern }),
		// @ts-expect-error the pattern is required
		loose.build.lookaheadAssertion.eq(),
		// @ts-expect-error the form sets the operator
		loose.build.lookaheadAssertion.eq({ pattern, operator: '!' })
	];
}
