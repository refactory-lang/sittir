// Original runs carry only their first index and length. Insertions carry
// occurrence tokens, so two placements of the same value can move independently.
export class Order {
	#parts;
	#length;

	constructor(length) {
		this.#parts = length ? [{ start: 0, length }] : [];
		this.#length = length;
	}

	get length() {
		return this.#length;
	}

	get pieces() {
		return this.#parts.length;
	}

	at(index) {
		if (!Number.isInteger(index) || index < 0 || index >= this.#length) return undefined;
		for (const part of this.#parts) {
			if (index < part.length) return Array.isArray(part) ? part[index] : part.start + index;
			index -= part.length;
		}
	}

	*entries() {
		for (const part of this.#parts) {
			if (Array.isArray(part)) yield* part;
			else for (let i = 0; i < part.length; i++) yield part.start + i;
		}
	}

	// Split only the piece containing this boundary. Caller normalizes indices.
	#split(offset) {
		for (const [i, part] of this.#parts.entries()) {
			if (offset === 0) return i;
			if (offset < part.length) {
				if (Array.isArray(part)) {
					this.#parts.splice(i + 1, 0, part.splice(offset));
				} else {
					this.#parts.splice(i + 1, 0, { start: part.start + offset, length: part.length - offset });
					part.length = offset;
				}
				return i + 1;
			}
			offset -= part.length;
		}
		return this.#parts.length;
	}

	splice(start, deleteCount, ...tokens) {
		if (!deleteCount && !tokens.length) return;
		const first = this.#split(start);
		const end = this.#split(start + deleteCount);
		this.#length += tokens.length - deleteCount;
		if (tokens.length) {
			this.#parts.splice(first, end - first, tokens);
			return;
		}
		this.#parts.splice(first, end - first);
		const left = this.#parts[first - 1];
		const right = this.#parts[first];
		if (left && right && !Array.isArray(left) && left.start + left.length === right.start) {
			left.length += right.length;
			this.#parts.splice(first, 1);
		}
	}
}
