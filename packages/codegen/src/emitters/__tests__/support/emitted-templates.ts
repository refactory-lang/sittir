import type { Body } from '@semmetree/model/render-body';
import type { EmittedTemplates } from '../../templates.ts';

export function emittedTemplates(bodies: Readonly<Record<string, Body>>): EmittedTemplates {
	return {
		bodies: new Map(Object.entries(bodies)),
		droppedTokens: [],
		seamCensus: {
			boundaries: [],
			staticGlued: 0,
			staticSpaced: 0,
			runtimeDerivable: 0,
			runtimeVarying: 0,
			preferenceOrigin: 0,
			literalDefaultOrigin: 0,
			wordDefaultOrigin: 0,
			cascadeOrigin: 0,
			fallbackOrigin: 0
		}
	};
}
