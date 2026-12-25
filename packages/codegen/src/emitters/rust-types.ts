import type { RustTypeInput } from './inputs/render-module.ts';

export const rustType = (name: string, ...args: readonly RustTypeInput[]): RustTypeInput => ({ name, args });

export const coreType = (name: string, ...args: readonly RustTypeInput[]): RustTypeInput => ({ path: ['sittir_core'], name, args });

export const coreModuleType = (module: string, name: string): RustTypeInput => ({ path: ['sittir_core', module], name, args: [] });
