const settle = (resolve: (value: number) => void): void => resolve(42);

/** `held` with a member named `then`: one `await` calls unless `then` is given as anything but a function. */
export function promiseLike<T extends object>(held: T, then: unknown = settle): T {
	// oxlint-disable-next-line unicorn/no-thenable -- the tests that use it are about results that are promises
	return Object.assign(held, { then });
}
