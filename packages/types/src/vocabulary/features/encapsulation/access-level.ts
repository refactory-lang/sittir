import type { GrammarMap } from '../../map.ts';
import type { Under } from '../../utils.ts';
export namespace AccessLevel {
	export interface PrivateName<
		G extends GrammarMap,
		K extends Exclude<
			| Under<'declaration.member.accessor'>
			| Under<'declaration.member.field'>
			| Under<'declaration.member.method'>
			| Under<'declaration.member.property'>,
			| Under<'declaration.member.accessor.getter.signature.abstract'>
			| Under<'declaration.member.accessor.setter.signature.abstract'>
			| Under<'declaration.member.field.abstract'>
			| Under<'declaration.member.method.signature.abstract'>
			| Under<'declaration.member.property.signature.abstract'>
		> = never
	> {
		readonly abstract?: never;
		readonly ambient?: never;
		readonly computed?: never;
	}
}
