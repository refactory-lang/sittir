import { GENERATED_HEADER, asciiJson } from '../util/generated-source.ts';
import type { NodeMap } from '../compiler/types.ts';
import { PORTABLE_SURFACE_FILE, moduleSpecifier } from '../grammars.ts';
import { languageApiName } from '@sittir/model/grammars';
import type { DescriptorEmitInput, IndexEmitInput } from './inputs/small-modules.ts';

export interface EmitIndexConfig {
	grammar: string;
	nodeMap: NodeMap;
	portable?: boolean;
}

export function descriptorEmitInput(config: EmitIndexConfig): DescriptorEmitInput {
	return {
		grammar: config.grammar,
		api: languageApiName(config.grammar),
		fileTypes: config.nodeMap.fileTypes,
		...(config.portable === true ? { portableSurface: moduleSpecifier('descriptor.ts', PORTABLE_SURFACE_FILE) } : {})
	};
}

export function descriptorText(input: DescriptorEmitInput): string {
	const { api, grammar: self, portableSurface } = input;
	return [
		GENERATED_HEADER,
		'',
		"import type { ApiSurface, BuilderMode, CreateEngineOptions, Engine as EngineOf, Language } from '@sittir/types';",
		`import type { ${api} } from './api.js';`,
		"import { languageGuards } from '@sittir/common/language';",
		`import * as ${self} from './descriptor.js';`,
		"import { TSKindId } from './kinds.js';",
		"import { guardsWith } from './is.js';",
		...(portableSurface !== undefined
			? [
					"import { portable, portableGuardsOf } from '@sittir/common/portable';",
					`import type { PortableIs, PortableKinds } from '${portableSurface}';`
				]
			: []),
		'',
		"export type * from './types.js';",
		"export type * from './options.js';",
		"export type { IsGuards } from './is.js';",
		`export type { ${api} } from './api.js';`,
		"export type { CSTNode } from '@sittir/types';",
		`export type Engine<M extends ApiSurface = 'default'> = EngineOf<${api}, M>;`,
		'',
		`export const name = '${self}';`,
		`export const fileTypes: readonly string[] = Object.freeze(${asciiJson(input.fileTypes)});`,
		...(portableSurface !== undefined
			? [
					'export const kinds: typeof TSKindId & { readonly portable: PortableKinds } = Object.freeze({ ...TSKindId, portable: portable.kinds as PortableKinds });',
					`export const is = languageGuards(guardsWith, ${self}, (language) => ({ portable: portableGuardsOf(language) as PortableIs }));`
				]
			: ['export const kinds = TSKindId;', `export const is = languageGuards(guardsWith, ${self});`]),
		`export const load: Language<${api}>['load'] = () => import('./api.js').then((m) => m.hooks);`,
		`export const createEngine: Language<${api}>['createEngine'] = <const R extends ${api}['options'], const M extends BuilderMode>(options?: CreateEngineOptions<${api}, R, M>) =>`,
		`\timport('@sittir/common').then((m) => m.createEngine<${api}, R, M>(${self}, options));`,
		'',
		`void (${self} satisfies Language<${api}>);`,
		''
	].join('\n');
}

export function indexEmitInput(): IndexEmitInput {
	return {};
}

export function indexText(_input: IndexEmitInput): string {
	return [
		GENERATED_HEADER,
		'',
		"export * as default from './descriptor.js';",
		"export type * from './descriptor.js';",
		''
	].join('\n');
}
