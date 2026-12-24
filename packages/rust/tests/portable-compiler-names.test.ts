import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime } from '@sittir/common/engine';
import { sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';

type Read = { readonly $path?: string; readonly [slot: string]: unknown };

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};

const readsAt = (value: unknown, path: string, found: Read[] = []): Read[] => {
	if (Array.isArray(value)) for (const item of value) readsAt(item, path, found);
	else if (value !== null && typeof value === 'object' && !('$type' in value)) {
		if ((value as Read).$path === path) found.push(value as Read);
		for (const member of Object.values(value)) readsAt(member, path, found);
	}
	return found;
};

const rows: ReadonlyArray<readonly [row: string, source: string, path: string, read: Record<string, unknown>, gone: readonly string[]]> = [
	['N1', 'type A = <T as Iterator>::Item;\n', 'type.qualified', { type: 'T', trait: 'Iterator' }, ['alias']],
	['N10', "type F = for<'a> fn(&'a u8);\n", 'type.expression.function', { typeParameters: [{ $path: 'declaration.type_parameter.lifetime', name: { $path: 'identifier.lifetime', name: 'a' } }] }, ['forLifetimes']],
	['N14', 'use a::{b, c};\n', 'clause.import.list', { items: ['b', 'c'] }, ['useClauses']],
	['N15', 'union U {\n    a: u8,\n}\n', 'declaration.type.union', { fields: [{ $path: 'declaration.member.field', name: 'a', type: 'u8' }] }, ['body']],
	['U2', 'type A = Vec<u8>;\n', 'type.expression.instantiation', { type: 'Vec' }, ['name']],
	['U3', 'type A = (u8, i32);\n', 'type.expression.collection.tuple', { elements: ['u8', 'i32'] }, ['types']],
	['C11', 'fn g() {\n    <T>::f();\n}\n', 'identifier.qualified', { qualifier: { $path: 'type.qualified', type: 'T' } }, []],
	['C11', 'fn g() {\n    <T as Tr>::f();\n}\n', 'identifier.qualified', { qualifier: { $path: 'type.qualified', type: 'T', trait: 'Tr' } }, []],
	['C17', 'impl !Send for X {}\n', 'declaration.extension', { type: 'X', implements: 'Send', $modifiers: ['negative'] }, ['trait', 'traitClause', '$flags']],
	['C17', 'impl Send for X {}\n', 'declaration.extension', { type: 'X', implements: 'Send' }, ['trait', '$modifiers']],
	['M1', 'macro_rules! m {\n    ($x:expr) => {$x + 1};\n}\n', 'macro.clause.case.match', { matcher: { $path: 'macro.token_tree.paren' }, transcriber: { $path: 'macro.token_tree.brace' } }, ['left', 'right']],
	['M2', 'macro_rules! m {\n    ($x:expr) => {$x + 1};\n}\n', 'macro.token_tree.brace', { tokens: [{ $path: 'macro.identifier.metavariable', $value: 'x' }, '+', { $path: 'literal.number.integer', $value: 1 }] }, []],
	['M3', 'macro_rules! m {\n    [$t:ty] => [$t];\n}\n', 'macro.token_tree.bracket', { tokens: [{ $path: 'macro.identifier.metavariable.type' }] }, []],
	['M4', 'fn f() {\n    m!(a, b);\n}\n', 'expression.call.macro', { callee: 'm', arguments: { $path: 'macro.group.paren', tokens: ['a', ',', 'b'] } }, []],
	['M4', '#[derive(Debug)]\nstruct S;\n', 'attribute', { path: 'derive', tokens: { $path: 'macro.group.paren', tokens: ['Debug'] } }, ['input']],
	['M5', 'macro_rules! m {\n    ($($x:expr),*) => {$($x),*};\n}\n', 'macro.repetition.zero_or_more', { separator: ',', tokens: [{ $path: 'macro.identifier.metavariable.expression' }] }, ['kleene', 'operator', 'tokenPatterns']],
	['M5', 'macro_rules! m {\n    ($($x:expr);+) => {$($x);+};\n}\n', 'macro.repetition.one_or_more', { separator: ';' }, ['kleene', 'operator']],
	['M5', 'macro_rules! m {\n    ($($x:expr)?) => {$($x)?};\n}\n', 'macro.repetition.zero_or_one', { tokens: [{ $path: 'macro.identifier.metavariable.expression' }] }, ['kleene', 'operator', 'separator']],
	['M6', 'macro_rules! m {\n    ($x:expr) => {$x + 1};\n}\n', 'macro.identifier.metavariable.expression', { name: { $path: 'macro.identifier.metavariable', $value: 'x' } }, ['fragment']],
	['M6', 'macro_rules! m {\n    [$t:ty, $p:pat_param, $e:expr_2021, $i:ident] => [$t];\n}\n', 'macro.identifier.metavariable.pattern.parameter', { name: { $value: 'p' } }, ['fragment']],
	['M6', 'macro_rules! m {\n    [$t:ty, $p:pat_param, $e:expr_2021, $i:ident] => [$t];\n}\n', 'macro.identifier.metavariable.expression.edition_2021', { name: { $value: 'e' } }, ['fragment']],
	['M6', 'macro_rules! m {\n    [$t:ty, $p:pat_param, $e:expr_2021, $i:ident] => [$t];\n}\n', 'macro.identifier.metavariable.identifier', { name: { $value: 'i' } }, ['fragment']],
	['M7', 'macro_rules! m {\n    ($x:expr) => {$x + 1};\n}\n', 'macro.identifier.metavariable', { $value: 'x' }, []],
	['X1', 'type T = m!();\n', 'type.expression.call.macro', { callee: 'm', arguments: { $path: 'macro.group.paren' } }, ['function', 'macro']],
	['X2', 'fn f() {\n    let m!() = x;\n}\n', 'pattern.expression.call.macro', { callee: 'm', arguments: { $path: 'macro.group.paren' } }, ['function', 'macro']],
	['X3', 'fn f() {\n    match x {\n        const {\n            N\n        } => {}\n    }\n}\n', 'pattern.statement.block.const', { trailingExpression: 'N' }, []],
	['Y1', 'fn f() {\n    match x {\n        Some(m!()) | 1 => {}\n    }\n}\n', 'pattern.expression.call.construct', { type: 'Some', arguments: [{ $path: 'pattern.expression.call.macro', callee: 'm' }] }, []],
	['Y14', 'fn f() {\n    match x {\n        A | B | C => {}\n    }\n}\n', 'pattern.expression.binary.logical.or', { patterns: ['A', 'B', 'C'] }, ['left', 'right']],
	['Y14', 'fn f() {\n    |a| a | B;\n}\n', 'expression.lambda', { parameters: [{ name: 'a' }], body: { $path: 'expression.binary.bitwise.or', left: 'a', right: 'B' } }, []],
	['Y14', 'fn f() {\n    g(|_| N, |a, _| b(a));\n}\n', 'expression.call', { arguments: [{ $path: 'expression.lambda', body: 'N' }, { $path: 'expression.lambda', body: { $path: 'expression.call' } }] }, []],
	['Y14', 'fn f() {\n    |(A | B)| c;\n}\n', 'expression.lambda', { parameters: [{ name: { $path: 'pattern.expression.parenthesized', pattern: { $path: 'pattern.expression.binary.logical.or' } } }], body: 'c' }, []],
	['Y16', 'type A = Box<dyn B + Send>;\n', 'type.dynamic', { bounds: ['B', 'Send'] }, ['trait', 'left', 'right']],
	['Y16', 'type A = B + Send;\n', 'type.dynamic.bare', { bounds: ['B', 'Send'] }, ['left', 'right']],
	['Y16', 'fn f() -> impl A + B {}\n', 'type.abstract', { bounds: ['A', 'B'] }, ['trait', 'typeParameters']],
	['Y16', 'type A = &?Sized;\n', 'type.dynamic.bare', { bounds: [{ $path: 'clause.bounds.removed', type: 'Sized' }] }, []],
	['Y17', 'type F = for<T> fn(T);\n', 'type.expression.function', { typeParameters: [{ $path: 'declaration.type_parameter', name: 'T' }] }, ['forLifetimes']],
	['Y17', "type F = for<'a: 'b> fn(&'a u8);\n", 'type.expression.function', { typeParameters: [{ $path: 'declaration.type_parameter.lifetime', bounds: [{ $path: 'identifier.lifetime', name: 'b' }] }] }, []],
	['Y17', "type A = for<'a> Tr<'a>;\n", 'type.dynamic.bare', { bounds: [{ $path: 'clause.bounds.higher_ranked', type: { $path: 'type.expression.instantiation', type: 'Tr' } }] }, []],
	['Y17', "type A = for<'a> Tr<'a> + Send;\n", 'type.dynamic.bare', { bounds: [{ $path: 'clause.bounds.higher_ranked' }, 'Send'] }, []],
	['Y17', "type F = for<'a> Fn(&'a u8);\n", 'type.dynamic.bare', { bounds: [{ $path: 'clause.bounds.higher_ranked', type: { $path: 'type.expression.function', trait: 'Fn' } }] }, []],
	['Y17', "fn f() where for<'a> F: Fn(&'a u8) {}\n", 'element.predicate', { typeParameters: [{ $path: 'declaration.type_parameter.lifetime' }], bounded: 'F' }, ['left', 'type']],
	['Y17', "fn f() where for<'a> fn(&'a u8): Copy {}\n", 'element.predicate', { typeParameters: [{ $path: 'declaration.type_parameter.lifetime' }], bounded: { $path: 'type.expression.function', typeParameters: [] } }, ['left', 'type']],
	['Y17', 'fn f() where fn(u8): Copy {}\n', 'element.predicate', { bounded: { $path: 'type.expression.function' } }, ['left', 'type']],
	['Y22', 'extern crate self as x;\n', 'declaration.import.package', { module: 'self', name: 'x' }, ['alias']],
	['Y22', "type A = &'static u8;\n", 'type.expression.reference', { lifetime: { $path: 'identifier.lifetime', name: 'static' } }, []],
	['Y18', 'type A = Fn() -> B + C;\n', 'type.dynamic.bare', { bounds: [{ $path: 'type.expression.function', trait: 'Fn', returnType: 'B' }, 'C'] }, []],
	['Y18', 'type A = Box<dyn Fn(X) -> B + Send>;\n', 'type.dynamic', { bounds: [{ $path: 'type.expression.function', trait: 'Fn', returnType: 'B' }, 'Send'] }, []],
	['Y18', "type A<'a> = Box<dyn Fn(X) -> B + 'a>;\n", 'type.dynamic', { bounds: [{ $path: 'type.expression.function', trait: 'Fn', returnType: 'B' }, { $path: 'identifier.lifetime', name: 'a' }] }, []],
	['Y18', "type A = Box<dyn Fn(X) -> B + Send + 'static>;\n", 'type.dynamic', { bounds: [{ $path: 'type.expression.function', trait: 'Fn', returnType: 'B' }, 'Send', { $path: 'identifier.lifetime', name: 'static' }] }, []],
	['Y18', 'type A = Box<dyn Fn(X) -> Result<B, C> + Send>;\n', 'type.dynamic', { bounds: [{ $path: 'type.expression.function', returnType: { $path: 'type.expression.instantiation', type: 'Result' } }, 'Send'] }, []],
	['Y18', 'type A = Box<dyn Fn(X) -> a::B + Send>;\n', 'type.dynamic', { bounds: [{ $path: 'type.expression.function', returnType: { $path: 'identifier.qualified', name: 'B' } }, 'Send'] }, []],
	['Y18', 'type A = Box<dyn Fn(X) -> (B) + Send>;\n', 'type.dynamic', { bounds: [{ $path: 'type.expression.function', returnType: { $path: 'type.expression.parenthesized', type: 'B' } }, 'Send'] }, []],
	['Y18', 'type A = Box<dyn Fn(X) -> Fn() -> B + Send>;\n', 'type.dynamic', { bounds: [{ $path: 'type.expression.function', returnType: { $path: 'type.expression.function', trait: 'Fn', returnType: 'B' } }, 'Send'] }, []],
	['Y18', "type A = Box<dyn for<'b> Fn(&'b X) -> B + Send>;\n", 'type.dynamic', { bounds: [{ $path: 'clause.bounds.higher_ranked', type: { $path: 'type.expression.function', trait: 'Fn', returnType: 'B' } }, 'Send'] }, []],
	['Y18', "type A<'a> = Box<dyn Fn() -> &'a B + 'a>;\n", 'type.dynamic', { bounds: [{ $path: 'type.expression.function', returnType: { $path: 'type.expression.reference', type: 'B' } }, { $path: 'identifier.lifetime', name: 'a' }] }, []],
	['Y18', "type A<'a> = Box<dyn Fn() -> *const B + 'a>;\n", 'type.dynamic', { bounds: [{ $path: 'type.expression.function', returnType: { $path: 'type.expression.reference.raw', type: 'B' } }, { $path: 'identifier.lifetime', name: 'a' }] }, []],
	['Y18', "type A<'a> = Box<dyn Fn() -> *mut B + 'a>;\n", 'type.dynamic', { bounds: [{ $path: 'type.expression.function', returnType: { $path: 'type.expression.reference.raw', type: 'B' } }, { $path: 'identifier.lifetime', name: 'a' }] }, []],
	['Y18', "type A<'a> = Box<dyn Fn() -> fn() -> B + 'a>;\n", 'type.dynamic', { bounds: [{ $path: 'type.expression.function', returnType: { $path: 'type.expression.function', returnType: 'B' } }, { $path: 'identifier.lifetime', name: 'a' }] }, []],
	['Y18', "type A<'a> = &'a (dyn Fn(X) -> B + 'a);\n", 'type.dynamic', { bounds: [{ $path: 'type.expression.function', trait: 'Fn', returnType: 'B' }, { $path: 'identifier.lifetime', name: 'a' }] }, []],
	['Y18', 'fn f() -> impl Fn(X) -> B + Send {}\n', 'type.abstract', { bounds: [{ $path: 'type.expression.function', trait: 'Fn', returnType: 'B' }, 'Send'] }, []],
	['Y18', 'fn f(x: impl Fn(X) -> B + Send) {}\n', 'type.abstract', { bounds: [{ $path: 'type.expression.function', trait: 'Fn', returnType: 'B' }, 'Send'] }, []],
	['Y18', 'fn f<F: Fn(X) -> B + Send>(x: F) {}\n', 'declaration.type_parameter', { name: 'F', bounds: [{ $path: 'type.expression.function', trait: 'Fn', returnType: 'B' }, 'Send'] }, []],
	['Y18', 'fn f<F>(x: F) where F: Fn(X) -> B + Send {}\n', 'element.predicate', { bounded: 'F', bounds: [{ $path: 'type.expression.function', trait: 'Fn', returnType: 'B' }, 'Send'] }, []],
	['Y18', "fn f<F>(x: F) where F: for<'b> Fn(&'b X) -> B + Send {}\n", 'element.predicate', { bounded: 'F', bounds: [{ $path: 'clause.bounds.higher_ranked', type: { $path: 'type.expression.function', trait: 'Fn', returnType: 'B' } }, 'Send'] }, []],
	['Y18', 'trait T: Fn(X) -> B + Send {}\n', 'declaration.type.interface.trait', { extends: [{ $path: 'type.expression.function', trait: 'Fn', returnType: 'B' }, 'Send'] }, []],
	['Y18', 'trait T {\n    type F: Fn(X) -> B + Send;\n}\n', 'declaration.type.type_alias.associated', { bounds: [{ $path: 'type.expression.function', trait: 'Fn', returnType: 'B' }, 'Send'] }, []],
	['Y18', 'fn f() {\n    x as A + y;\n}\n', 'expression.binary.arithmetic.add', { left: { $path: 'expression.cast.conversion', expression: 'x', type: 'A' }, right: 'y' }, []],
	['Y18', 'fn f() {\n    x as a::B + y;\n}\n', 'expression.binary.arithmetic.add', { left: { $path: 'expression.cast.conversion', expression: 'x', type: { $path: 'identifier.qualified', name: 'B' } }, right: 'y' }, []],
	['Y18', 'fn f() {\n    x as A<B> + y;\n}\n', 'expression.binary.arithmetic.add', { left: { $path: 'expression.cast.conversion', expression: 'x', type: { $path: 'type.expression.instantiation', type: 'A' } }, right: 'y' }, []],
	['Y18', 'fn f() {\n    x as (A) + y;\n}\n', 'expression.binary.arithmetic.add', { left: { $path: 'expression.cast.conversion', expression: 'x', type: { $path: 'type.expression.parenthesized', type: 'A' } }, right: 'y' }, []],
	['Y18', 'fn f() {\n    x as &A + y;\n}\n', 'expression.binary.arithmetic.add', { left: { $path: 'expression.cast.conversion', expression: 'x', type: { $path: 'type.expression.reference', type: 'A' } }, right: 'y' }, []],
	['Y18', 'fn f() {\n    x as *const A + y;\n}\n', 'expression.binary.arithmetic.add', { left: { $path: 'expression.cast.conversion', expression: 'x', type: { $path: 'type.expression.reference.raw', type: 'A' } }, right: 'y' }, []],
	['Y18', 'fn f() {\n    x as fn() -> A + y;\n}\n', 'expression.binary.arithmetic.add', { left: { $path: 'expression.cast.conversion', expression: 'x', type: { $path: 'type.expression.function', returnType: 'A' } }, right: 'y' }, []],
	['Y18', 'fn f() {\n    x as A + y.z();\n}\n', 'expression.binary.arithmetic.add', { left: { $path: 'expression.cast.conversion', expression: 'x', type: 'A' }, right: { $path: 'expression.call.member' } }, []],
	['Y18', 'type A = &dyn B;\n', 'type.expression.reference', { type: { $path: 'type.dynamic', bounds: ['B'] } }, []],
	['Y18', 'fn f(x: &impl B) {}\n', 'type.expression.reference', { type: { $path: 'type.abstract', bounds: ['B'] } }, []],
	['Y18', "type A = &for<'a> Fn(&'a u8);\n", 'type.expression.reference', { type: { $path: 'type.dynamic.bare', bounds: [{ $path: 'clause.bounds.higher_ranked' }] } }, []],
	['Y18', 'type A = &?Sized;\n', 'type.expression.reference', { type: { $path: 'type.dynamic.bare', bounds: [{ $path: 'clause.bounds.removed' }] } }, []],
	['Y18', 'type A = fn() -> &dyn B;\n', 'type.expression.function', { returnType: { $path: 'type.expression.reference', type: { $path: 'type.dynamic', bounds: ['B'] } } }, []],
	['Y18', 'type A = Box<dyn Fn() -> u8 + Send>;\n', 'type.dynamic', { bounds: [{ $path: 'type.expression.function', trait: 'Fn', returnType: 'u8' }, 'Send'] }, []],
	['Y18', 'fn f() -> impl A + B {}\n', 'declaration.function', { returnType: { $path: 'type.abstract', bounds: ['A', 'B'] } }, []],
	['Y18', 'type A = (B);\n', 'type.expression.parenthesized', { type: 'B' }, []],
	['Y18', 'fn f<T>() where (T): Copy {}\n', 'element.predicate', { bounded: { $path: 'type.expression.parenthesized', type: 'T' }, bounds: ['Copy'] }, []],
	['Y18', "fn f<T>() where for<'a>(&'a T): Copy {}\n", 'element.predicate', { typeParameters: [{ $path: 'declaration.type_parameter.lifetime' }], bounded: { $path: 'type.expression.parenthesized', type: { $path: 'type.expression.reference' } } }, []],
	['Y18', 'fn f<T>() where (T,): Copy {}\n', 'element.predicate', { bounded: { $path: 'type.expression.collection.tuple' } }, []],
	['Y17', 'fn f<T>() where dyn A: Copy {}\n', 'element.predicate', { bounded: { $path: 'type.dynamic', bounds: ['A'] } }, []],
	['Y17', "fn f<T>() where for<'a> dyn A + Send: Copy {}\n", 'element.predicate', { typeParameters: [{ $path: 'declaration.type_parameter.lifetime' }], bounded: { $path: 'type.dynamic', bounds: ['A', 'Send'] } }, []],
	['Y17', 'fn f<T>() where (): Copy {}\n', 'element.predicate', { bounded: '()' }, []],
	['Y17', 'fn f<T>() where m!(T): Copy {}\n', 'element.predicate', { bounds: ['Copy'] }, []],
	['Y18', 'type A = (B,);\n', 'type.expression.collection.tuple', { elements: ['B'] }, []],
	['Y18', 'type A = &(dyn B + C);\n', 'type.expression.reference', { type: { $path: 'type.expression.parenthesized', type: { $path: 'type.dynamic', bounds: ['B', 'C'] } } }, []],
	['Y18', 'type A = Box<dyn (B) + C>;\n', 'type.dynamic', { bounds: [{ $path: 'type.expression.parenthesized', type: 'B' }, 'C'] }, []],
	['Y18', 'type A = Box<dyn (?Sized) + C>;\n', 'type.dynamic', { bounds: [{ $path: 'type.expression.parenthesized', type: { $path: 'type.dynamic.bare' } }, 'C'] }, []],
	['Y18', 'type A = (B) + C;\n', 'type.dynamic.bare', { bounds: [{ $path: 'type.expression.parenthesized', type: 'B' }, 'C'] }, []],
	['Y23', 'fn f() {\n    let (a) = t;\n}\n', 'pattern.expression.parenthesized', { pattern: 'a' }, []],
	['Y23', 'fn f() {\n    let (a,) = t;\n}\n', 'pattern.expression.collection.tuple', { elements: ['a'] }, []],
	['Y23', 'fn f() {\n    let (..) = t;\n}\n', 'pattern.expression.collection.tuple', { elements: ['..'] }, []],
	['Y23', 'fn f() {\n    let () = t;\n}\n', 'pattern.expression.collection.tuple', { elements: [] }, []],
	['Y22', '#[unsafe(no_mangle)]\nfn f() {}\n', 'attribute', { path: 'unsafe', tokens: { $path: 'macro.group.paren', tokens: ['no_mangle'] } }, []],
	['Y22', '#[unsafe(export_name = "a")]\nfn f() {}\n', 'attribute', { path: 'unsafe', tokens: { $path: 'macro.group.paren' } }, []],
	['Y22', '#![unsafe(no_mangle)]\n', 'attribute', { $modifiers: ['inner'], path: 'unsafe', tokens: { $path: 'macro.group.paren', tokens: ['no_mangle'] } }, []],
	['Y23', 'fn f(x: &u8) {\n    match x {\n        &(1 | 2) => {}\n        _ => {}\n    }\n}\n', 'pattern.expression.reference', { pattern: { $path: 'pattern.expression.parenthesized', pattern: { $path: 'pattern.expression.binary.logical.or' } } }, []],
	['Y19', 'impl Send for X {}\n', 'declaration.extension', { implements: 'Send', type: 'X', members: [] }, ['trait']],
	['Y7', '#[derive(Debug)]\nstruct S;\n', 'attribute', { path: 'derive', tokens: { tokens: ['Debug'] } }, ['input', 'value']],
	['Y7', '#![inner]\n', 'attribute', { $modifiers: ['inner'], path: 'inner' }, ['input', 'tokens', 'value']],
	['D1', 'fn f() {\n    f(x);\n}\n', 'expression.call', { callee: 'f', arguments: ['x'] }, ['function']],
	['D1', 'fn f() {\n    a::b(x);\n}\n', 'expression.call.qualified', { callee: { $path: 'identifier.qualified', qualifier: 'a', name: 'b' } }, ['function']],
	['D3', 'fn f() {\n    println!("a");\n}\n', 'expression.call.macro', { callee: 'println' }, ['function', 'macro']],
	['D8', 'fn f() {\n    let p = Point { x: 1 };\n}\n', 'expression.collection.struct', { type: 'Point' }, ['name']],
	['D9', 'fn f() {\n    let Point { x: px, y } = p;\n}\n', 'pattern.element.struct.field', { member: 'x', pattern: 'px' }, ['name', 'field']],
	['D10', 'fn f(a: impl Iterator<Item = T>) {}\n', 'element.type_binding', { associatedType: 'Item', type: 'T' }, ['name']],
	['D11', 'fn f() {\n    match x {\n        None::<u8> => {}\n    }\n}\n', 'pattern.expression.instantiation', { type: 'None' }, ['name']],
	['D20', 'pub(in crate::a) fn f() {}\n', 'declaration.function.public.restricted', { path: { $path: 'identifier.qualified', qualifier: 'crate', name: 'a' } }, ['scope', 'module']],
	['D13', 'extern crate serde as s;\n', 'declaration.import.package', { module: 'serde', name: 's' }, ['alias']],
	['D15', 'use a::b as c;\n', 'declaration.import.specifier', { path: { $path: 'identifier.qualified', qualifier: 'a', name: 'b' }, name: 'c' }, ['rename', 'alias', 'export']],
	['D15', 'use a::{b as c, d};\n', 'declaration.import.specifier', { path: 'b', name: 'c' }, ['rename', 'alias', 'export']],
	['D13', 'pub extern crate serde;\n', 'declaration.import.package.public', { module: 'serde' }, ['alias', 'name']],
	['W1', 'fn f<T>() where T: Copy {}\n', 'declaration.function', { bounds: [{ $path: 'element.predicate', bounded: 'T', bounds: ['Copy'] }] }, ['whereClause']],
	['W1', 'fn f<T>() where T: Copy {}\n', 'element.predicate', { bounded: 'T', bounds: ['Copy'] }, ['left', 'type']],
	['W2', 'fn f<T: Copy>() {}\n', 'declaration.function', { typeParameters: [{ $path: 'declaration.type_parameter', name: 'T', bounds: ['Copy'] }] }, ['whereClause']],
	["W3", "fn f<'a, 'b>() where 'a: 'b {}\n", 'element.predicate.lifetime', { bounded: { name: 'a' }, bounds: [{ name: 'b' }] }, ['left', 'type', 'lifetime']],
	["W4", "fn f<F>() where for<'a> F: Fn(&'a u8) {}\n", 'element.predicate', { typeParameters: [{ $path: 'declaration.type_parameter.lifetime' }], bounded: 'F', bounds: [{ $path: 'type.expression.function' }] }, ['left', 'type']],
	[
		'W5',
		'fn f<T>() where Vec<T>: Debug, T::Item: Debug {}\n',
		'declaration.function',
		{ bounds: [{ $path: 'element.predicate', bounded: { $path: 'type.expression.instantiation' }, bounds: ['Debug'] }, { $path: 'element.predicate', bounded: { $path: 'identifier.qualified' }, bounds: ['Debug'] }] },
		['whereClause']
	],
	['W6', 'impl<T> X<T> where T: C {\n    fn m(&self) where T: D {}\n}\n', 'declaration.extension', { bounds: [{ bounded: 'T', bounds: ['C'] }] }, ['whereClause']],
	['W6', 'impl<T> X<T> where T: C {\n    fn m(&self) where T: D {}\n}\n', 'declaration.member.method', { bounds: [{ bounded: 'T', bounds: ['D'] }] }, ['whereClause']],
	['W8', 'type A<T> where T: C = B<T>;\n', 'declaration.type.type_alias', { bounds: [{ bounded: 'T', bounds: ['C'] }] }, ['whereClause', 'trailingWhereClause']],
	['W8', 'impl T for S {\n    type A<U> where U: C = B<U> where U: D;\n}\n', 'declaration.type.type_alias', { bounds: [{ bounded: 'U', bounds: ['C'] }, { bounded: 'U', bounds: ['D'] }], split: 1 }, ['whereClause', 'trailingWhereClause']],
	['W8', 'impl T for S {\n    type A<U> = B<U> where U: C;\n}\n', 'declaration.type.type_alias', { bounds: [{ bounded: 'U', bounds: ['C'] }], split: 0 }, ['whereClause', 'trailingWhereClause']],
	['W9', 'trait A where Self: B {}\n', 'declaration.type.interface.trait', { bounds: [{ bounded: 'Self', bounds: ['B'] }] }, ['whereClause']],
	['W9', 'struct S<T> where T: C {\n    x: T,\n}\n', 'declaration.type.struct', { bounds: [{ bounded: 'T', bounds: ['C'] }] }, ['whereClause']],
	['W14', 'trait T {\n    type Item: Debug where Self: Sized;\n}\n', 'declaration.type.type_alias.associated', { bounds: ['Debug', { $path: 'element.predicate', bounded: 'Self', bounds: ['Sized'] }] }, ['whereClause']]
];

const refused: ReadonlyArray<readonly [row: string, source: string]> = [
	['Y17', 'fn f<T: fn(u8)>() {}\n'],
	['Y17', "type A = Box<dyn for<'a> &'a u8>;\n"],
	['Y17', "type F = for<'a> for<'b> fn(&'a u8);\n"],
	['Y22', 'fn f() {\n    let fn = 1;\n}\n'],
	['Y22', 'type F = Box<dyn fn(u8)>;\n'],
	['Y22', 'fn f() {\n    \'fn: loop {}\n}\n'],
	['Y22', "fn f<'fn>() {}\n"],
	['Y18', 'type A = (B, C) + D;\n'],
	['Y18', 'type A = Box<dyn (&B) + C>;\n'],
	['Y18', "type A = Box<dyn ('a) + C>;\n"],
	['Y19', 'impl X;\n'],
	['Y19', 'impl Send for X;\n'],
	['Y19', 'unsafe impl<T> !Send for X;\n'],
	['Y19', 'impl<T> X where T: Copy;\n'],
	['F2', 'extern "C";\n'],
	['F2', 'unsafe extern "C";\n']
];

const normalized: ReadonlyArray<readonly [row: string, source: string, path: string, read: Record<string, unknown>, built: string]> = [
	['Y2', 'fn f() {\n    let (| x | x, 1) = t;\n}\n', 'pattern.expression.collection.tuple', { elements: [{ $path: 'pattern.expression.binary.logical.or', patterns: ['x', 'x'] }, { $path: 'literal.number.integer', $value: 1 }] }, 'fn f() {\n    let (x | x, 1) = t;\n}\n'],
	['Y14', 'fn f() {\n    match x {\n        | A | B => {}\n    }\n}\n', 'pattern.expression.binary.logical.or', { patterns: ['A', 'B'] }, 'fn f() {\n    match x {\n        A | B => {}\n    }\n}\n'],
	['Y14', 'fn f() {\n    match x {\n        | A => {}\n    }\n}\n', 'clause.case.match', { pattern: 'A' }, 'fn f() {\n    match x {\n        A => {}\n    }\n}\n']
];

describe.each(Object.entries(engines))('rust reads take the compiler names, and build back, in %s storage', (_, engine) => {
	const runtime = portableRuntime(engine);

	it.each(rows)('%s: %j reads %s', async (_row, source, path, read, gone) => {
		const parsed = engine.parse(source) as { $errors: readonly unknown[] };
		expect(parsed.$errors).toHaveLength(0);
		const { read: readOf, build } = await runtime;
		const [found] = readsAt(readOf(parsed as never), path);
		expect(found, path).toBeDefined();
		expect(found).toMatchObject(read);
		for (const member of gone) expect(found).not.toHaveProperty(member);
		expect(String(engine.render(build(readOf(engine.parse(source) as never) as never) as never))).toBe(source);
	});

	it.each(refused)('%s: %j is refused at parse, as rustc refuses it', (_row, source) => {
		expect((engine.parse(source) as { $errors: readonly unknown[] }).$errors.length).toBeGreaterThan(0);
	});

	it("Y7: an attribute's value reads as an expression, and its build reads the same", async () => {
		const { read: readOf, build } = await runtime;
		const source = '#[a = "x"]\nfn f() {}\n';
		const read = readOf(engine.parse(source) as never);
		const [found] = readsAt(read, 'attribute');
		expect(found).toMatchObject({ path: 'a', value: { $path: 'literal.string', elements: ['x'] } });
		for (const member of ['input', 'tokens']) expect(found).not.toHaveProperty(member);
		const built = String(engine.render(build(readOf(engine.parse(source) as never) as never) as never));
		expect(readOf(engine.parse(built) as never)).toEqual(read);
	});

	it("Y14: the case after a lone leading bar is the prefix form's pattern", () => {
		const [prefix] = engine.parse('fn f() { match x { | A => {} } }\n').$query().$descendants.ofType(engine.kinds.OrPatternPrefix) as unknown as Iterable<{ pattern(): { $render(): string } }>;
		expect(prefix!.pattern().$render()).toBe('A');
	});

	it('Y14: a built or-pattern writes its cases without a leading bar', async () => {
		const { build } = await runtime;
		expect(String(engine.render(build({ $path: 'pattern.expression.binary.logical.or', patterns: ['A', 'B'] } as never) as never))).toBe('A | B');
	});

	it.each(normalized)('%s: %j reads %s, and builds the preferred form', async (_row, source, path, read, built) => {
		const parsed = engine.parse(source) as { $errors: readonly unknown[] };
		expect(parsed.$errors).toHaveLength(0);
		const { read: readOf, build } = await runtime;
		const [found] = readsAt(readOf(parsed as never), path);
		expect(found, path).toBeDefined();
		expect(found).toMatchObject(read);
		expect(String(engine.render(build(readOf(engine.parse(source) as never) as never) as never))).toBe(built);
	});

});

describe('an array and a slice are two kinds, and an expression that repeats its element says so', () => {
	type Build = (config: Readonly<Record<string, string>>) => { readonly $type: number; $render(): string };

	it.each(['arena', 'object'] as const)('builds each by its own name in %s storage', async (nodeStorage) => {
		using engine = await createEngine(language, { nodeStorage });
		const build = engine.build as unknown as { readonly arrayType: Build; readonly sliceType: Build; readonly arrayExpression: Readonly<Record<string, Build | undefined>> };
		const built = [
			build.arrayType({ element: 'T', length: '3' }),
			build.sliceType({ element: 'T' }),
			build.arrayExpression['repeat']!({ element: 'x', length: '3' })
		];
		expect(built.map((node) => node.$render())).toEqual(['[T; 3]', '[T]', '[x; 3]']);
		expect(built.map((node) => node.$type)).toEqual([engine.kinds.ArrayType, engine.kinds.SliceType, engine.kinds.ArrayExpressionRepeat]);
		expect(Object.keys(build.arrayType)).toEqual([]);
		expect(build.arrayExpression['semi']).toBeUndefined();
	});

	it.each(Object.entries(engines))('reads a length only where the source writes one in %s storage', async (_storage, engine) => {
		const { read: readOf } = await portableRuntime(engine);
		const read = readOf(engine.parse('fn f() {\n    let a: [T; 3] = [x; 3];\n    let b: [U] = [y];\n}\n') as never);
		expect(readsAt(read, 'type.expression.collection.list.sized')).toMatchObject([{ element: 'T', length: { $path: 'literal.number.integer' } }]);
		const slices = readsAt(read, 'type.expression.collection.list');
		expect(slices).toMatchObject([{ element: 'U' }]);
		expect(slices[0]).not.toHaveProperty('length');
		expect(readsAt(read, 'expression.collection.list.repeat')).toMatchObject([{ element: 'x', length: { $path: 'literal.number.integer' } }]);
		expect(readsAt(read, 'expression.collection.list')).toMatchObject([{ elements: ['y'] }]);
	});
});
