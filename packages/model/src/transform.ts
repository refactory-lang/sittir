import type { RuntimeRule } from './runtime-shapes.ts';
import type { SittirRuleFn } from './wire.ts';

export type ReplacingFn = ($: Parameters<SittirRuleFn>[0], member: RuntimeRule) => RuntimeRule;
