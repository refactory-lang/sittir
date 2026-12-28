import type { GrammarMap } from '../../../map.ts';
import type { Under } from '../../../utils.ts';
export namespace AccessLevel {
	export namespace Private {
		export interface Protected<
			G extends GrammarMap,
			K extends
				| Under<'declaration.constant'>
				| Under<'declaration.member.accessor'>
				| Under<'declaration.member.constructor'>
				| Under<'declaration.member.event'>
				| Under<'declaration.member.field'>
				| Under<'declaration.member.index'>
				| Under<'declaration.member.method'>
				| Under<'declaration.member.property'>
				| Under<'declaration.parameter'>
				| Under<'declaration.type.class'>
				| Under<'declaration.type.delegate'>
				| Under<'declaration.type.enum'>
				| Under<'declaration.type.interface'>
				| Under<'declaration.type.struct'> = never
		> {}
	}
	export namespace Protected {
		export interface Internal<
			G extends GrammarMap,
			K extends
				| Under<'declaration.constant'>
				| Under<'declaration.member.accessor'>
				| Under<'declaration.member.constructor'>
				| Under<'declaration.member.event'>
				| Under<'declaration.member.field'>
				| Under<'declaration.member.index'>
				| Under<'declaration.member.method'>
				| Under<'declaration.member.property'>
				| Under<'declaration.parameter'>
				| Under<'declaration.type.class'>
				| Under<'declaration.type.delegate'>
				| Under<'declaration.type.enum'>
				| Under<'declaration.type.interface'>
				| Under<'declaration.type.struct'> = never
		> {}
	}
}
