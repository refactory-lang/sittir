import type { BaseRows } from './base-slice.ts';

export interface RowsByHolder<Holder> {
	get(holder: Holder): BaseRows | undefined;
	set(holder: Holder, rows: BaseRows): unknown;
	delete(holder: Holder): boolean;
}

export class ReplacementTable<Holder> {
	readonly #rows: RowsByHolder<Holder>;

	constructor(rows: RowsByHolder<Holder>) {
		this.#rows = rows;
	}

	rowsOf(holder: Holder): BaseRows {
		const rows = this.#rows.get(holder);
		if (rows === undefined) throw new Error('the replacement table has no rows of a changed node that names it');
		return rows;
	}

	give(holder: Holder, rows: BaseRows): void {
		this.#rows.set(holder, rows);
	}

	settle(holder: Holder, from: Holder, into: Holder): void {
		const rows = this.rowsOf(holder).settled();
		this.#rows.delete(holder);
		this.#rows.delete(from);
		this.#rows.set(into, rows);
	}

	drop(holder: Holder): void {
		this.#rows.delete(holder);
	}
}
