import type { RustTypeInput } from './inputs/render-module.ts';

export const rustType = (name: string, ...args: RustTypeInput['args']): RustTypeInput => ({ name, args });

export const coreType = (name: string, ...args: RustTypeInput['args']): RustTypeInput => ({ path: ['semmetree_core'], name, args });

export const coreModuleType = (module: string, name: string): RustTypeInput => ({ path: ['semmetree_core', module], name, args: [] });
