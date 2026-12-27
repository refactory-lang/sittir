export type * from './declaration.ts';
export type * from './extern.ts';
export type * from './type.ts';

/** Foreign function interface: a method another language defines, declared with the interface it is called by. */
export interface ForeignFunctionInterface {
	readonly 'foreign-function-interface': true;
}
