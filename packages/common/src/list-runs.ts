export interface ItemRun {
	readonly from: number;
	readonly item: number;
	readonly length: number;
	readonly untouched: boolean;
	readonly others?: true;
}

interface Chain {
	readonly run: ItemRun;
	readonly before: Chain | undefined;
	readonly items: number;
}

const endOf = ({ from, length }: ItemRun): number => from + length;

const areInOrder = (runs: readonly ItemRun[]): boolean => runs.every((run, at) => at === 0 || endOf(runs[at - 1]!) <= run.from);

export function addRun(runs: ItemRun[], run: ItemRun): void {
	if (run.length === 0) return;
	const last = runs.at(-1);
	if (last !== undefined && last.untouched === run.untouched && last.others === run.others && endOf(last) === run.from && last.item + last.length === run.item) runs[runs.length - 1] = { ...last, length: last.length + run.length };
	else runs.push(run);
}

export function standingRuns(runs: readonly ItemRun[], before: number, after: number): readonly ItemRun[] {
	const inOrder = areInOrder(runs);
	const changePlaces = !inOrder && before === after && holdAll(runs, before);
	const standing: ItemRun[] = [];
	let [from, item] = [0, 0];
	const takePlaces = (nextFrom: number, nextItem: number): void => {
		const length = Math.min(nextFrom - from, nextItem - item);
		if (length > 0) standing.push({ from, item, length, untouched: false, others: true });
	};
	const standsStill = changePlaces ? runs.flatMap((run) => (run.from === run.item ? [{ ...run, others: true as const }] : [])) : undefined;
	for (const run of inOrder ? runs : (standsStill ?? mostInOrder(runs))) {
		takePlaces(run.from, run.item);
		standing.push(run);
		[from, item] = [endOf(run), run.item + run.length];
	}
	takePlaces(before, after);
	return standing;
}

function holdAll(runs: readonly ItemRun[], count: number): boolean {
	const sorted = [...runs].sort((one, other) => one.from - other.from);
	return sorted.every((run, at) => run.from === (at === 0 ? 0 : endOf(sorted[at - 1]!))) && sorted.length > 0 && endOf(sorted.at(-1)!) === count;
}

function mostInOrder(runs: readonly ItemRun[]): readonly ItemRun[] {
	const ends = runs.map(endOf).sort((one, other) => one - other);
	const best: (Chain | undefined)[] = [];
	const itemsOf = (chain: Chain | undefined): number => chain?.items ?? 0;
	let longest: Chain | undefined;
	for (const run of runs) {
		let before: Chain | undefined;
		for (let at = countUpTo(ends, run.from); at > 0; at &= at - 1) if (itemsOf(best[at]) > itemsOf(before)) before = best[at];
		const chain = { run, before, items: itemsOf(before) + run.length };
		for (let at = countUpTo(ends, endOf(run)); at <= ends.length; at += at & -at) if (itemsOf(best[at]) < chain.items) best[at] = chain;
		if (chain.items > itemsOf(longest)) longest = chain;
	}
	const kept: ItemRun[] = [];
	for (let chain = longest; chain !== undefined; chain = chain.before) kept.push(chain.run);
	return kept.reverse();
}

function countUpTo(sorted: readonly number[], value: number): number {
	let [low, high] = [0, sorted.length];
	while (low < high) {
		const middle = (low + high) >>> 1;
		if (sorted[middle]! <= value) low = middle + 1;
		else high = middle;
	}
	return low;
}
