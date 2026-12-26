import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import rust from '../src/index.ts';

const rs = await sharedEngine(() => createEngine(rust));

const errorsOf = (source: string): readonly unknown[] => rs.parse(source).$errors;

describe('the safety of an item in an extern block', () => {
	it.each([
		['safe function', 'unsafe extern "C" { safe fn f(); }\n'],
		['public safe function', 'unsafe extern "C" { pub safe fn f(); }\n'],
		['unsafe function', 'unsafe extern "C" { pub unsafe fn f(); }\n'],
		['function without a word for its safety', 'unsafe extern "C" { fn f(); }\n'],
		['safe static', 'unsafe extern "C" { safe static X: i32; }\n'],
		['mutable safe static', 'unsafe extern "C" { pub safe static mut X: i32; }\n'],
		['unsafe static', 'unsafe extern "C" { unsafe static X: i32; }\n'],
		['function, parameter and variable named safe', 'fn safe(safe: u8) -> u8 { let safe = safe; safe + 1 }\n'],
		['call, generic call and macro named safe', 'fn f() { safe(1); safe::<u8>(); safe!(); }\n'],
		['paths through safe', 'fn f(a: safe::safe) -> safe { safe::g(); E::safe }\n'],
		['patterns named safe', 'fn f() { match x { safe @ 0..=1 => {} safe(a) => {} safe::<u8> => {} E::safe => {} } }\n'],
		[
			'items named safe',
			'const safe: u8 = 1;\nstatic safe: u8 = 1;\nstruct safe;\nmod safe {}\nmacro_rules! safe { () => {}; }\n'
		],
		['condition on a variable named safe', 'fn f() { if safe { g() } while safe {} }\n']
	])('accepts the %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});

	it.each([
		['two words for one safety', 'unsafe extern "C" { safe unsafe fn f(); }\n'],
		['safe constant', 'unsafe extern "C" { safe const X: i32; }\n']
	])('rejects the %s', (_, source) => {
		expect(errorsOf(source)).not.toEqual([]);
	});
});

describe('the parameters of a closure', () => {
	it.each([
		['comma after typed parameters', 'fn f() { let _ = |a: u8, b: u8,| a; }\n'],
		['comma after one parameter', 'fn f() { let g = |a,| a; }\n'],
		['comma after untyped parameters', 'fn f() { let g = |a, b,| a; }\n'],
		['closure without parameters', 'fn f() { let _ = || 1; }\n'],
		['alternatives in parentheses', 'fn f() { let g = |(1 | 2 | _)| 0; }\n']
	])('accepts the %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});

	it.each([
		['comma without a parameter', 'fn f() { let _ = |,| 1; }\n'],
		['second comma at the end', 'fn f() { let _ = |a: u8,,| a; }\n'],
		['comma before the first parameter', 'fn f() { let _ = |, a: u8| a; }\n'],
		['list after a closed one', 'fn f() { let _ = |a, | b, c| 0; }\n']
	])('rejects the %s', (_, source) => {
		expect(errorsOf(source)).not.toEqual([]);
	});
});

describe('the where clause of a struct', () => {
	it.each([
		['unit struct with a bound', 'struct S<T> where T: Copy;\n'],
		['unit struct without parameters', 'struct S where u8: Copy;\n'],
		['unit struct with an empty clause', 'struct S where;\n'],
		['tuple struct', 'struct S<T>(T) where T: Copy;\n'],
		['struct with named fields', 'struct S<T> where T: Copy { a: T }\n']
	])('accepts the %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});

	it.each([['union without a body', 'union U where u8: Copy;\n']])('rejects the %s', (_, source) => {
		expect(errorsOf(source)).not.toEqual([]);
	});
});

describe('the attributes of a field pattern', () => {
	it.each([
		['attribute on a shorthand field', 'fn f() { let S { #[cfg(all())] x, .. } = s; }\n'],
		['attribute on a named field', 'fn f() { let S { #[allow(unused)] x: y } = s; }\n'],
		[
			'two attributes before the words of a binding',
			'fn f() { let S { #[cfg(all())] #[allow(unused)] ref mut x } = s; }\n'
		]
	])('accepts the %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});

	it.each([
		['attribute on the rest of the fields', 'fn f() { let S { #[cfg(all())] .. } = s; }\n'],
		['attribute without a field', 'fn f() { let S { #[cfg(all())] } = s; }\n'],
		['attribute in a tuple pattern', 'fn f() { let (#[cfg(all())] a, b) = p; }\n']
	])('rejects the %s', (_, source) => {
		expect(errorsOf(source)).not.toEqual([]);
	});
});

describe('the tokens of a macro', () => {
	it.each([
		['tilde as a matcher', 'macro_rules! m { (~) => {}; }\n'],
		['tildes in a call', 'm!(~a ~ b~);\nm![~];\n'],
		['tilde between two fragments', 'macro_rules! m { ($a:ident ~ $b:ident) => { stringify!(~); }; }\n']
	])('accepts the %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});

	it.each([['tilde as an operator', 'fn f() { let _ = ~1; }\n']])('rejects the %s', (_, source) => {
		expect(errorsOf(source)).not.toEqual([]);
	});
});

describe('an empty list of type arguments', () => {
	it.each([
		['call', 'fn f() { g::<>(); }\n'],
		['path', 'fn f() { let _: Vec<u8> = Vec::<>::new(); }\n'],
		['types', 'impl T<> for S<> {}\n'],
		['pattern and constructor', 'fn f() { let _ = Some::<>(1); }\n']
	])('accepts the %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});

	it.each([['comma without an argument', 'fn f() { g::<,>(); }\n']])('rejects the %s', (_, source) => {
		expect(errorsOf(source)).not.toEqual([]);
	});
});
