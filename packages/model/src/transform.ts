import type { RuntimeRule } from './runtime-shapes.ts';
import type { SemmetreeRuleFn } from './wire.ts';

export type ReplacingFn = ($: Parameters<SemmetreeRuleFn>[0], member: RuntimeRule) => RuntimeRule;
