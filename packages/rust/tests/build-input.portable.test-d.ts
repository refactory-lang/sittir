import type * as V from '../../types/src/vocabulary/index.ts';
import type { RustMap } from '../src/portable/map.ts';
import { TSKindId } from '../src/kinds.ts';

type Binding = V.BuildInput<RustMap, 'macro.identifier.metavariable.expression'>;
type BindingRead = V.Read<RustMap, 'macro.identifier.metavariable.expression'>;

export const readName: BindingRead['name'] = { $path: 'macro.identifier.metavariable', $value: 'x' };
export const valuedName: Binding['name'] = { $path: 'macro.identifier.metavariable', $value: 'y' };
// @ts-expect-error a metavariable builds from its name's text, so a path without a $value builds nothing
export const pathOnlyName: Binding['name'] = { $path: 'macro.identifier.metavariable' };
// @ts-expect-error no route seats a metavariable's bare text
export const textName: Binding['name'] = 'y';

export const repetitionSeparator: V.Read<RustMap, 'macro.repetition.zero_or_more'>['separator'] = ',';

declare const lifetimeRead: V.Read<RustMap, 'identifier.lifetime'>;
// @ts-expect-error a function's name never reads as a lifetime
export const lifetimeFunctionName: V.BuildInput<RustMap, 'declaration.function'>['name'] = lifetimeRead;

export const lineComment: V.BuildInput<RustMap, 'comment.line'> = { $path: 'comment.line', $value: ' x' };
// @ts-expect-error a line comment builds from its text, never from a content slot
export const lineCommentContent: V.BuildInput<RustMap, 'comment.line'> = { $path: 'comment.line', content: ' x' };
export const docComment: V.BuildInput<RustMap, 'comment.line.doc'> = { $path: 'comment.line.doc', $value: ' x' };
export const typeArgument: V.BuildInput<RustMap, 'element.type_argument'>['argument'] = 'u8';
// @ts-expect-error a type argument holds its argument as its argument, never as content
export const typeArgumentContent: V.BuildInput<RustMap, 'element.type_argument'>['content'] = 'u8';
declare const call: V.Read<RustMap, 'expression.call'>;
export const statements: V.BuildInput<RustMap, 'statement.block'>['statements'] = [call];
// @ts-expect-error a statement list holds an expression itself, so no expression statement wraps it
export const expressionStatement: V.BuildInput<RustMap, 'statement.expression'> = { $path: 'statement.expression' };

// @ts-expect-error a metavariable's fragment is its path, so no slot holds it
export const fragment: Binding['fragment'] = 'expr';

type Integer = V.BuildInput<RustMap, 'literal.number.integer'>;

export const suffix: Integer['suffix'] = 'u8';
export const integerValue: Integer = { $path: 'literal.number.integer', $value: 7, suffix: 'u8' };
export const integerRead: V.Read<RustMap, 'literal.number.integer'> = { $path: 'literal.number.integer', $value: 7, suffix: 'u8' };
// @ts-expect-error a number's digits are written from its $value, never given beside it
export const integerDigits: Integer = { $path: 'literal.number.integer', $value: 7, content: '7' };
// @ts-expect-error an integer suffix is one of the grammar's suffix tokens
export const notSuffix: Integer['suffix'] = 'q8';
// @ts-expect-error a read suffix is one of the grammar's suffix tokens
export const notReadSuffix: V.Read<RustMap, 'literal.number.integer.hex'>['suffix'] = 'q8';

type Returned = V.BuildInput<RustMap, 'statement.return'>['expression'];

export const integerReturned: Returned = 1;
export const floatReturned: Returned = 1.5;
// @ts-expect-error rust builds no bigint number
export const bigintReturned: Returned = 10n;

type LetValue = V.BuildInput<RustMap, 'clause.let'>['value'];

declare const rangeRead: V.Read<RustMap, 'expression.range'>;
declare const exclusiveRangeRead: V.Read<RustMap, 'expression.range.exclusive'>;
export const letExclusiveRange: LetValue = exclusiveRangeRead;
// @ts-expect-error a binary range always reads as an exclusive or an inclusive range, so no slot holds a bare range
export const letRange: LetValue = rangeRead;
export const bareRange: V.BuildInput<RustMap, 'expression.range'> = { $path: 'expression.range' };
export const postfixRange: V.BuildInput<RustMap, 'expression.range'> = { $path: 'expression.range', start: 1 };

type UseBound = NonNullable<V.BuildInput<RustMap, 'clause.bounds.use'>['bounds']>[number];

export const tailBound: UseBound = { $path: 'lifetime', name: 'a' };
export const fullBound: UseBound = { $path: 'identifier.lifetime', name: 'a' };
export const simpleTailBound: UseBound = { $path: 'simple', $value: 'T' };
export const simpleBound: UseBound = { $path: 'identifier.simple', $value: 'T' };
// @ts-expect-error a root build takes only the full path, never a tail
export const rootTail: V.PathInput<RustMap, 'identifier.lifetime'> = { $path: 'lifetime', name: 'a' };

export const arithmeticTail: Returned = { $path: 'arithmetic.add', left: 'a', right: 'b' };
export const compoundTail: Returned = { $path: 'compound.add', left: 'a', right: 'b' };
export const fullAdd: Returned = { $path: 'expression.binary.arithmetic.add', left: 'a', right: 'b' };
// @ts-expect-error add is the last segment of two admitted paths, so it names neither
export const sharedTail: Returned = { $path: 'add', left: 'a', right: 'b' };
// @ts-expect-error a slot takes a path's tail and its full path, and no suffix in between
export const betweenTail: Returned = { $path: 'binary.arithmetic.add', left: 'a', right: 'b' };

type LetType = V.BuildInput<RustMap, 'declaration.variable'>['type'];

export const sizeText: LetType = 'usize';
export const unitText: LetType = '()';
// @ts-expect-error a fixed word builds from its text, never from a bare kind id
export const sizeKindId: LetType = TSKindId.UsizeKeyword;
// @ts-expect-error a fixed word builds from its text, never from a bare kind id
export const unitKindId: LetType = TSKindId.UnitType;
// @ts-expect-error a fixed word reads as its text, never as a bare kind id
export const crateName: V.Read<RustMap, 'type.expression.instantiation'>['type'] = TSKindId.Crate;

type ImportSpecifier = V.BuildInput<RustMap, 'declaration.import.specifier'>;

export const importedPath: ImportSpecifier = { $path: 'declaration.import.specifier', path: 'a', name: 'b' };
// @ts-expect-error a use tree renames the item a path reaches, never an export of a module
export const importedExport: ImportSpecifier = { $path: 'declaration.import.specifier', export: 'a', name: 'b' };

type StructType = V.BuildInput<RustMap, 'expression.collection.struct'>['type'];

export const structTail: StructType = { $path: 'qualified', qualifier: 'a', name: 'P' };
export const structPath: StructType = { $path: 'identifier.qualified', qualifier: 'a', name: 'P' };
export const structText: StructType = 'P';
export const structIdentifier: StructType = { $path: 'identifier.simple', $value: 'P' };

export const metavariable: V.BuildInput<RustMap, 'macro.identifier.metavariable'> = { $path: 'macro.identifier.metavariable', $value: 'x' };
// @ts-expect-error a metavariable is its name's text, so it has no name slot
export const namedMetavariable: V.BuildInput<RustMap, 'macro.identifier.metavariable'> = { $path: 'macro.identifier.metavariable', name: 'x' };

// @ts-expect-error a docstring is Python's: no other method holds its documentation
export const methodDoc: V.BuildInput<RustMap, 'declaration.member.method'>['doc'] = 'x';
