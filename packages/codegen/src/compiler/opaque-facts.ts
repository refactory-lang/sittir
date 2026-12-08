declare const OPAQUE_FACTS: unique symbol;

export type OpaqueFacts = { readonly [OPAQUE_FACTS]: true };

export function opaqueFacts(facts: Readonly<Record<string, unknown>>): OpaqueFacts {
	return facts as unknown as OpaqueFacts;
}
