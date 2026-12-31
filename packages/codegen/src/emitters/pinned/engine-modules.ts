import type { ApiEmitInput, BackendEmitInput, RenderEngineEmitInput } from '../inputs/engine-modules.ts';
import type { PinnedKinds } from './engine.ts';
import { codeKit, pinnedGapsOf, type Annotated, type B, type Built, type Expression } from './code.ts';
import type { EmitBuilt } from './index.ts';

export function emitRenderEngine(builders: B, input: RenderEngineEmitInput, pin: string, kinds: PinnedKinds): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const { id, dot, call, str, block, ret, typeRef, header, doc, specifier, typeSpecifier, imported, values, types } =
		codeKit(t, kinds);
	const { grammar, rootTypeName } = input;
	const rootType = `${rootTypeName}Root`;
	const engineType = typeRef('SittirEngine', rootType, 'Options', 'IndentChar');
	const engine = dot(id('result'), 'engine');
	const create = t.functionDeclaration({
		name: 'createRenderEngine',
		typeParameters: t.typeParameters(
			t.typeParameter({
				const: true,
				name: 'I',
				constraint: t.constraint.extends('string'),
				default: t.defaultType(kinds.StringKeyword)
			})
		),
		parameters: t.formalParameters(
			t.formalParametersElements(
				t.optionalParameter({
					name: 'options',
					type: t.typeAnnotation(
						typeRef(
							'NativeEngineOptions',
							t.andTypeExpression('Options', typeRef('IndentOption', 'I', 'IndentChar'))
						)
					)
				})
			)
		),
		returnType: t.typeAnnotation(engineType),
		body: block(
			t.lexicalDeclaration({
				kind: 'const',
				declarators: [
					t.variableDeclaratorPlain({
						name: 'result',
						value: t.callExpressionCall({
							callee: id('createNativeEngine'),
							typeArguments: t.typeArguments(rootType, 'Options', 'IndentChar'),
							arguments: t.arguments(
								t.object(
									t.pair({
										key: 'templatesPath',
										value: call(id('join'), id('__dirname'), str('..'), str('templates'))
									}),
									t.pair({ key: 'kindNames', value: id('KIND_NAMES') }),
									t.pair({ key: 'rebuildWrappers', value: dot(id('triviaFacts'), 'rebuildWrappers') }),
									'getActiveBackend'
								),
								id('options')
							)
						})
					})
				]
			}),
			t.ifStatement({
				condition: t.parenthesizedExpression.sequence(t.unaryExpression({ operator: '!', argument: engine })),
				consequence: block(
					t.throwStatement(
						t.newExpression({
							callee: 'Error',
							arguments: t.arguments(
								t.templateString(
									'native engine unavailable (no JS-engine fallback): ',
									t.templateSubstitution(dot(id('result'), 'reason'))
								)
							)
						})
					)
				)
			}),
			ret(engine)
		)
	});
	const root = t.program({
		statements: [
			imported('@sittir/common/engine', specifier('createNativeEngine'), typeSpecifier('SittirEngine')).$trivia.leading(
				header(),
				doc(
					`Render-only engine for @sittir/${grammar}.`,
					'',
					'Renders and edits node DATA. It imports no',
					'wrapper: a `parse()` surface here would pull `wrap.js` into every render.',
					'Parsing lives in `api.ts` (the `wrap` hook) because parsing is the half that',
					'needs the wrapper.',
					'',
					'Native-only: there is no JS-engine fallback.'
				),
				'\n'
			),
			imported('./types.js', specifier('KIND_NAMES'), typeSpecifier(rootTypeName)),
			types('./options.js', 'IndentChar', 'Options'),
			types('@sittir/types', 'IndentOption', 'NativeEngineOptions', 'UntypedNodeOf'),
			values('./backend.js', 'getActiveBackend'),
			values('./utils.js', 'triviaFacts'),
			values('node:path', 'dirname', 'join'),
			values('node:url', 'fileURLToPath'),
			t.lexicalDeclaration({
				kind: 'const',
				declarators: [
					t.variableDeclaratorPlain({
						name: '__dirname',
						value: call(id('dirname'), call(id('fileURLToPath'), dot(t.metaProperty.importMeta, 'url')))
					})
				]
			}),
			t
				.exportStatementDefaultDeclaration({
					content: t.typeAliasDeclaration({ name: rootType, value: typeRef('UntypedNodeOf', rootTypeName) })
				})
				.$trivia.leading(
					doc(
						"The reader's raw root: the root kind's DATA projection, its `$type`",
						'and `_<slot>` storage, whose children are reader stubs.'
					),
					'\n'
				),
			t
				.exportStatementDefaultDeclaration({ content: create })
				.$trivia.leading(
					doc(
						'Create the render / edit half of the engine.',
						'',
						'Throws if the native backend is unavailable rather than silently falling',
						'back to a JS engine.'
					),
					'\n'
				)
		]
	});
	return { root, diagnostics: [] };
}

export function emitBackend(builders: B, input: BackendEmitInput, pin: string, kinds: PinnedKinds): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const {
		id,
		dot,
		call,
		str,
		obj,
		binary,
		ret,
		block,
		when,
		union,
		header,
		doc,
		values,
		types,
		literal,
		member,
		freeze
	} = codeKit(t, kinds);
	const { grammar, loader, binaryName, platformPackage, renderNodeAbi } = input;
	const nil = t.null;
	const literals = (...texts: string[]) => union(texts.map(literal));
	const exported = (
		content: Built<B['typeAliasDeclaration']> | Built<B['interfaceDeclaration']> | Built<B['functionDeclaration']>
	) => t.exportStatementDefaultDeclaration({ content });
	const alias = (name: string, value: Annotated) => t.typeAliasDeclaration({ name, value });
	const variable = (kind: 'const' | 'let', name: string, value: Expression, type?: Annotated) =>
		t.lexicalDeclaration({
			kind,
			declarators: [
				t.variableDeclaratorPlain({ name, ...(type === undefined ? {} : { type: t.typeAnnotation(type) }), value })
			]
		});
	const sub = (value: Expression) => t.templateSubstitution(value);
	const param = (name: string, type: Annotated) => t.requiredParameter({ name, type: t.typeAnnotation(type) });
	const fn = (
		name: string,
		parameters: readonly (Built<B['requiredParameter']> | Built<B['optionalParameter']>)[],
		returns: Annotated,
		...statements: Parameters<typeof block>
	) => {
		const [first, ...rest] = parameters;
		return t.functionDeclaration({
			name,
			parameters:
				first === undefined ? t.formalParameters() : t.formalParameters(t.formalParametersElements(first, ...rest)),
			returnType: t.typeAnnotation(returns),
			body: block(...statements)
		});
	};
	const set = (name: string, value: Expression) =>
		t.expressionStatement(t.assignmentExpression({ left: id(name), right: value }));
	const not = (value: Expression) => t.unaryExpression({ operator: '!', argument: value });
	const isForced = (value: string) => binary(id('forced'), '===', str(value));
	const thrown = (message: Expression) =>
		t.throwStatement(t.newExpression({ callee: 'Error', arguments: t.arguments(message) }));
	const jsStatus = (...args: Expression[]) => call(id('createJsStatus'), ...args);
	const nativeFailure = (forcedMessage: Expression, reason: Expression, ...more: Expression[]) => [
		when(isForced('native'), block(thrown(forcedMessage))),
		ret(jsStatus(reason, ...more))
	];
	const caught = (body: Parameters<typeof block>, handler: Built<B['catchClause']>) =>
		t.tryStatement({ body: block(...body), handlers: handler });

	const root = t.program({
		statements: [
			values('node:module', 'createRequire').$trivia.leading(
				header(),
				doc(
					`Backend selection. Loads the grammar-local \`sittir-${grammar}\` native build`,
					'and checks its render-module hash and node ABI against this package.',
					'',
					'The selection runs once per module load, is cached as a module-local',
					'singleton, never retries, and is reference-stable across the process',
					'lifetime. A native load failure is recorded as the `js` status (there is',
					'no JS engine behind it; `createRenderEngine` throws on it); consumers see',
					'the decision via `getActiveBackend()` and',
					'optionally via the `SITTIR_BACKEND_DEBUG` stderr nudge.'
				),
				'\n'
			),
			values('node:path', 'dirname'),
			values('node:url', 'fileURLToPath'),
			values('@sittir/common/engine', 'nativeLoadFailure', 'recordLoadedEngine'),
			types(
				'@sittir/common/engine',
				'JsBackendStatusLike',
				'NativeBackendStatusLike',
				'NativeEngineInstance',
				'NativeModuleLike'
			),
			values('./hash.js', 'RENDER_MODULE_HASH'),
			variable('const', 'NATIVE_RENDER_NODE_ABI', t.number.decimal(String(renderNodeAbi))),
			exported(alias('BackendName', literals('native', 'js'))).$trivia.leading(
				doc('Which backend is currently serving render/read/splice.'),
				'\n'
			),
			exported(alias('BackendChoice', literals('auto', 'native', 'wasm', 'js'))).$trivia.leading(
				doc('User-facing backend choices. `auto` is the default policy.'),
				'\n'
			),
			exported(
				alias(
					'NativeBackendStatus',
					t.andTypeExpression(t.genericType({ type: 'NativeBackendStatusLike', typeArguments: t.typeArguments('NativeModule') }), t.objectType.curly({ members: [member('hashMatch', t.literalType(t.true))] }))
				)
			),
			exported(
				alias(
					'JsBackendStatus',
					t.andTypeExpression('JsBackendStatusLike', t.objectType.curly({ members: [member('reason', 'string')] }))
				)
			),
			exported(alias('BackendStatus', union(['NativeBackendStatus', 'JsBackendStatus']))).$trivia.leading(
				doc('Result of a backend selection. Frozen; consumers cannot mutate.'),
				'\n'
			),
			exported(
				t.interfaceDeclaration({
					name: 'NativeEngine',
					extendsTypeClause: t.extendsTypeClause('NativeEngineInstance'),
					body: t.interfaceBody.curly({
						members: [
							member('renderModuleHash', 'string'),
							member('nativeRenderNodeAbi', 'number'),
							t.methodSignaturePlain({
								name: 'findAndRead',
								parameters: t.formalParameters(
									t.formalParametersElements(param('source', 'string'), param('pattern', 'string'))
								),
								returnType: t.typeAnnotation(kinds.StringKeyword)
							})
						]
					})
				})
			).$trivia.leading(
				doc(
					`Structural shape of the grammar-local \`sittir-${grammar}\` native module: its`,
					'`SittirEngine` class and its functions. Declared locally',
					'(not imported) so the package type-checks even when the native package is',
					'not installed.'
				),
				'\n'
			),
			exported(
				t.interfaceDeclaration({
					name: 'NativeModule',
					extendsTypeClause: t.extendsTypeClause(
						t.genericType({ type: 'NativeModuleLike', typeArguments: t.typeArguments(kinds.UnknownKeyword, 'NativeEngine') })
					),
					body: t.interfaceBody.curly({
						members: [
							t.propertySignature({
								name: 'SittirEngine',
								type: t.typeAnnotation(
									t.constructorType({
										parameters: t.formalParameters(
											t.formalParametersElements(
												t.optionalParameter({
													name: 'options',
													type: t.typeAnnotation(
														t.objectType.curly({
															members: [
																t.propertySignature({
																	optional: true,
																	name: 'options',
																	type: t.typeAnnotation(kinds.ObjectKeyword)
																})
															]
														})
													)
												})
											)
										),
										type: 'NativeEngine'
									})
								)
							})
						]
					})
				})
			),
			variable('let', 'cached', nil, union(['BackendStatus', t.literalType(t.null)])).$trivia.leading(
				doc(
					'Module-local singleton cache. Computed once on first call and then',
					'returned by-reference for the rest of the process lifetime: never',
					'retried, reference-stable.'
				),
				'\n'
			),
			variable('let', 'debugEmitted', t.false).$trivia.leading(
				doc('Fires only once across the process lifetime; see emitDebug.'),
				'\n'
			),
			variable('const', 'PACKAGE_ID', str(`sittir/${grammar}`)).$trivia.leading(
				doc('Package identifier baked into the `SITTIR_BACKEND_DEBUG` log line.'),
				'\n'
			),
			variable(
				'const',
				'NATIVE_MODULE_PATH',
				call(
					id('fileURLToPath'),
					t.newExpression({
						callee: 'URL',
						arguments: t.arguments(str(`../native/${loader}`), dot(t.metaProperty.importMeta, 'url'))
					})
				)
			).$trivia.leading(
				doc('The native loader this package ships beside its binaries, at the same depth from `src/` and `dist/`.'),
				'\n'
			),
			fn(
				'createJsStatus',
				[
					param('reason', 'string'),
					t.optionalParameter({ name: 'hashMatch', type: t.typeAnnotation(t.literalType(t.false)) })
				],
				'JsBackendStatus',
				when(
					binary(id('hashMatch'), '===', t.false),
					block(
						ret(
							freeze(
								t.object(
									t.pair({ key: 'name', value: str('js') }),
									'reason',
									t.pair({ key: 'hashMatch', value: t.false })
								)
							)
						)
					)
				),
				ret(freeze(t.object(t.pair({ key: 'name', value: str('js') }), 'reason')))
			),
			fn(
				'createNativeStatus',
				[param('native', 'NativeModule')],
				'NativeBackendStatus',
				ret(
					freeze(
						t.object(
							t.pair({ key: 'name', value: str('native') }),
							t.pair({ key: 'hashMatch', value: t.true }),
							'native'
						)
					)
				)
			),
			fn(
				'emitDebug',
				[param('status', 'BackendStatus')],
				kinds.VoidKeyword,
				when(id('debugEmitted'), ret()),
				when(not(dot(dot(id('process'), 'env'), 'SITTIR_BACKEND_DEBUG')), ret()),
				set('debugEmitted', t.true),
				variable(
					'const',
					'suffix',
					t.ternaryExpression({
						condition: binary(dot(id('status'), 'name'), '===', str('js')),
						consequence: t.templateString(', reason = ', sub(dot(id('status'), 'reason'))),
						alternative: str('')
					})
				),
				caught(
					[
						t.expressionStatement(
							call(
								dot(dot(id('process'), 'stderr'), 'write'),
								t.templateString(
									sub(id('PACKAGE_ID')),
									': backend = ',
									sub(dot(id('status'), 'name')),
									sub(id('suffix')),
									t.escapeSequence('n')
								)
							)
						)
					],
					t.catchClause({
						body: t.statementBlock().$trivia.inner(t.comment.line(' Never throw on stderr write failure.'))
					})
				)
			).$trivia.leading(
				doc(
					'Emit the `SITTIR_BACKEND_DEBUG` stderr line exactly once per process',
					'lifetime. Guarded by both the env var and the module-scoped flag so',
					'repeat `getActiveBackend()` calls after the singleton is cached do',
					'not re-emit.'
				),
				'\n'
			),
			fn(
				'tryLoadNative',
				[],
				union([
					'NativeModule',
					t.objectType.curly({ members: [t.propertySignature({ name: 'reason', type: t.typeAnnotation(kinds.StringKeyword) })] })
				]),
				caught(
					[
						variable('const', 'req', call(id('createRequire'), dot(t.metaProperty.importMeta, 'url'))),
						variable(
							'const',
							'mod',
							t.asExpression({ expression: call(id('req'), id('NATIVE_MODULE_PATH')), type: 'NativeModule' })
						),
						t.expressionStatement(call(id('recordLoadedEngine'), id('mod'))),
						ret(id('mod'))
					],
					t.catchClause({
						parameter: id('err'),
						body: block(
							ret(
								obj([
									[
										'reason',
										call(
											id('nativeLoadFailure'),
											obj([
												['packageName', str(`@sittir/${grammar}`)],
												['binaryName', str(binaryName)],
												['platformPackage', str(platformPackage)],
												['dir', call(id('dirname'), id('NATIVE_MODULE_PATH'))]
											]),
											id('err')
										)
									]
								])
							)
						)
					})
				)
			).$trivia.leading(
				doc(
					'Attempt to `require` the grammar-local native build. Uses',
					'`createRequire(import.meta.url)` so ESM consumers can still resolve',
					'CJS native backends. Returns either the loaded module or a status',
					'object carrying the fallback reason.'
				),
				'\n'
			),
			fn(
				'computeBackend',
				[],
				'BackendStatus',
				variable('const', 'forced', dot(dot(id('process'), 'env'), 'SITTIR_BACKEND')),
				when(isForced('js'), block(ret(jsStatus(str('forced by SITTIR_BACKEND=js'))))),
				when(
					isForced('wasm'),
					block(
						ret(
							jsStatus(str(`forced by SITTIR_BACKEND=wasm, but @sittir/${grammar} does not package a WASM backend yet`))
						)
					)
				),
				variable('const', 'loaded', call(id('tryLoadNative'))),
				when(
					t.binaryExpression.in({ left: str('reason'), right: id('loaded') }),
					block(
						...nativeFailure(
							t.templateString(
								'SITTIR_BACKEND=native but native engine unavailable ',
								t.escapeSequence('u2014'),
								' ',
								sub(dot(id('loaded'), 'reason'))
							),
							dot(id('loaded'), 'reason')
						)
					)
				),
				t.lexicalDeclaration({
					kind: 'let',
					declarators: [t.variableDeclaratorPlain({ name: 'hashMatch', type: t.typeAnnotation(kinds.BooleanKeyword) })]
				}),
				t.lexicalDeclaration({
					kind: 'let',
					declarators: [t.variableDeclaratorPlain({ name: 'nativeHash', type: t.typeAnnotation(kinds.StringKeyword) })]
				}),
				t.lexicalDeclaration({
					kind: 'let',
					declarators: [t.variableDeclaratorPlain({ name: 'nativeRenderNodeAbi', type: t.typeAnnotation(kinds.NumberKeyword) })]
				}),
				caught(
					[
						variable(
							'const',
							'engine',
							t.newExpression({ callee: dot(id('loaded'), 'SittirEngine'), arguments: t.arguments() })
						),
						set('nativeHash', dot(id('engine'), 'renderModuleHash')),
						set('nativeRenderNodeAbi', dot(id('engine'), 'nativeRenderNodeAbi')),
						set(
							'hashMatch',
							binary(
								call(dot(id('nativeHash'), 'toLowerCase')),
								'===',
								call(dot(id('RENDER_MODULE_HASH'), 'toLowerCase'))
							)
						)
					],
					t.catchClause({
						parameter: id('err'),
						body: block(
							variable(
								'const',
								'message',
								t.ternaryExpression({
									condition: binary(id('err'), 'instanceof', id('Error')),
									consequence: dot(id('err'), 'message'),
									alternative: call(id('String'), id('err'))
								})
							),
							...nativeFailure(
								t.templateString('SITTIR_BACKEND=native but native-engine error at init: ', sub(id('message'))),
								t.templateString('native-engine error at init: ', sub(id('message')))
							)
						)
					})
				),
				when(
					not(id('hashMatch')),
					block(
						...nativeFailure(
							t.templateString(
								'SITTIR_BACKEND=native but render-module hash mismatch (native=',
								sub(id('nativeHash')),
								', js=',
								sub(id('RENDER_MODULE_HASH')),
								')'
							),
							str('render-module hash mismatch'),
							t.false
						)
					)
				),
				when(
					binary(id('nativeRenderNodeAbi'), '!==', id('NATIVE_RENDER_NODE_ABI')),
					block(
						...nativeFailure(
							t.templateString(
								'SITTIR_BACKEND=native but native render node ABI mismatch (native=',
								sub(call(id('String'), id('nativeRenderNodeAbi'))),
								', js=',
								sub(id('NATIVE_RENDER_NODE_ABI')),
								')'
							),
							str('native render node ABI mismatch')
						)
					)
				),
				ret(call(id('createNativeStatus'), id('loaded')))
			).$trivia.leading(
				doc(
					'Run the native load + hash-compare algorithm. Any failure yields the',
					'`js` status; the reason field carries enough context for the',
					'`SITTIR_BACKEND_DEBUG` nudge and programmatic inspection via',
					'`getActiveBackend()`.',
					'',
					'`SITTIR_BACKEND` forced-selection:',
					'  - `js`: skip the native load entirely; status.reason',
					'    records the override.',
					'  - `wasm`: reserved grammar-local backend choice. Until the',
					'    package ships a WASM engine, status.reason records the request',
					'    and the language package serves the JS backend.',
					'  - `native`: disable the silent fall-back; any native-load or',
					'    hash-mismatch failure throws loudly so CI parity-diffing',
					'    runs fail visibly.',
					'  - unset / any other value: default try-native-else-JS flow.'
				),
				'\n'
			),
			exported(
				fn(
					'getActiveBackend',
					[],
					'BackendStatus',
					when(binary(id('cached'), '!==', nil), ret(id('cached'))),
					set('cached', call(id('computeBackend'))),
					t.expressionStatement(call(id('emitDebug'), id('cached'))),
					ret(id('cached'))
				)
			).$trivia.leading(
				doc(
					'Return the active backend for this package. Safe to call from any',
					'consumer code path; it never throws, never writes to stdout, writes',
					'at most one line to stderr across the process lifetime (gated on',
					'`SITTIR_BACKEND_DEBUG`).'
				),
				'\n'
			)
		]
	});
	return { root, diagnostics: [] };
}

export function emitApi(builders: B, input: ApiEmitInput, pin: string, kinds: PinnedKinds): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const {
		objectOf,
		id,
		dot,
		call,
		str,
		doc,
		num,
		typeRef,
		header,
		specifier,
		typeSpecifier,
		renamed,
		imported,
		typeImported,
		values,
		types,
		literal,
		member,
		lambda,
		freeze
	} = codeKit(t, kinds);
	const {
		grammar,
		api,
		nodeType,
		typeMap,
		rootTypeName,
		rootTreeTypeName,
		builderModes,
		commentCoercer,
		spelledTrivia,
		portable
	} = input;
	const bound = portable === undefined ? [] : [portable];
	const record = (...members: ReturnType<typeof member>[]) => t.objectType.curly({ members });
	const typeQuery = (name: string) => t.typeQuery({ expression: id(name) });
	const withPortable = (name: string, type: string): Annotated =>
		portable === undefined
			? typeQuery(name)
			: t.andTypeExpression(typeQuery(name), record(member('portable', type)));
	const loaded = (source: string, property: Expression) =>
		call(dot(call(t.import, str(source)), 'then'), lambda(['m'], property));
	const pair = (key: string, value: Expression) => t.pair({ key, value });

	const modeImports = builderModes.map(({ module, alias }) => typeImported(`./${module}.js`, renamed('ir', alias)));
	const factoryImports = (['raw', 'coerce'] as const).flatMap((module) => {
		const names = [
			...new Set([
				...(module === 'coerce' && commentCoercer !== undefined ? [commentCoercer] : []),
				...spelledTrivia.filter((form) => form.module === module).map((form) => form.builder)
			])
		];
		return names.length === 0 ? [] : [values(`./factories/${module}.js`, ...names)];
	});
	const affixed = ({ open, close }: { readonly open: string; readonly close: string }) =>
		t.templateLiteralType(open, t.templateType(kinds.StringKeyword), ...(close === '' ? [] : [close]));
	const spelled = spelledTrivia.map((form) =>
		t.object(
			pair('open', str(form.open)),
			pair('close', str(form.close)),
			pair(
				'build',
				lambda(
					['text'],
					form.spelledType === undefined
						? call(id(form.builder), id('text'))
						: call(
								id(form.builder),
								t.asExpression({ expression: id('text'), type: affixed(form.spelledType) }),
								t.false
							),
					'string'
				)
			)
		)
	);
	const [firstSpelled, ...restSpelled] = spelled;
	const trivia =
		commentCoercer === undefined && firstSpelled === undefined
			? id('triviaFacts')
			: freeze(
					t.object(
						t.spreadElement(id('triviaFacts')),
						...(commentCoercer === undefined ? [] : [pair('comment', id(commentCoercer))]),
						...(firstSpelled === undefined ? [] : [pair('spelled', freeze(t.array(firstSpelled, ...restSpelled)))])
					)
				);
	const [firstMode, ...restModes] = builderModes.map(({ mode, alias }) => member(mode, typeQuery(alias)));
	const apiType = t.interfaceDeclaration({
		name: api,
		extendsTypeClause: t.extendsTypeClause('LanguageAPI'),
		body: t.interfaceBody.curly({
			members: [
				member('name', literal(grammar)),
				member('build', record(firstMode!, ...restModes)),
				member(
					'is',
					portable === undefined
						? typeQuery('is')
						: t.andTypeExpression(typeQuery('is'), record(member('portable', 'PortableIs')))
				),
				member('kinds', withPortable('TSKindId', 'PortableKinds')),
				member('types', typeRef('KindTypes', 'TypeKeyOf', 'NamespaceMap')),
				member('root', rootTreeTypeName),
				member('node', nodeType),
				member('fixedTextKindId', 'FixedTextKindId'),
				member('kindId', 'TSKindId'),
				member(
					'options',
					t.andTypeExpression('Options', typeRef('IndentOption', 'string', 'IndentChar'))
				),
				member('indentChar', 'IndentChar'),
				member('empty', t.lookupType({ objectType: typeMap, indexType: literal('empty') })),
				...bound.map(({ map }) =>
					member(
						'portable',
						record(
							member('map', map.name),
							member('kinds', 'PortableKinds'),
							member('is', typeRef('PortableSurfaceGuards', 'PortableIs', 'PortableIds', 'PortableTexts', 'PortableStructurePaths', nodeType, 'TSKindId')),
							member('build', typeQuery('portableBuild'))
						)
					)
				)
			]
		})
	});
	const hooksType = () => typeRef('LanguageHooks', api);
	const hooks = t.object(
		pair('name', str(grammar)),
		pair('renderModuleHash', id('RENDER_MODULE_HASH')),
		pair(
			'namespaces',
			freeze(
				objectOf(
					builderModes.map(({ mode, module }) =>
						pair(mode, lambda([], loaded(`./${module}.js`, dot(id('m'), 'ir'))))
					)
				)
			)
		),
		pair('records', lambda([], call(t.import, str('./factories/records.js')))),
		pair('draftBuilders', lambda([], call(t.import, str('./factories/draft.js')))),
		pair('setters', lambda([], call(t.import, str('./factories/setters.js')))),
			pair('counts', lambda([], call(t.import, str('./factories/counts.js')))),
		pair('resolveSlot', lambda([], loaded('./factories/coerce.js', dot(id('m'), 'resolveSlot')))),
		pair('trivia', trivia),
		pair('rootKinds', freeze(t.array(...input.rootKinds.map(num)))),
		'querySlots',
		'querySlotPaths',
		'querySlotKinds',
		'nativeSlots',
		'structure',
		pair('membership', freeze(t.object('isMember', 'membersOf'))),
		pair(
			'createNative',
			lambda(
				['options'],
				t.callExpressionCall({
					callee: id('nativeLanguageEngine'),
					typeArguments: t.typeArguments(api, 'IndentChar'),
					arguments: t.arguments(call(id('createRenderEngine'), id('options')))
				})
			)
		),
		pair(
			'wrap',
			lambda(
				['root', 'tree'],
				call(
					id('wrapNode'),
					t.asExpression({
						expression: id('root'),
						type: t.andTypeExpression(`${rootTypeName}Root`, 'ParsedRoot')
					}),
					t.asExpression({ expression: id('tree'), type: 'TreeHandle' })
				)
			)
		),
		pair(
			'hydrate',
			lambda(
				['node', 'tree'],
				call(id('hydrate'), id('node'), t.asExpression({ expression: id('tree'), type: 'TreeHandle' }))
			)
		),
		pair('view', id('viewNode')),
		...bound.flatMap(({ build, project, structures }) => [
			pair(
				'portableModules',
				freeze(
					t.object(
						pair('build', lambda([], loaded(build, dot(id('m'), 'portableBuild')))),
						pair('project', lambda([], loaded(project, dot(id('m'), 'project')))),
						pair('structures', lambda([], loaded(structures, dot(id('m'), 'portableStructures'))))
					)
				)
			),
			'queryPaths',
			'queryModifiers',
			'querySlotModifiers'
		])
	);
	const root = t.program({
		statements: [
			types('@sittir/types', 'IndentOption', 'KindTypes', 'LanguageAPI', 'LanguageHooks', ...bound.map(() => 'PortableSurfaceGuards')).$trivia.leading(header()),
			types('@sittir/common/utils', 'TreeHandle'),
			imported('@sittir/common/engine', specifier('nativeLanguageEngine'), typeSpecifier('ParsedRoot')),
			...modeImports,
			imported('./is.js', specifier('isMember'), specifier('membersOf'), typeSpecifier('is')),
			...bound.flatMap(({ surface, query, build, map }) => [
				values(query, 'queryPaths', 'queryModifiers', 'querySlotModifiers'),
				types(surface, 'PortableIds', 'PortableIs', 'PortableKinds', 'PortableStructurePaths', 'PortableTexts'),
				types(build, 'portableBuild'),
				types(map.module, map.name)
			]),
			types('./kinds.js', 'TSKindId'),
			types('./types.js', 'FixedTextKindId', 'TypeKeyOf', 'NamespaceMap', nodeType, typeMap),
			types('./options.js', 'IndentChar', 'Options'),
			values('./utils.js', 'querySlots', 'querySlotPaths', 'querySlotKinds', 'structure', 'triviaFacts'),
			...factoryImports,
			values('./factories/objects.js', 'viewNode'),
			values('./hash.js', 'RENDER_MODULE_HASH'),
			imported('./render-engine.js', specifier('createRenderEngine'), typeSpecifier(`${rootTypeName}Root`)),
			imported(
				'./wrap.js',
				specifier('wrapNode'),
				specifier('hydrate'),
				specifier('nativeSlots'),
				typeSpecifier(rootTreeTypeName)
			),
			t.exportStatementDefaultDeclaration({ content: apiType }),
			t.exportStatementDefaultDeclaration({
				content: t.lexicalDeclaration({
					kind: 'const',
					declarators: [
						t.variableDeclaratorPlain({
							name: 'hooks',
							type: t.typeAnnotation(hooksType()),
							value: t.callExpressionCall({
								callee: dot(id('Object'), 'freeze'),
								typeArguments: t.typeArguments(hooksType()),
								arguments: t.arguments(hooks)
							})
						})
					]
				})
			}).$trivia.leading(
				doc(
					'The hooks `createEngine` loads this language by. A builder taken from `namespaces` directly runs outside an engine,',
					'so nothing it is given is checked at run time.'
				),
				'\n'
			)
		]
	});
	return { root, diagnostics: [] };
}
