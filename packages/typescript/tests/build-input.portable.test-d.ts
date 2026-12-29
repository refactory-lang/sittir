import type * as V from '../../types/src/vocabulary/index.ts';
import type { TypeScriptMap } from '../src/portable/map.ts';
import { TSKindId } from '../src/kinds.ts';

type Element = NonNullable<V.BuildInput<TypeScriptMap, 'expression.collection.list'>['elements']>[number];

export const byValue: Element = { $path: 'literal.number', $value: 1 };
export const byBigint: Element = { $path: 'literal.number', $value: 1n };
// @ts-expect-error literal.number builds from a number or a bigint, never text
export const byText: Element = { $path: 'literal.number', $value: '1' };

declare const callRead: V.Read<TypeScriptMap, 'expression.call'>;
type ImportType = V.BuildInput<TypeScriptMap, 'type.expression.call.import'>;
export const importModule: ImportType['module'] = { $path: 'literal.string', elements: ['m'] };
// @ts-expect-error the module of an import type accepts a string literal, not a call
export const callImportModule: ImportType['module'] = callRead;
// @ts-expect-error the grammar field is not an additional portable input
export type ImportSource = ImportType['source'];

type Getter = V.BuildInput<TypeScriptMap, 'declaration.member.accessor.getter'>;
type Expect<X extends true> = X;
export type GetterTakesNoParameters = Expect<'parameters' extends keyof Getter ? false : true>;

export const classAttributes: V.BuildInput<TypeScriptMap, 'declaration.type.class'>['attributes'] = [{ $path: 'attribute', path: 'x' }];
// @ts-expect-error a decorator reads as an attribute, so no path names the decorator
export const decoratorPath: V.Read<TypeScriptMap, 'attribute.decorator'> = { $path: 'attribute.decorator' };
// @ts-expect-error an import clause holds its specifiers as its names, never as content
export const clauseContent: V.BuildInput<TypeScriptMap, 'declaration.import.clause'>['content'] = [];
// @ts-expect-error an ambient declaration holds its declaration as its body, never as content
export const ambientContent: V.BuildInput<TypeScriptMap, 'declaration.ambient'>['content'] = 'x';
export const comment: V.BuildInput<TypeScriptMap, 'comment.line'> = { $path: 'comment.line', $value: ' x' };
export const escape: V.BuildInput<TypeScriptMap, 'literal.string.escape'> = { $path: 'literal.string.escape', $value: 'n' };

type Scientific = V.BuildInput<TypeScriptMap, 'literal.number.float.scientific'>;

export const scientificRead: V.Read<TypeScriptMap, 'literal.number.float.scientific'> = { $path: 'literal.number.float.scientific', $value: 100000 };
export const scientificValue: Scientific = { $path: 'literal.number.float.scientific', $value: 100000 };
// @ts-expect-error an exponent marker is an option, set on the built node, never in the structure
export const scientificMarker: Scientific = { $path: 'literal.number.float.scientific', $value: 100000, marker: 'E' };
// @ts-expect-error a radix prefix is an option, set on the built node, never in the structure
export const binaryPrefix: V.BuildInput<TypeScriptMap, 'literal.number.integer.binary'> = { $path: 'literal.number.integer.binary', $value: 5, radixPrefix: '0B' };

type Returned = V.BuildInput<TypeScriptMap, 'statement.return'>['expression'];

export const integerReturned: Returned = 1;
export const floatReturned: Returned = 1.5;
export const bigintReturned: Returned = 10n;

type ListElement = NonNullable<V.Read<TypeScriptMap, 'expression.collection.list'>['elements']>[number];

export const listHole: ListElement = null;
export const listWithHole: V.BuildInput<TypeScriptMap, 'expression.collection.list'>['elements'] = [null, 'a'];
// @ts-expect-error a call's arguments have no holes
export const argumentHole: V.BuildInput<TypeScriptMap, 'expression.call'>['arguments'] = [null, 'a'];

type CaseStatements = V.BuildInput<TypeScriptMap, 'clause.case.switch'>['statements'];
type CaseStatementRead = NonNullable<V.Read<TypeScriptMap, 'clause.case.switch'>['statements']>[number];

declare const variableRead: V.Read<TypeScriptMap, 'declaration.variable', 'using_declaration'>;
declare const declaratorRead: V.Read<TypeScriptMap, 'declaration.variable', 'variable_declarator_plain'>;
declare const constantRead: V.Read<TypeScriptMap, 'declaration.variable.constant'>;
export const variablePath: [Extract<V.Read<TypeScriptMap, 'declaration.variable'>, { readonly $path: 'declaration.variable' }>] extends [never] ? false : true = true;
export const caseConstant: CaseStatements = [constantRead];
// @ts-expect-error a case clause's own statements leave out using declarations, and a lexical declaration always reads as a constant or a reassignable declaration, so no case holds a bare variable declaration
export const caseVariable: CaseStatements = [{ $path: 'declaration.variable', declarators: [{ name: 'a', value: 'b' }] }];
export const caseReadsNoVariable: [Extract<CaseStatementRead, { readonly $path: 'declaration.variable' }>] extends [never] ? true : false = true;
export const blockVariable: V.BuildInput<TypeScriptMap, 'statement.block'>['statements'] = [variableRead];
// @ts-expect-error a block holds a declaration, never one of its declarators alone
export const blockDeclarator: V.BuildInput<TypeScriptMap, 'statement.block'>['statements'] = [declaratorRead];
export const blockReadsVariable: [Extract<NonNullable<V.Read<TypeScriptMap, 'statement.block'>['statements']>[number], { readonly $path: 'declaration.variable' }>] extends [never] ? false : true = true;

export const bodilessModule: V.Read<TypeScriptMap, 'declaration.module.external'> = { $path: 'declaration.module.external', name: 'm' };
export const emptyModule: V.BuildInput<TypeScriptMap, 'declaration.module'> = { $path: 'declaration.module', name: 'M', statements: [] };

type ArgumentValue = V.BuildInput<TypeScriptMap, 'argument'>['value'];

export const nullStructure: ArgumentValue = { $path: 'literal.null' };
export const nullRead: V.Read<TypeScriptMap, 'argument'>['value'] = { $path: 'literal.null' };
// @ts-expect-error a fixed word reads as its structure, never as a bare kind id
export const nullKindId: V.Read<TypeScriptMap, 'argument'>['value'] = TSKindId.Null;

// @ts-expect-error a meta expression is one of two texts, which its path alone doesn't tell
export const metaStructure: V.PathInput<TypeScriptMap, 'expression.meta'> = { $path: 'expression.meta' };
// @ts-expect-error a path whose structure has no members takes no primitive at the root
export const metaNumber: V.PathInput<TypeScriptMap, 'expression.meta'> = 12345;
// @ts-expect-error a path whose structure has no members takes no primitive at the root
export const debuggerText: V.PathInput<TypeScriptMap, 'statement.debugger'> = 'debugger';
export const metaText: V.PathInput<TypeScriptMap, 'expression.meta'> = 'new.target';
export const primitiveText: V.PathInput<TypeScriptMap, 'type.primitive'> = 'unique symbol';
// @ts-expect-error a path read as text takes only its own texts at the root
export const metaOtherText: V.PathInput<TypeScriptMap, 'expression.meta'> = 'super';

type ImportSpecifier = V.BuildInput<TypeScriptMap, 'declaration.import.specifier'>;

export const importedExport: ImportSpecifier = { $path: 'declaration.import.specifier', export: 'a', name: 'b' };
// @ts-expect-error a specifier names an export of the statement's module, and a path belongs to rust's import trees
export const importedPath: ImportSpecifier = { $path: 'declaration.import.specifier', path: 'a', name: 'b' };
// @ts-expect-error the import statement holds the module, not its namespace binding
export const namespaceModule: V.BuildInput<TypeScriptMap, 'declaration.import.namespace'> = { $path: 'declaration.import.namespace', module: 'm', name: 'ns' };
// @ts-expect-error a template's interpolation has no format specifier
export const interpolationFormat: V.BuildInput<TypeScriptMap, 'expression.interpolation'>['formatSpec'] = { $path: 'expression.interpolation.format' };

// @ts-expect-error a docstring is Python's: no other method holds its documentation
export const methodDoc: V.BuildInput<TypeScriptMap, 'declaration.member.method'>['doc'] = 'x';
// @ts-expect-error a docstring is Python's: no other class holds its documentation
export const classDoc: V.BuildInput<TypeScriptMap, 'declaration.type.class'>['doc'] = 'x';
