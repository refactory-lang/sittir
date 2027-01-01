import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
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

describe('the label of a block', () => {
	it.each([
		['statement', "fn f() { 'a: { break 'a; } }\n"],
		['value of a variable', "fn f() -> u8 { let x = 'a: { break 'a 1 }; x }\n"],
		['last expression', "fn f() -> u8 { 'a: { break 'a 1 } }\n"],
		['body of a closure', "fn f() { let _ = || 'a: { break 'a; }; }\n"],
		['body of a match arm', "fn f() { match x { _ => 'a: { break 'a; } } }\n"],
		['default of a const parameter', "struct S<const N: usize = 'a: { 1 }>;\n"],
		['condition and loops', "fn f() { if 'a: { true } {} 'a: loop {} 'b: while true {} 'c: for _ in x {} }\n"]
	])('accepts the %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});

	it.each([
		['function', "fn f() 'a: {}\n"],
		['method', "impl S { fn f() 'a: {} }\n"],
		['if', "fn f() { if x 'a: {} }\n"],
		['else', "fn f() { if x {} else 'a: {} }\n"],
		['while', "fn f() { while x 'a: {} }\n"],
		['for', "fn f() { for _ in x 'a: {} }\n"],
		['loop', "fn f() { loop 'a: {} }\n"],
		['unsafe block', "fn f() { unsafe 'a: {} }\n"],
		['async block', "fn f() { let _ = async 'a: {}; }\n"],
		['const block', "fn f() { let _ = const 'a: {}; }\n"],
		['gen block', "fn f() { let _ = gen 'a: {}; }\n"],
		['try block', "fn f() { let _ = try 'a: {}; }\n"],
		['else of a let', "fn f() { let Some(x) = y else 'a: { return; }; }\n"],
		['closure with a return type', "fn f() { let _ = || -> () 'a: {}; }\n"]
	])('rejects the %s', (_, source) => {
		expect(errorsOf(source)).not.toEqual([]);
	});
});

describe('the attributes of a parameter', () => {
	it.each([
		['two on a parameter', 'fn f(#[cfg(all())] #[allow(unused)] x: u8) {}\n'],
		['two on a receiver', 'impl S { fn f(#[cfg(all())] #[allow(unused)] &self) {} }\n'],
		['two on a typed receiver', 'impl S { fn f(#[cfg(all())] #[allow(unused)] self: &Self) {} }\n'],
		['two in a function type', 'type F = fn(#[cfg(all())] #[allow(unused)] u8, u8);\n'],
		['two on a variadic parameter', 'unsafe extern "C" { fn p(x: u8, #[cfg(all())] #[allow(unused)] ...); }\n']
	])('accepts the %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});

	it.each([
		['attribute without a parameter', 'fn f(#[cfg(all())]) {}\n'],
		['attribute after the name', 'fn f(x #[cfg(all())] : u8) {}\n']
	])('rejects the %s', (_, source) => {
		expect(errorsOf(source)).not.toEqual([]);
	});
});

describe('the parameters of a function type', () => {
	it.each([
		['types named Self', 'trait T { fn f(a: fn(Self)) where Self: Sized; fn g(a: fn(&Self)); }\n'],
		['path through self', 'type F = fn(self::A);\n'],
		['names, an underscore and a variadic end', 'type F = unsafe extern "C" fn(x: u8, _: u8, ...);\n'],
		['attribute', 'type F = fn(#[cfg(all())] u8);\n'],
		['trait written as a function', 'type F = Box<dyn Fn(u8, &u8) -> u8>;\n']
	])('accepts the %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});

	it.each([
		['receiver', 'type F = fn(self);\n'],
		['borrowed receiver', 'type F = fn(&self);\n'],
		['mutable receiver', 'type F = fn(mut self);\n'],
		['typed receiver', 'type F = fn(self: u8);\n'],
		['receiver before a type', 'type F = fn(&self, u8);\n'],
		['receiver of a trait', 'type F = Box<dyn Fn(&self)>;\n']
	])('rejects the %s', (_, source) => {
		expect(errorsOf(source)).not.toEqual([]);
	});
});

describe('weak keywords as names', () => {
	it.each([
		['a type alias, a return type and a struct expression', 'type raw = u8;\nfn f(a: raw) -> union { raw { x: 1 } }\n'],
		[
			'paths, calls, a macro and a binding',
			'fn f() { raw::<u8>(); raw::n(); raw!(); default(raw); let gen = union + 1; }\n'
		],
		[
			'patterns and a type parameter',
			'fn f<raw>(x: raw) { match x { raw @ 0..=1 => {} union(a) => {} raw::<u8> => {} E::default => {} gen { a } => {} } }\n'
		],
		[
			'declarations',
			'trait raw {} struct union; enum gen { default } mod raw {} const default: u8 = 1; static union: u8 = 1; fn raw() {}\n'
		],
		['macro definitions', 'macro_rules! raw { () => {} }\nmacro_rules! safe { () => {} }\n'],
		[
			'impls and types',
			'impl raw for union {} impl<T> default<T> for raw<T> {} type A = Box<dyn raw>; type B = raw::union;\n'
		]
	])('accepts the %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});

	it.each([
		['a raw borrow of a name without its mutability', 'fn f() { let x = &raw y; }\n'],
		['two weak keywords in a row', 'fn f() { union raw; }\n']
	])('rejects the %s', (_, source) => {
		expect(errorsOf(source)).not.toEqual([]);
	});
});

describe('assignments', () => {
	it.each([
		['one in another', 'fn f() { a = b = c; a += b = c; a = b -= c; a += b -= c; }\n'],
		['one given back', 'fn f() { return a = b; }\nfn g() { return a += b; }\n'],
		['one yielded', 'fn f() { yield a = b; yield a += b; }\n'],
		['nothing given back', 'fn f() { return; }\nfn g() { match x { 1 => return, _ => yield, } }\n']
	])('accepts the %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});

	it.each([
		['without a value', 'fn f() { a = ; }\n'],
		['given back without a value', 'fn f() { return a = ; }\n']
	])('rejects the %s', (_, source) => {
		expect(errorsOf(source)).not.toEqual([]);
	});
});

describe('a comparison after a cast', () => {
	it.each([
		['at most', 'fn f() { a as T <= b; a as m::T <= b; a as Foo<u8> <= b; a as usize <= b; }\n'],
		['without spaces', 'fn f() { a as T<=b; }\n'],
		['the other comparisons', 'fn f() { a as T >= b; a as T > b; a as T == b; a as T != b; }\n'],
		['no cast', 'fn f() { a <= b; a < b; let x: A<B>= c; }\n']
	])('accepts the %s', (_, source) => {
		expect(errorsOf(source)).toEqual([]);
	});

	it.each([['type arguments without an end', 'fn f() { a as T < b; }\n']])('rejects the %s', (_, source) => {
		expect(errorsOf(source)).not.toEqual([]);
	});
});
