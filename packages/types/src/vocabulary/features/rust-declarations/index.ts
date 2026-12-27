export type * from './argument.ts';
export type * from './attribute.ts';
export type * from './clause.ts';
export type * from './declaration.ts';
export type * from './element.ts';
export type * from './pattern.ts';
export type * from './statement.ts';

/** Rust's declarations: `mut` and `ref` bindings, `let … else`, signature modifiers, levels on modules, variants and imports, an attribute's tokens and value, and the attributes only Rust places. */
export interface RustDeclarations {
	readonly 'rust-declarations': true;
}
