import type { NativeCrateEmitInput } from '../inputs/native-modules.ts';
import { pinnedGapsOf } from './code.ts';
import type { PinnedRustBuilders, PinnedRustKinds } from './engine.ts';
import type { EmitBuilt } from './index.ts';
import { rustKit } from './rust-code.ts';

export function emitBuildRs(
	builders: PinnedRustBuilders,
	input: NativeCrateEmitInput,
	pin: string,
	kinds: PinnedRustKinds
): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const { path, path3, path4, str } = rustKit(t);
	const envVar = (name: string) =>
		t.callExpression({
			function: t.fieldExpression({
				object: t.callExpression({ function: path3('std', 'env', 'var'), arguments: str(name) }),
				property: 'as_deref'
			}),
			arguments: t.arguments()
		});
	const root = t.sourceFile({
		statements: [
			t.functionItem({
				name: 'main',
				parameters: t.parameters(),
				body: t.block({
					statements: [
						t.expressionStatement.withSemi(
							t.callExpression({
								function: path('napi_build', 'setup'),
								arguments: t.arguments()
							})
						),
						t
							.expressionStatement(
								t.matchExpression({
									subject: envVar('CARGO_CFG_TARGET_OS'),
									body: [
										t.matchArm.withComma({
											pattern: t.tupleStructPattern({
												type: 'Ok',
												arguments: [str('macos')]
											}),
											body: t.macroInvocation({
												callee: 'println',
												arguments: t.delimTokenTree.paren(str('cargo:rustc-cdylib-link-arg=-Wl,-rpath,@loader_path'))
											})
										}),
										t.matchArm.blockEnding({
											pattern: t.tupleStructPattern({
												type: 'Ok',
												arguments: [str('linux')]
											}),
											body: t.block({
												statements: [
													t.expressionStatement.withSemi(
														t.macroInvocation({
															callee: 'println',
															arguments: t.delimTokenTree.paren(str('cargo:rustc-cdylib-link-arg=-Wl,-rpath,$ORIGIN'))
														})
													),
													t.expressionStatement.withSemi(
														t.macroInvocation({
															callee: 'println',
															arguments: t.delimTokenTree.paren(
																str('cargo:rustc-cdylib-link-arg=-Wl,--enable-new-dtags')
															)
														})
													)
												]
											})
										}),
										t.lastMatchArm({
											pattern: kinds.WildcardPattern,
											body: t.block()
										})
									]
								})
							)
							.$trivia.leading(
								kinds.Blankline,
								t.lineComment(' The addon finds the engine and std libraries shipped in its own folder.')
							),
						t
							.letDeclaration({
								name: 'crate_dir',
								value: t.callExpression({
									function: path4('std', 'path', 'PathBuf', 'from'),
									arguments: t.arguments(
										t.callExpression({
											function: t.fieldExpression({
												object: t.callExpression({
													function: path3('std', 'env', 'var_os'),
													arguments: str('CARGO_MANIFEST_DIR')
												}),
												property: 'expect'
											}),
											arguments: str('CARGO_MANIFEST_DIR')
										})
									)
								})
							})
							.$trivia.leading('\n\n'),
						t.letDeclaration({
							name: 'grammar_src',
							value: t.callExpression({
								function: t.fieldExpression({
									object: 'crate_dir',
									property: 'join'
								}),
								arguments: str(`../../../packages/${input.name}/.smtree/src`)
							})
						}),
						t
							.letDeclaration({
								mutable: true,
								name: 'build',
								value: t.callExpression({
									function: path3('cc', 'Build', 'new'),
									arguments: t.arguments()
								})
							})
							.$trivia.leading('\n\n'),
						t.expressionStatement.withSemi(
							t.callExpression({
								function: t.fieldExpression({
									object: t.callExpression({
										function: t.fieldExpression({
											object: t.callExpression({
												function: t.fieldExpression({
													object: t.callExpression({
														function: t.fieldExpression({
															object: 'build',
															property: 'std'
														}),
														arguments: str('c11')
													}),
													property: 'include'
												}),
												arguments: t.referenceExpression.bare('grammar_src')
											}),
											property: 'flag_if_supported'
										}),
										arguments: str('-Wno-unused-value')
									}),
									property: 'flag_if_supported'
								}),
								arguments: str('-Wno-unused-parameter')
							})
						),
						t
							.ifExpression({
								condition: t.binaryExpression({
									left: envVar('CARGO_CFG_TARGET_ENV'),
									operator: kinds.EqEq,
									right: t.callExpression({
										function: 'Ok',
										arguments: str('msvc')
									})
								}),
								consequence: t.block({
									statements: [
										t.expressionStatement.withSemi(
											t.callExpression({
												function: t.fieldExpression({
													object: 'build',
													property: 'flag'
												}),
												arguments: str('-utf-8')
											})
										)
									]
								})
							})
							.$trivia.leading('\n\n'),
						t.expressionStatement.withSemi(
							t.callExpression({
								function: 'allocate_through_runtime',
								arguments: t.referenceExpression.mut('build')
							})
						),
						t
							.letDeclaration({
								name: 'parser_path',
								value: t.callExpression({
									function: t.fieldExpression({
										object: 'grammar_src',
										property: 'join'
									}),
									arguments: str('parser.c')
								})
							})
							.$trivia.leading('\n\n'),
						t.expressionStatement.withSemi(
							t.callExpression({
								function: t.fieldExpression({
									object: 'build',
									property: 'file'
								}),
								arguments: t.referenceExpression.bare('parser_path')
							})
						),
						t.expressionStatement.withSemi(
							t.macroInvocation({
								callee: 'println',
								arguments: t.delimTokenTree.paren(
									str('cargo:rerun-if-changed={}'),
									kinds.Comma,
									t.identifier('parser_path'),
									kinds.Dot,
									t.identifier('display'),
									t.delimTokenTree.paren()
								)
							})
						),
						t
							.letDeclaration({
								mutable: true,
								name: 'watched',
								value: t.callExpression({
									function: path4('std', 'collections', 'HashSet', 'new'),
									arguments: t.arguments()
								})
							})
							.$trivia.leading('\n\n'),
						t.letDeclaration({
							name: 'scanner_path',
							value: t.callExpression({
								function: t.fieldExpression({
									object: 'grammar_src',
									property: 'join'
								}),
								arguments: str('scanner.c')
							})
						}),
						t.ifExpression({
							condition: t.callExpression({
								function: t.fieldExpression({
									object: 'scanner_path',
									property: 'exists'
								}),
								arguments: t.arguments()
							}),
							consequence: t.block({
								statements: [
									t.expressionStatement.withSemi(
										t.callExpression({
											function: t.fieldExpression({
												object: 'build',
												property: 'file'
											}),
											arguments: t.referenceExpression.bare('scanner_path')
										})
									),
									t.expressionStatement.withSemi(
										t.callExpression({
											function: 'rerun_if_changed_with_includes',
											arguments: [t.referenceExpression.bare('scanner_path'), t.referenceExpression.mut('watched')]
										})
									)
								]
							})
						}),
						t
							.letDeclaration({
								name: 'cpp_scanner_path',
								value: t.callExpression({
									function: t.fieldExpression({
										object: 'grammar_src',
										property: 'join'
									}),
									arguments: str('scanner.cc')
								})
							})
							.$trivia.leading('\n\n'),
						t.ifExpression({
							condition: t.callExpression({
								function: t.fieldExpression({
									object: 'cpp_scanner_path',
									property: 'exists'
								}),
								arguments: t.arguments()
							}),
							consequence: t.block({
								statements: [
									t.letDeclaration({
										mutable: true,
										name: 'cpp',
										value: t.callExpression({
											function: path3('cc', 'Build', 'new'),
											arguments: t.arguments()
										})
									}),
									t.expressionStatement.withSemi(
										t.callExpression({
											function: t.fieldExpression({
												object: t.callExpression({
													function: t.fieldExpression({
														object: t.callExpression({
															function: t.fieldExpression({
																object: 'cpp',
																property: 'cpp'
															}),
															arguments: kinds.TrueKeyword
														}),
														property: 'include'
													}),
													arguments: t.referenceExpression.bare('grammar_src')
												}),
												property: 'file'
											}),
											arguments: t.referenceExpression.bare('cpp_scanner_path')
										})
									),
									t.expressionStatement.withSemi(
										t.callExpression({
											function: 'allocate_through_runtime',
											arguments: t.referenceExpression.mut('cpp')
										})
									),
									t.expressionStatement.withSemi(
										t.callExpression({
											function: t.fieldExpression({
												object: 'cpp',
												property: 'compile'
											}),
											arguments: str(`semmetree-tree-sitter-${input.name}-scanner`)
										})
									),
									t.expressionStatement.withSemi(
										t.callExpression({
											function: 'rerun_if_changed_with_includes',
											arguments: [t.referenceExpression.bare('cpp_scanner_path'), t.referenceExpression.mut('watched')]
										})
									)
								]
							})
						}),
						t.expressionStatement
							.withSemi(
								t.callExpression({
									function: t.fieldExpression({
										object: 'build',
										property: 'compile'
									}),
									arguments: str(`semmetree-tree-sitter-${input.name}`)
								})
							)
							.$trivia.leading('\n\n')
					]
				})
			}),
			t
				.functionItem({
					name: 'allocate_through_runtime',
					parameters: t.parametersElements(
						t.parameter({
							name: 'build',
							type: t.referenceType({
								exclusive: true,
								type: path('cc', 'Build')
							})
						})
					),
					body: t.block({
						statements: [
							t.expressionStatement.withSemi(
								t.callExpression({
									function: t.fieldExpression({
										object: 'build',
										property: 'define'
									}),
									arguments: [str('TREE_SITTER_REUSE_ALLOCATOR'), 'None']
								})
							),
							t.ifExpression({
								condition: t.binaryExpression({
									left: envVar('CARGO_CFG_TARGET_ENV'),
									operator: kinds.EqEq,
									right: t.callExpression({
										function: 'Ok',
										arguments: str('msvc')
									})
								}),
								consequence: t.block({
									statements: [
										t.letDeclaration({
											name: 'slots',
											value: t.callExpression({
												function: t.fieldExpression({
													object: t.callExpression({
														function: path3('std', 'env', 'var'),
														arguments: str('DEP_SEMMETREE_ENGINE_ALLOCATOR_SLOTS')
													}),
													property: 'expect'
												}),
												arguments: str('the engine names its allocator slots')
											})
										}),
										t.forExpression({
											target: 'slot',
											iterable: t.callExpression({
												function: t.fieldExpression({
													object: 'slots',
													property: 'split'
												}),
												arguments: t.charLiteral.plain({
													content: ','
												})
											}),
											body: t.block({
												statements: [
													t.expressionStatement.withSemi(
														t.callExpression({
															function: t.fieldExpression({
																object: 'build',
																property: 'define'
															}),
															arguments: [
																'slot',
																t.callExpression({
																	function: t.fieldExpression({
																		object: t.macroInvocation({
																			callee: 'format',
																			arguments: t.delimTokenTree.paren(str('(*__imp_{slot})'))
																		}),
																		property: 'as_str'
																	}),
																	arguments: t.arguments()
																})
															]
														})
													)
												]
											})
										})
									]
								})
							})
						]
					})
				})
				.$trivia.leading(
					kinds.Blankline,
					t.lineComment.docOuter(" A scanner allocates through the tree-sitter runtime's allocator slots,\n"),
					t.lineComment.docOuter(' which the engine library exports and names to this build. MSVC reaches\n'),
					t.lineComment.docOuter(' data in another DLL only through its import slot.\n')
				),
			t
				.functionItem({
					name: 'rerun_if_changed_with_includes',
					parameters: t.parametersElements(
						t.parameter({
							name: 'path',
							type: t.referenceType({
								type: path3('std', 'path', 'Path')
							})
						}),
						t.parameter({
							name: 'watched',
							type: t.referenceType({
								exclusive: true,
								type: t.genericType({
									type: path3('std', 'collections', 'HashSet'),
									typeArguments: path3('std', 'path', 'PathBuf')
								})
							})
						})
					),
					body: t.block({
						statements: [
							t.ifExpression({
								condition: t.unaryExpression({
									operator: kinds.Bang,
									argument: t.callExpression({
										function: t.fieldExpression({
											object: 'watched',
											property: 'insert'
										}),
										arguments: t.callExpression({
											function: t.fieldExpression({
												object: 'path',
												property: 'to_path_buf'
											}),
											arguments: t.arguments()
										})
									})
								}),
								consequence: t.block({
									statements: [t.expressionStatement.withSemi(t.returnExpression())]
								})
							}),
							t.expressionStatement.withSemi(
								t.macroInvocation({
									callee: 'println',
									arguments: t.delimTokenTree.paren(
										str('cargo:rerun-if-changed={}'),
										kinds.Comma,
										t.identifier('path'),
										kinds.Dot,
										t.identifier('display'),
										t.delimTokenTree.paren()
									)
								})
							),
							t.letDeclaration({
								name: 'source',
								value: t.callExpression({
									function: t.fieldExpression({
										object: t.callExpression({
											function: path3('std', 'fs', 'read_to_string'),
											arguments: 'path'
										}),
										property: 'expect'
									}),
									arguments: str('scanner source')
								})
							}),
							t.letDeclaration({
								name: 'dir',
								value: t.callExpression({
									function: t.fieldExpression({
										object: t.callExpression({
											function: t.fieldExpression({
												object: 'path',
												property: 'parent'
											}),
											arguments: t.arguments()
										}),
										property: 'expect'
									}),
									arguments: str('scanner directory')
								})
							}),
							t.forExpression({
								target: 'line',
								iterable: t.callExpression({
									function: t.fieldExpression({
										object: 'source',
										property: 'lines'
									}),
									arguments: t.arguments()
								}),
								body: t.block({
									statements: [
										t.letDeclaration({
											name: t.tupleStructPattern({
												type: 'Some',
												arguments: [t.identifier('rest')]
											}),
											value: t.callExpression({
												function: t.fieldExpression({
													object: t.callExpression({
														function: t.fieldExpression({
															object: 'line',
															property: 'trim_start'
														}),
														arguments: t.arguments()
													}),
													property: 'strip_prefix'
												}),
												arguments: t.stringLiteral({
													stringOpen: '"',
													elements: ['#include ', t.escapeSequence('"')]
												})
											}),
											alternative: t.block({
												statements: [t.expressionStatement.withSemi(t.continueExpression())]
											})
										}),
										t.letDeclaration({
											name: t.tupleStructPattern({
												type: 'Some',
												arguments: [t.identifier('include')]
											}),
											value: t.callExpression({
												function: t.fieldExpression({
													object: t.callExpression({
														function: t.fieldExpression({
															object: 'rest',
															property: 'split'
														}),
														arguments: t.charLiteral.plain({
															content: '"'
														})
													}),
													property: 'next'
												}),
												arguments: t.arguments()
											}),
											alternative: t.block({
												statements: [t.expressionStatement.withSemi(t.continueExpression())]
											})
										}),
										t.letDeclaration({
											name: 'header',
											value: t.callExpression({
												function: t.fieldExpression({
													object: 'dir',
													property: 'join'
												}),
												arguments: 'include'
											})
										}),
										t.ifExpression({
											condition: t.callExpression({
												function: t.fieldExpression({
													object: 'header',
													property: 'exists'
												}),
												arguments: t.arguments()
											}),
											consequence: t.block({
												statements: [
													t.expressionStatement.withSemi(
														t.callExpression({
															function: 'rerun_if_changed_with_includes',
															arguments: [t.referenceExpression.bare('header'), 'watched']
														})
													)
												]
											})
										})
									]
								})
							})
						]
					})
				})
				.$trivia.leading(
					kinds.Blankline,
					t.lineComment.docOuter(' Rebuild when a scanner source, or any file it quotes in an `#include`,\n'),
					t.lineComment.docOuter(' changes: a scanner may share a header outside the generated sources.\n')
				)
		]
	});
	return { root, diagnostics: [] };
}

export function emitLibRs(
	builders: PinnedRustBuilders,
	input: NativeCrateEmitInput,
	pin: string,
	kinds: PinnedRustKinds
): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const { path, path3, str } = rustKit(t);
	const modulePath = (first: string, ...rest: readonly string[]) => [
		t.identifier(first),
		...rest.flatMap((name) => [kinds.ColonColon, t.identifier(name)])
	];
	const napiOnly = () =>
		t.attributeItem(
			t.attribute.input({
				path: 'cfg',
				arguments: t.delimTokenTree.paren(t.identifier('feature'), kinds.Eq, str('napi-bindings'))
			})
		);
	const nodesParameter = () =>
		t.parameter({
			name: 'nodes',
			type: t.referenceType({
				exclusive: true,
				type: t.dynamicType(
					t.genericType({ type: path3('semmetree_core', 'nodes', 'Nodes'), typeArguments: t.lifetime('_') })
				)
			})
		});
	const kidParameter = () =>
		t.parameter({ name: 'at', type: t.referenceType({ type: path3('semmetree_core', 'nodes', 'Kid') }) });
	const kindParameter = (name: string) => t.parameter({ name, type: path3('semmetree_core', 'types', 'KindId') });
	const readNode = (name: string, ...args: Parameters<typeof t.arguments>) =>
		t.callExpression({
			function: t.qualifiedIdentifier({
				qualifier: t.bracketedType({ type: 'AnyNode', trait: path3('semmetree_core', 'read', 'ReadNode') }),
				name
			}),
			arguments: t.arguments(...args)
		});
	const commaSeparated = (...names: readonly string[]) =>
		names.flatMap((name, index) => (index === 0 ? [t.identifier(name)] : [kinds.Comma, t.identifier(name)]));
	const anyLifetime = () => [kinds.Lt, kinds.Squote, kinds.Underscore, kinds.Gt];
	const ctxTokens = () => [
		t.identifier('ctx'),
		kinds.Colon,
		kinds.Amp,
		...modulePath('semmetree_core', 'prepare', 'RenderContext'),
		...anyLifetime()
	];
	const builtTokens = () => [
		t.identifier('built'),
		kinds.Colon,
		kinds.Amp,
		t.identifier('dyn'),
		...modulePath('semmetree_core', 'arena', 'ArenaRead'),
		kinds.Comma,
		t.identifier('store'),
		kinds.Colon,
		kinds.Amp,
		...modulePath('semmetree_core', 'trivia_store', 'TriviaStore'),
		kinds.Lt,
		...modulePath('Self', 'Trivia'),
		kinds.Gt,
		kinds.Comma,
		...ctxTokens()
	];
	const recordTokens = () => [
		kinds.Self,
		kinds.Comma,
		t.identifier('root'),
		kinds.Colon,
		...modulePath('semmetree_core', 'arena', 'CellAt'),
		kinds.Comma,
		t.identifier('reads'),
		kinds.Colon,
		t.identifier('Option'),
		kinds.Lt,
		kinds.Amp,
		t.identifier('dyn'),
		...modulePath('semmetree_core', 'arena', 'ArenaRead'),
		kinds.Gt,
		kinds.Comma,
		...builtTokens()
	];
	const bytesResult = () => [
		kinds.DashGt,
		...modulePath('std', 'result', 'Result'),
		kinds.Lt,
		t.identifier('Vec'),
		kinds.Lt,
		t.identifier('u8'),
		kinds.Gt,
		kinds.Comma,
		...modulePath('semmetree_core', 'render', 'RenderError'),
		kinds.Gt
	];
	const root = t.sourceFile({
		statements: [
			t
				.innerAttributeItem(
					t.attribute.input({
						path: 'recursion_limit',
						value: str('256')
					})
				)
				.$trivia.leading(
					t.lineComment.docInner(` Thin N-API binding for the ${input.displayName} grammar.\n`),
					kinds.Blankline,
					t.lineComment(' Every node slot position wraps its value in `SlotValue`, which adds a'),
					t.lineComment(' layer to an already deeply nested generated type graph. Auto-trait'),
					t.lineComment(' resolution (`Unpin` on the innermost `Vec`) exceeds the default limit on'),
					t.lineComment(' the larger grammars.')
				),
			t.modItem
				.external({
					visibilityModifier: t.visibilityModifier.pub(),
					name: 'render'
				})
				.$trivia.leading('\n\n'),
			t
				.useDeclaration({
					argument: path('semmetree_core', 'tree_sitter')
				})
				.$trivia.leading('\n\n'),
			t.useDeclaration({
				argument: path('tree_sitter_language', 'LanguageFn')
			}),
			t
				.foreignModItemBody({
					unsafe: true,
					externModifier: str('C'),
					body: t.functionSignatureItem({
						name: `tree_sitter_${input.parserName}`,
						parameters: t.parameters(),
						returnType: t.pointerType.const(kinds.UnitType)
					})
				})
				.$trivia.leading('\n\n'),
			t
				.constItem({
					visibilityModifier: t.visibilityModifier.pub(),
					name: 'LANGUAGE',
					type: 'LanguageFn',
					value: t.unsafeBlock(
						t.block({
							trailingExpression: t.callExpression({
								function: path('LanguageFn', 'from_raw'),
								arguments: `tree_sitter_${input.parserName}`
							})
						})
					)
				})
				.$trivia.leading(
					kinds.Blankline,
					t.lineComment.docOuter(` The generated \`.smtree\` ${input.displayName} parser.\n`),
					t.lineComment(` SAFETY: \`tree_sitter_${input.parserName}\` is the generated parser's entry point, compiled`),
					t.lineComment(" and linked by build.rs; it returns the parser's static `TSLanguage`, which is"),
					t.lineComment(' the pointer `LanguageFn::from_raw` expects.')
				),
			t
				.attributeItem(
					t.attribute({
						path: 'must_use'
					})
				)
				.$trivia.leading('\n\n'),
			t.functionItem({
				visibilityModifier: t.visibilityModifier.pub(),
				name: 'language',
				parameters: t.parameters(),
				returnType: path('tree_sitter', 'Language'),
				body: t.block({
					trailingExpression: t.callExpression({
						function: t.fieldExpression({
							object: 'LANGUAGE',
							property: 'into'
						}),
						arguments: t.arguments()
					})
				})
			}),
			t
				.useDeclaration({
					argument: path3('semmetree_core', 'engine', 'EngineGrammar')
				})
				.$trivia.leading('\n\n'),
			t
				.useDeclaration({
					argument: t.scopedUseList({
						path: 'render',
						list: ['AnyNode', 'RENDER_MODULE_HASH']
					})
				})
				.$trivia.leading('\n\n'),
			napiOnly().$trivia.leading('\n\n'),
			t.useDeclaration({
				argument: path('render', 'RenderRoot')
			}),
			napiOnly().$trivia.leading('\n\n'),
			t.constItem({
				name: 'NATIVE_RENDER_NODE_ABI',
				type: kinds.U32Keyword,
				value: t.integerLiteral({
					content: String(input.renderNodeAbi)
				})
			}),
			t
				.attributeItem(
					t.attribute.input({
						path: 'derive',
						arguments: t.delimTokenTree.paren(
							t.identifier('Clone'),
							kinds.Comma,
							t.identifier('Copy'),
							kinds.Comma,
							t.identifier('Default')
						)
					})
				)
				.$trivia.leading('\n\n'),
			t.structItem.unit({
				visibilityModifier: t.visibilityModifier.pub(),
				name: `${input.displayName}Grammar`
			}),
			t.implItem
				.positiveClause({
					trait: 'EngineGrammar',
					type: `${input.displayName}Grammar`,
					body: [
						t.methodDeclaration({
							name: 'configure_parser',
							parameters: t.parametersElementsReceiver({
								content: t.selfParameter(),
								parametersElementsReceiverGroup: [
									t.parametersElements(
										t.parameter({
											name: 'parser',
											type: t.referenceType({
												exclusive: true,
												type: path('tree_sitter', 'Parser')
											})
										})
									)
								]
							}),
							returnType: t.genericType({
								type: path3('std', 'result', 'Result'),
								typeArguments: [kinds.UnitType, 'String']
							}),
							body: t.block({
								statements: [
									t.letDeclaration({
										name: 'language',
										value: t.callExpression({
											function: t.qualifiedIdentifier({
												qualifier: kinds.Crate,
												name: 'language'
											}),
											arguments: t.arguments()
										})
									})
								],
								trailingExpression: t.callExpression({
									function: t.fieldExpression({
										object: t.callExpression({
											function: t.fieldExpression({
												object: 'parser',
												property: 'set_language'
											}),
											arguments: t.referenceExpression.bare('language')
										}),
										property: 'map_err'
									}),
									arguments: t.closureExpression.expr({
										parameters: 'e',
										body: t.macroInvocation({
											callee: 'format',
											arguments: t.delimTokenTree.paren(str('failed to set parser language: {e}'))
										})
									})
								})
							})
						}),
						t
							.methodDeclaration({
								name: 'render_module_hash',
								parameters: t.parametersElementsReceiver({
									content: t.selfParameter()
								}),
								returnType: t.referenceType({
									lifetime: 'static',
									type: kinds.StrKeyword
								}),
								body: t.block({
									trailingExpression: 'RENDER_MODULE_HASH'
								})
							})
							.$trivia.leading('\n\n'),
						t
							.methodDeclaration({
								name: 'kind_name',
								parameters: t.parametersElements(
									t.parameter({
										name: 'kind',
										type: path3('semmetree_core', 'types', 'KindId')
									})
								),
								returnType: t.referenceType({
									lifetime: 'static',
									type: kinds.StrKeyword
								}),
								body: t.block({
									trailingExpression: t.callExpression({
										function: path3('render', 'kind_ids', 'kind_name_from_id'),
										arguments: 'kind'
									})
								})
							})
							.$trivia.leading('\n\n'),
						t
							.methodDeclaration({
								name: 'decided_kind',
								parameters: t.parametersElementsReceiver({
									content: t.selfParameter()
								}),
								returnType: t.functionType.fnForm({
									parameters: t.parametersElements(
										path3('semmetree_core', 'types', 'KindId'),
										path3('semmetree_core', 'types', 'KindId')
									),
									returnType: path3('semmetree_core', 'types', 'KindId')
								}),
								body: t.block({
									trailingExpression: path3('render', 'kind_ids', 'decided_kind')
								})
							})
							.$trivia.leading('\n\n'),
						t
							.typeItem({
								name: 'Trivia',
								value: path3('render', 'node', input.triviaType)
							})
							.$trivia.leading('\n\n'),
						t
							.constItem({
								name: 'WHITESPACE',
								type: t.referenceType({
									lifetime: 'static',
									type: path3('semmetree_core', 'render', 'WhitespaceTable')
								}),
								value: t.referenceExpression.bare(path3('render', 'options', 'WHITESPACE'))
							})
							.$trivia.leading('\n\n'),
						t.constItem({
							name: 'LAYOUT_KINDS',
							type: t.referenceType({
								lifetime: 'static',
								type: t.sliceType(path3('semmetree_core', 'types', 'KindId'))
							}),
							value: path3('render', 'options', 'LAYOUT_KINDS')
						}),
						t
							.methodDeclaration({
								name: 'surface_kinds',
								parameters: t.parametersElementsReceiver({
									content: t.selfParameter()
								}),
								returnType: path3('semmetree_core', 'trivia_table', 'SurfaceKinds'),
								body: t.block({
									trailingExpression: path3('render', 'kind_ids', 'SURFACE_KINDS')
								})
							})
							.$trivia.leading('\n\n'),
						t
							.methodDeclaration({
								name: 'option_tables',
								parameters: t.parametersElementsReceiver({
									content: t.selfParameter()
								}),
								returnType: t.referenceType({
									lifetime: 'static',
									type: path3('semmetree_core', 'options', 'OptionTables')
								}),
								body: t.block({
									trailingExpression: t.referenceExpression.bare(
										t.qualifiedIdentifier({
											qualifier: t.bracketedType({
												type: path3('render', 'options', 'Sites'),
												trait: path3('semmetree_core', 'options', 'OptionSites')
											}),
											name: 'TABLES'
										})
									)
								})
							})
							.$trivia.leading('\n\n'),
						t
							.methodDeclaration({
								name: 'slot_routes',
								parameters: t.parametersElementsReceiver({
									content: t.selfParameter(),
									parametersElementsReceiverGroup: [t.parametersElements(nodesParameter(), kidParameter())]
								}),
								returnType: t.genericType({
									type: 'Option',
									typeArguments: path3('semmetree_core', 'read', 'Routed')
								}),
								body: t.block({
									trailingExpression: readNode('routes', 'nodes', 'at')
								})
							})
							.$trivia.leading('\n\n'),
						t
							.methodDeclaration({
								name: 'router',
								parameters: t.parametersElementsReceiver({
									content: t.selfParameter(),
									parametersElementsReceiverGroup: [
										t.parametersElements(kindParameter('grammar'), kindParameter('display'))
									]
								}),
								returnType: t.genericType({
									type: 'Option',
									typeArguments: path3('semmetree_core', 'read', 'Router')
								}),
								body: t.block({
									trailingExpression: readNode('router', 'grammar', 'display')
								})
							})
							.$trivia.leading('\n\n'),
						t
							.methodDeclaration({
								name: 'admits',
								parameters: t.parametersElementsReceiver({
									content: t.selfParameter(),
									parametersElementsReceiverGroup: [
										t.parametersElements(kindParameter('grammar'), kindParameter('display'))
									]
								}),
								returnType: kinds.BoolKeyword,
								body: t.block({
									trailingExpression: readNode('admits', 'grammar', 'display')
								})
							})
							.$trivia.leading('\n\n'),
						t
							.methodDeclaration({
								name: 'render_read_node',
								parameters: t.parametersElementsReceiver({
									content: t.selfParameter(),
									parametersElementsReceiverGroup: [
										t.parametersElements(
											t.parameter({
												name: 'at',
												type: t.genericType({
													type: path3('semmetree_core', 'slot', 'NodeIdOrCoordinate'),
													typeArguments: t.lifetime('_')
												})
											}),
											t.parameter({
												name: 'ctx',
												type: t.referenceType({
													type: t.genericType({
														type: path3('semmetree_core', 'prepare', 'RenderContext'),
														typeArguments: t.lifetime('_')
													})
												})
											}),
											t.parameter({
												name: 'w',
												type: t.referenceType({
													exclusive: true,
													type: t.dynamicType(path3('semmetree_core', 'render', 'RenderSink'))
												})
											})
										)
									]
								}),
								returnType: path3('semmetree_core', 'render', 'RenderResult'),
								body: t.block({
									trailingExpression: t.callExpression({
										function: t.genericFunction({
											function: path3('semmetree_core', 'prepare', 'render_read_node'),
											typeArguments: 'AnyNode'
										}),
										arguments: ['at', 'ctx', 'w']
									})
								})
							})
							.$trivia.leading('\n\n'),
						t
							.methodDeclaration({
								name: 'unit_id',
								parameters: t.parametersElementsReceiver({
									content: t.selfParameter(),
									parametersElementsReceiverGroup: [t.parametersElements(nodesParameter(), kidParameter())]
								}),
								returnType: t.genericType({
									type: 'Option',
									typeArguments: path3('semmetree_core', 'types', 'KindId')
								}),
								body: t.block({
									trailingExpression: readNode('unit_id', 'nodes', 'at')
								})
							})
							.$trivia.leading('\n\n'),
						t
							.methodDeclaration({
								name: 'delimiter',
								parameters: t.parametersElementsReceiver({
									content: t.selfParameter(),
									parametersElementsReceiverGroup: [t.parametersElements(nodesParameter(), kidParameter())]
								}),
								returnType: t.genericType({
									type: 'Option',
									typeArguments: path3('semmetree_core', 'types', 'Delimiter')
								}),
								body: t.block({
									trailingExpression: t.callExpression({
										function: t.fieldExpression({
											object: t.callExpression({
												function: t.fieldExpression({
													object: 'nodes',
													property: 'stored_delimiter'
												}),
												arguments: 'at'
											}),
											property: 'unwrap_or_else'
										}),
										arguments: t.closureExpression.expr({
											parameters: t.closureParameters(),
											body: t.callExpression({
												function: t.qualifiedIdentifier({
													qualifier: t.bracketedType({
														type: 'AnyNode',
														trait: path3('semmetree_core', 'read', 'ReadNode')
													}),
													name: 'delimiter'
												}),
												arguments: ['nodes', 'at']
											})
										})
									})
								})
							})
							.$trivia.leading('\n\n'),
						t
							.macroInvocation({
								callee: path('semmetree_core', 'records_codec'),
								arguments: t.delimTokenTree.brace(
									kinds.FnKeyword,
									t.identifier('shape'),
									t.delimTokenTree.paren(
										t.identifier('kind'),
										kinds.Colon,
										...modulePath('semmetree_core', 'types', 'KindId')
									),
									kinds.DashGt,
									t.identifier('Option'),
									kinds.Lt,
									...modulePath('semmetree_core', 'arena', 'RecordShape'),
									kinds.Gt,
									t.delimTokenTree.brace(
										kinds.Lt,
										t.identifier('AnyNode'),
										kinds.AsKeyword,
										...modulePath('semmetree_core', 'arena', 'RecordCells'),
										kinds.Gt,
										kinds.ColonColon,
										t.identifier('shape'),
										t.delimTokenTree.paren(t.identifier('kind'))
									),
									kinds.FnKeyword,
									t.identifier('named_kind'),
									t.delimTokenTree.paren(
										t.identifier('kind'),
										kinds.Colon,
										...modulePath('semmetree_core', 'types', 'KindId')
									),
									kinds.DashGt,
									t.identifier('bool'),
									t.delimTokenTree.brace(
										...modulePath('semmetree_core', 'read', 'kind_is_named'),
										t.delimTokenTree.paren(
											kinds.Amp,
											kinds.Crate,
											kinds.ColonColon,
											t.identifier('language'),
											t.delimTokenTree.paren(),
											kinds.Comma,
											t.identifier('kind')
										)
									),
									kinds.FnKeyword,
									t.identifier('render_unit'),
									t.delimTokenTree.paren(
										kinds.Self,
										kinds.Comma,
										t.identifier('kind'),
										kinds.Colon,
										...modulePath('semmetree_core', 'types', 'KindId'),
										kinds.Comma,
										...builtTokens()
									),
									kinds.DashGt,
									t.identifier('Option'),
									kinds.Lt,
									t.identifier('Vec'),
									kinds.Lt,
									t.identifier('u8'),
									kinds.Gt,
									kinds.Gt,
									t.delimTokenTree.brace(
										...modulePath('render', 'node', 'render_record'),
										t.delimTokenTree.paren(
											...modulePath('semmetree_core', 'arena', 'CellAt'),
											t.delimTokenTree.brace(
												t.identifier('cell'),
												kinds.Colon,
												...modulePath('semmetree_core', 'arena', 'Cell', 'Unit'),
												t.delimTokenTree.brace(t.identifier('kind')),
												kinds.Comma,
												t.identifier('node'),
												kinds.Colon,
												t.identifier('None'),
												kinds.Comma,
												t.identifier('site'),
												kinds.Colon,
												t.identifier('None')
											),
											kinds.Comma,
											t.identifier('None'),
											kinds.Comma,
											...commaSeparated('built', 'store', 'ctx')
										),
										kinds.Dot,
										t.identifier('ok'),
										t.delimTokenTree.paren()
									)
								)
							})
							.$trivia.leading('\n\n')
					]
				})
				.$trivia.leading('\n\n'),
			t
				.macroInvocation({
					callee: path('semmetree_core', 'records_codec'),
					arguments: t.delimTokenTree.brace(
						kinds.ImplKeyword,
						...modulePath('semmetree_core', 'arena', 'RecordGrammar'),
						kinds.ForKeyword,
						t.identifier(`${input.displayName}Grammar`),
						t.delimTokenTree.brace(
							kinds.FnKeyword,
							t.identifier('render_record'),
							t.delimTokenTree.paren(...recordTokens(), kinds.Comma),
							...bytesResult(),
							t.delimTokenTree.brace(
								...modulePath('render', 'node', 'render_record'),
								t.delimTokenTree.paren(...commaSeparated('root', 'reads', 'built', 'store', 'ctx'))
							),
							kinds.FnKeyword,
							t.identifier('render_entry'),
							t.delimTokenTree.paren(
								...recordTokens(),
								kinds.Comma,
								t.identifier('w'),
								kinds.Colon,
								kinds.Amp,
								kinds.MutableSpecifier,
								t.identifier('dyn'),
								...modulePath('semmetree_core', 'render', 'RenderSink'),
								kinds.Comma
							),
							kinds.DashGt,
							...modulePath('semmetree_core', 'render', 'RenderResult'),
							t.delimTokenTree.brace(
								...modulePath('render', 'node', 'render_entry_record'),
								t.delimTokenTree.paren(
									...commaSeparated('root', 'reads', 'built', 'store', 'ctx'),
									kinds.Comma,
									t.identifier('w')
								)
							),
							kinds.FnKeyword,
							t.identifier('render_source'),
							t.delimTokenTree.paren(
								kinds.Self,
								kinds.Comma,
								t.identifier('at'),
								kinds.Colon,
								...modulePath('semmetree_core', 'slot', 'NodeIdOrCoordinate'),
								kinds.Lt,
								kinds.Squote,
								kinds.Underscore,
								kinds.Gt,
								kinds.Comma,
								...ctxTokens(),
								kinds.Comma
							),
							...bytesResult(),
							t.delimTokenTree.brace(
								...modulePath('render', 'node', 'render_source_root'),
								t.delimTokenTree.paren(t.identifier('at'), kinds.Comma, t.identifier('ctx'))
							),
							kinds.FnKeyword,
							t.identifier('slot_key'),
							t.delimTokenTree.paren(
								t.identifier('kind'),
								kinds.Colon,
								...modulePath('semmetree_core', 'types', 'KindId'),
								kinds.Comma,
								t.identifier('word'),
								kinds.Colon,
								t.identifier('u32'),
								kinds.Comma,
								t.identifier('item'),
								kinds.Colon,
								t.identifier('u32')
							),
							kinds.DashGt,
							t.identifier('Option'),
							kinds.Lt,
							t.delimTokenTree.paren(
								kinds.Amp,
								kinds.Squote,
								kinds.StaticKeyword,
								t.identifier('str'),
								kinds.Comma,
								t.identifier('u32')
							),
							kinds.Gt,
							t.delimTokenTree.brace(
								kinds.Lt,
								t.identifier('AnyNode'),
								kinds.AsKeyword,
								...modulePath('semmetree_core', 'arena', 'PrepareRecord'),
								kinds.Lt,
								...modulePath('Self', 'Trivia'),
								kinds.GtGt,
								kinds.ColonColon,
								t.identifier('slot_key'),
								t.delimTokenTree.paren(
									t.identifier('kind'),
									kinds.Comma,
									t.identifier('word'),
									kinds.Comma,
									t.identifier('item')
								)
							)
						)
					)
				})
				.$trivia.leading('\n\n'),
			napiOnly().$trivia.leading(
				kinds.Blankline,
				t.lineComment(' The engine class itself (parse, read, render, edits, and the live-tree'),
				t.lineComment(' table) is defined once in `semmetree_core::napi_engine`.')
			),
			t.expressionStatement.withSemi(
				t.macroInvocation({
					callee: path('semmetree_core', 'napi_engine'),
					arguments: t.delimTokenTree.paren(
						t.identifier(`${input.displayName}Grammar`),
						kinds.Comma,
						t.identifier('RenderRoot'),
						kinds.Comma,
						t.identifier('AnyNode'),
						kinds.Comma,
						...modulePath('render', 'options', 'Options'),
						kinds.Comma,
						...modulePath('render', 'render_node_parts'),
						kinds.Comma,
						t.identifier('NATIVE_RENDER_NODE_ABI'),
						kinds.Comma,
						...modulePath('render', 'options', 'defaults')
					)
				})
			)
		]
	});
	return { root, diagnostics: [] };
}
