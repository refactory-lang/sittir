import type { GrammarMap } from '../../../map.ts';
import type { Under } from '../../../utils.ts';
export namespace AccessLevel {
	export namespace Private {
		export interface File<
			G extends GrammarMap,
			K extends
				| Under<'declaration.type.class'>
				| Under<'declaration.type.delegate'>
				| Under<'declaration.type.enum'>
				| Under<'declaration.type.interface'>
				| Under<'declaration.type.struct'> = never
		> {}
	}
}
