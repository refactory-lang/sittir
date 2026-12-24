import type { BoundNaming } from './vocabulary.ts';

export const snake = (s: string): string => s.replace(/(?<!^)(?=[A-Z])/g, '_').toLowerCase();
export const camel = (s: string): string =>
	s.replace(/^_+/, '').replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
export const tsname = (seg: string): string =>
	seg
		.split('_')
		.map((w) => w.charAt(0).toUpperCase() + w.slice(1))
		.join('');
export const boundKindName = (vocab: string, hidden: boolean, naming: BoundNaming): string => {
	const segments = vocab.split('.');
	const keeps = (at: number): boolean => at === segments.length - 1 || !naming.shortened.has(segments.slice(0, at + 1).join('.'));
	const kept = segments.filter((_, at) => keeps(at));
	const [root = '', subNamespace = ''] = segments;
	const ordered = naming.subNamespaces.has(`${root}.${subNamespace}`) && keeps(0) && keeps(1) ? [subNamespace, root, ...kept.slice(2)] : kept;
	return `${hidden ? '_' : ''}${ordered.reverse().join('_')}`;
};
