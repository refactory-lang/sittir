export type * from './clause.ts';
export type * from './declaration.ts';

/** TypeScript's declarations: abstract fields and construct signatures, parameters that declare a field, and the `implements` clause. */
export interface TypeScriptDeclarations {
	readonly 'typescript-declarations': true;
}
