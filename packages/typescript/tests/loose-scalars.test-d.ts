/**
 * Type-level pins for a number and a boolean given to a loose slot of several kinds. The slot takes one where it can
 * hold the literal itself, or a kind that takes the literal alone; a class body holds neither.
 *
 * Compile-time only: `pnpm --filter @semmetree/typescript type-check`.
 */

import typescript from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const { build } = await createEngine(typescript);

enum Status {
	Ok = 200
}

export function taken(): void {
	build.returnStatement(1);
	build.returnStatement(Status.Ok);
	build.array(1, Status.Ok);
	build.returnStatement(false);
	build.array(1, 10n, true);
	build.statementBlock(build.returnStatement(1));
	build.arrowFunction.callSignature({ parameters: build.formalParameters(), body: 1 });
	build.classDeclaration({ name: 'A', body: [] });
	build.classDeclaration({ name: 'A', body: build.classBody() });
}

export function refused(): void {
	// @ts-expect-error a class body holds members, and a number is none
	build.classBody(1);
	// @ts-expect-error nor is a bigint
	build.classBody(0n);
	// @ts-expect-error nor is a boolean
	build.classBody(false);
	// @ts-expect-error the body of a class takes what a class body takes
	build.classDeclaration({ name: 'A', body: [false] });
	// @ts-expect-error a number there is refused as well
	build.classDeclaration({ name: 'A', body: 1 });
}
