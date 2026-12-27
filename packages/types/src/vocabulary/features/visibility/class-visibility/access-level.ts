import type { GrammarMap } from '../../../map.ts';
import type { Under } from '../../../utils.ts';
export namespace AccessLevel {
	export interface Protected<
		G extends GrammarMap,
		K extends
			| Under<'declaration.member.accessor'>
			| Under<'declaration.member.constructor'>
			| Under<'declaration.member.field'>
			| Under<'declaration.member.method'>
			| Under<'declaration.member.property'>
			| Under<'declaration.parameter'>
			| Under<'declaration.type.class'>
			| Under<'declaration.type.enum'>
			| Under<'declaration.type.interface'> = never
	> {}
}
