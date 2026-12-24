import { dataOf } from '../../src/handle.ts';
import { SOURCE } from '../../src/source-stamp.ts';
import { Source } from '../../src/source.ts';

type Data = Readonly<Record<string, unknown>> & { readonly $_layout?: { readonly trivia?: object; readonly units?: readonly object[] } };

const isObject = (value: unknown): value is object => typeof value === 'object' && value !== null;

/** The data objects object storage keeps under `root`, its own first, each as often as it stands there. */
export function storedUnder(root: object): object[] {
	const found: object[] = [];
	const work: unknown[] = [dataOf(root)];
	while (work.length > 0) {
		const next = work.pop();
		if (Array.isArray(next)) for (const entry of next) work.push(entry);
		if (!isObject(next) || Array.isArray(next)) continue;
		found.push(next);
		const data = next as Data;
		for (const key in data) if (key.startsWith('_')) work.push(data[key]);
		for (const sides of [data.$_layout?.trivia, ...(data.$_layout?.units ?? [])]) if (isObject(sides)) for (const side of ['leading', 'trailing', 'inner']) work.push((sides as Data)[side]);
	}
	return found;
}

/** The built data objects that stand under more than one of `roots`, or twice under one. */
export function repeatedUnder(...roots: readonly object[]): object[] {
	const built = roots.flatMap(storedUnder).filter((data) => (data as { readonly [SOURCE]?: Source })[SOURCE] === Source.Factory);
	return built.filter((data, at) => built.indexOf(data) !== at);
}
