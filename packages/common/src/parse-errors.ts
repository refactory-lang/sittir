import type { ErrorRegion } from '@semmetree/types';

/**
 * Thrown by `engine.parse(source, { errors: 'throw' })` when the source did
 * not parse cleanly, and by a portable surface's `parse` when an error leaves no
 * file structure to return.
 */
export class ParseErrors extends Error {
	/** Every region of the source that did not parse, in source order, as the root's `$errors` lists them. */
	readonly errors: readonly ErrorRegion[];

	/**
	 * @param errors - The parse's ERROR and MISSING regions; at least one.
	 * @param message - The error's message; by default one that lists every region.
	 */
	constructor(
		errors: readonly ErrorRegion[],
		message = `the source did not parse: ${errors
			.map(({ kind, span }) => (kind === 'missing' ? `missing token at ${span.start}` : `error at ${span.start}..${span.end}`))
			.join(', ')}`
	) {
		super(message);
		this.name = 'ParseErrors';
		this.errors = errors;
	}
}
