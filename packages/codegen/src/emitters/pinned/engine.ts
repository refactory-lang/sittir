import type * as Common from '@sittir/common';
import type * as Rust from '@sittir/rust';
import type * as TypeScript from '@sittir/typescript';

export function pinnedEngine(common: typeof Common, typescript: typeof TypeScript) {
	return common.createEngine(typescript.default);
}

export type PinnedBuilders = Awaited<ReturnType<typeof pinnedEngine>>['build'];

export type PinnedKinds = Awaited<ReturnType<typeof pinnedEngine>>['kinds'];

export function pinnedRustEngine(common: typeof Common, rust: typeof Rust) {
	return common.createEngine(rust.default);
}

export type PinnedRustBuilders = Awaited<ReturnType<typeof pinnedRustEngine>>['build'];

export type PinnedRustKinds = Awaited<ReturnType<typeof pinnedRustEngine>>['kinds'];

export type PinnedRead = (text: string) => ReturnType<Awaited<ReturnType<typeof pinnedEngine>>['parse']>['statements'] extends () => infer R ? R : never;

export type PinnedPrint = (node: object) => string;
