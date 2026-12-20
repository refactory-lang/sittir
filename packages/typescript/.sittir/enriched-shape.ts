export const typescriptEnrichedShape = {
	name: 'typescript',
	rules: {
		program: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'hash_bang_line',
							content: {
								type: 'SYMBOL',
								name: 'hash_bang_line'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'FIELD',
					name: 'statements',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: 'statement'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		hash_bang_line: {
			type: 'PATTERN',
			value: '#!(?<content>.*)'
		},
		export_statement: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'export_statement_default',
					annotations: {
						variant: 'default',
						variantOf: 'export_statement'
					}
				},
				{
					type: 'SYMBOL',
					name: 'export_statement_equals_export',
					annotations: {
						variant: 'equals_export',
						variantOf: 'export_statement'
					}
				},
				{
					type: 'SYMBOL',
					name: 'export_statement_namespace_export',
					annotations: {
						variant: 'namespace_export',
						variantOf: 'export_statement'
					}
				}
			]
		},
		namespace_export: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '*'
				},
				{
					type: 'STRING',
					value: 'as'
				},
				{
					type: 'SYMBOL',
					name: '_module_export_name'
				}
			]
		},
		export_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '{'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'export_specifiers',
							annotations: {
								symbolSource: 'group-lift'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'STRING',
					value: '}'
				}
			]
		},
		export_specifier: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'type_keyword',
							content: {
								type: 'CHOICE',
								members: [
									{
										type: 'STRING',
										value: 'type'
									},
									{
										type: 'STRING',
										value: 'typeof'
									}
								]
							},
							annotations: {
								fieldSource: 'override'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'name',
							content: {
								type: 'SYMBOL',
								name: '_module_export_name'
							}
						},
						{
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: '_export_specifier_optional1',
									annotations: {
										symbolSource: 'group-lift'
									}
								},
								{
									type: 'BLANK'
								}
							]
						}
					]
				}
			]
		},
		_module_export_name: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'identifier',
					annotations: {
						variant: 'identifier',
						variantOf: '_module_export_name',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'string',
					annotations: {
						variant: 'string',
						variantOf: '_module_export_name',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'default',
					annotations: {
						variantOf: '_module_export_name',
						definedBy: 'enrich'
					}
				}
			]
		},
		declaration: {
			type: 'CHOICE',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'function_declaration',
							annotations: {
								variant: 'function',
								variantOf: 'declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'generator_function_declaration',
							annotations: {
								variant: 'generator_function',
								variantOf: 'declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'class_declaration',
							annotations: {
								variant: 'class',
								variantOf: 'declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'lexical_declaration',
							annotations: {
								variant: 'lexical',
								variantOf: 'declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'variable_declaration',
							annotations: {
								variant: 'variable',
								variantOf: 'declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'using_declaration',
							annotations: {
								variant: 'using',
								variantOf: 'declaration',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'SYMBOL',
					name: 'function_signature',
					annotations: {
						variant: 'function_signature',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'abstract_class_declaration',
					annotations: {
						variant: 'abstract_class',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'module',
					annotations: {
						variant: 'module',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'PREC',
					content: {
						type: 'SYMBOL',
						name: 'internal_module',
						annotations: {
							variant: 'internal_module',
							variantOf: 'declaration',
							definedBy: 'enrich'
						}
					},
					value: 'declaration'
				},
				{
					type: 'SYMBOL',
					name: 'type_alias_declaration',
					annotations: {
						variant: 'type_alias',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'enum_declaration',
					annotations: {
						variant: 'enum',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'interface_declaration',
					annotations: {
						variant: 'interface',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'import_alias',
					annotations: {
						variant: 'import_alias',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'ambient_declaration',
					annotations: {
						variant: 'ambient',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				}
			]
		},
		import: {
			type: 'TOKEN',
			content: {
				type: 'STRING',
				value: 'import'
			}
		},
		import_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'import'
				},
				{
					type: 'FIELD',
					name: 'type_keyword',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'CHOICE',
								members: [
									{
										type: 'STRING',
										value: 'type'
									},
									{
										type: 'STRING',
										value: 'typeof'
									}
								]
							},
							{
								type: 'BLANK'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'FIELD',
					name: 'from_clause',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'import_statement_clause_from',
								annotations: {
									symbolSource: 'group-lift',
									variant: 'clause_from',
									variantOf: 'import_statement'
								}
							},
							{
								type: 'SYMBOL',
								name: 'import_require_clause'
							},
							{
								type: 'FIELD',
								name: 'from_clause',
								content: {
									type: 'SYMBOL',
									name: 'string'
								},
								annotations: {
									fieldSource: 'override'
								}
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'import_attribute',
							content: {
								type: 'SYMBOL',
								name: 'import_attribute'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'FIELD',
					name: 'terminator',
					content: {
						type: 'SYMBOL',
						name: '_semicolon'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		import_clause: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'namespace_import',
					annotations: {
						variant: 'namespace_import',
						variantOf: 'import_clause',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'named_imports',
					annotations: {
						variant: 'named_imports',
						variantOf: 'import_clause',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'import_clause_default_import',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'default_import',
						variantOf: 'import_clause'
					}
				}
			]
		},
		_from_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'from'
				},
				{
					type: 'FIELD',
					name: 'source',
					content: {
						type: 'SYMBOL',
						name: 'string'
					}
				}
			]
		},
		namespace_import: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '*'
				},
				{
					type: 'STRING',
					value: 'as'
				},
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: 'identifier'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		named_imports: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '{'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'import_specifiers',
							annotations: {
								symbolSource: 'group-lift'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'STRING',
					value: '}'
				}
			]
		},
		import_specifier: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'import_specifier_name',
					annotations: {
						variant: 'name',
						variantOf: 'import_specifier'
					}
				},
				{
					type: 'SYMBOL',
					name: 'import_specifier_as',
					annotations: {
						variant: 'as',
						variantOf: 'import_specifier'
					}
				}
			]
		},
		import_attribute: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'attribute_kind',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'STRING',
								value: 'with'
							},
							{
								type: 'STRING',
								value: 'assert'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'FIELD',
					name: 'object',
					content: {
						type: 'SYMBOL',
						name: 'object'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		statement: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'export_statement',
					annotations: {
						variant: 'export',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'import_statement',
					annotations: {
						variant: 'import',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'debugger_statement',
					annotations: {
						variant: 'debugger',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'expression_statement',
					annotations: {
						variant: 'expression',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'declaration',
					annotations: {
						variant: 'declaration',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'statement_block',
					annotations: {
						variant: 'block',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'if_statement',
					annotations: {
						variant: 'if',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'switch_statement',
					annotations: {
						variant: 'switch',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'for_statement',
					annotations: {
						variant: 'for',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'for_in_statement',
					annotations: {
						variant: 'for_in',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'while_statement',
					annotations: {
						variant: 'while',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'do_statement',
					annotations: {
						variant: 'do',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'try_statement',
					annotations: {
						variant: 'try',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'with_statement',
					annotations: {
						variant: 'with',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'break_statement',
					annotations: {
						variant: 'break',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'continue_statement',
					annotations: {
						variant: 'continue',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'return_statement',
					annotations: {
						variant: 'return',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'throw_statement',
					annotations: {
						variant: 'throw',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'empty_statement',
					annotations: {
						variant: 'empty',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'labeled_statement',
					annotations: {
						variant: 'labeled',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				}
			]
		},
		expression_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'expression',
					content: {
						type: 'SYMBOL',
						name: '_expressions'
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'FIELD',
					name: 'terminator',
					content: {
						type: 'SYMBOL',
						name: '_semicolon'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		variable_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'var'
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'declarators',
							content: {
								type: 'SYMBOL',
								name: 'variable_declarator'
							},
							annotations: {
								fieldSource: 'override'
							}
						},
						{
							type: 'REPEAT',
							content: {
								type: 'SEQ',
								members: [
									{
										type: 'STRING',
										value: ','
									},
									{
										type: 'FIELD',
										name: 'declarators',
										content: {
											type: 'SYMBOL',
											name: 'variable_declarator'
										},
										annotations: {
											fieldSource: 'override'
										}
									}
								]
							}
						}
					]
				},
				{
					type: 'FIELD',
					name: 'terminator',
					content: {
						type: 'SYMBOL',
						name: '_semicolon'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		lexical_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'kind',
							content: {
								type: 'SYMBOL',
								name: '_kind'
							}
						},
						{
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: '_after_let'
								},
								{
									type: 'BLANK'
								}
							]
						}
					]
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'declarators',
							content: {
								type: 'SYMBOL',
								name: 'variable_declarator'
							},
							annotations: {
								fieldSource: 'override'
							}
						},
						{
							type: 'REPEAT',
							content: {
								type: 'SEQ',
								members: [
									{
										type: 'STRING',
										value: ','
									},
									{
										type: 'FIELD',
										name: 'declarators',
										content: {
											type: 'SYMBOL',
											name: 'variable_declarator'
										},
										annotations: {
											fieldSource: 'override'
										}
									}
								]
							}
						}
					]
				},
				{
					type: 'FIELD',
					name: 'terminator',
					content: {
						type: 'SYMBOL',
						name: '_semicolon'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		using_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'SEQ',
					members: [
						{
							type: 'CHOICE',
							members: [
								{
									type: 'FIELD',
									name: 'await',
									content: {
										type: 'SYMBOL',
										name: '_kw_await'
									},
									annotations: {
										fieldSource: 'override'
									}
								},
								{
									type: 'BLANK'
								}
							]
						},
						{
							type: 'STRING',
							value: 'using'
						}
					]
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'declarators',
							content: {
								type: 'SYMBOL',
								name: 'variable_declarator'
							},
							annotations: {
								fieldSource: 'override'
							}
						},
						{
							type: 'REPEAT',
							content: {
								type: 'SEQ',
								members: [
									{
										type: 'STRING',
										value: ','
									},
									{
										type: 'FIELD',
										name: 'declarators',
										content: {
											type: 'SYMBOL',
											name: 'variable_declarator'
										},
										annotations: {
											fieldSource: 'override'
										}
									}
								]
							}
						}
					]
				},
				{
					type: 'FIELD',
					name: 'terminator',
					content: {
						type: 'SYMBOL',
						name: '_semicolon'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		variable_declarator: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'variable_declarator_plain',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'plain',
						variantOf: 'variable_declarator'
					}
				},
				{
					type: 'PREC',
					content: {
						type: 'SYMBOL',
						name: 'variable_declarator_definite',
						annotations: {
							symbolSource: 'group-lift',
							variant: 'definite',
							variantOf: 'variable_declarator'
						}
					},
					value: 'declaration'
				}
			]
		},
		statement_block: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '{'
					},
					{
						type: 'FIELD',
						name: 'statements',
						content: {
							type: 'REPEAT',
							content: {
								type: 'SYMBOL',
								name: 'statement'
							}
						},
						annotations: {
							fieldSource: 'enriched'
						}
					},
					{
						type: 'STRING',
						value: '}'
					},
					{
						type: 'FIELD',
						name: 'terminator',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'ALIAS',
									content: {
										type: 'SYMBOL',
										name: '_automatic_semicolon'
									},
									named: true,
									value: 'automatic_semicolon'
								},
								{
									type: 'BLANK'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				]
			},
			value: 0
		},
		else_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'else'
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: '_single_statement'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		if_statement: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: 'if'
					},
					{
						type: 'FIELD',
						name: 'condition',
						content: {
							type: 'SYMBOL',
							name: 'parenthesized_expression'
						}
					},
					{
						type: 'FIELD',
						name: 'consequence',
						content: {
							type: 'SYMBOL',
							name: '_if_consequence'
						}
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'alternative',
								content: {
									type: 'SYMBOL',
									name: 'else_clause'
								}
							},
							{
								type: 'BLANK'
							}
						]
					}
				]
			},
			value: 0
		},
		switch_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'switch'
				},
				{
					type: 'FIELD',
					name: 'value',
					content: {
						type: 'SYMBOL',
						name: 'parenthesized_expression'
					}
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'switch_body'
					}
				}
			]
		},
		for_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'for'
				},
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SEQ',
							members: [
								{
									type: 'FIELD',
									name: 'initializer',
									content: {
										type: 'SYMBOL',
										name: '_for_initializer'
									},
									annotations: {
										fieldSource: 'override'
									}
								},
								{
									type: 'STRING',
									value: ';'
								}
							],
							annotations: {
								variantOf: 'for_statement',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SEQ',
							members: [
								{
									type: 'FIELD',
									name: 'initializer',
									content: {
										type: 'SYMBOL',
										name: '_expressions'
									}
								},
								{
									type: 'STRING',
									value: ';'
								}
							],
							annotations: {
								variantOf: 'for_statement',
								definedBy: 'enrich'
							}
						},
						{
							type: 'FIELD',
							name: 'initializer',
							content: {
								type: 'SYMBOL',
								name: 'empty_statement'
							},
							annotations: {
								variantOf: 'for_statement',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'FIELD',
					name: 'condition',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SEQ',
								members: [
									{
										type: 'SYMBOL',
										name: '_expressions'
									},
									{
										type: 'STRING',
										value: ';'
									}
								]
							},
							{
								type: 'SYMBOL',
								name: 'empty_statement'
							}
						]
					}
				},
				{
					type: 'FIELD',
					name: 'increment',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_expressions'
							},
							{
								type: 'BLANK'
							}
						]
					}
				},
				{
					type: 'STRING',
					value: ')'
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: '_single_statement'
					}
				}
			]
		},
		for_in_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'for'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'await',
							content: {
								type: 'SYMBOL',
								name: '_kw_await'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'SYMBOL',
					name: '_for_header'
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: '_single_statement'
					}
				}
			]
		},
		_for_header: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'left',
							content: {
								type: 'CHOICE',
								members: [
									{
										type: 'ALIAS',
										content: {
											type: 'SYMBOL',
											name: '_lhs_expression'
										},
										named: true,
										value: 'lhs_expression',
										annotations: {
											aliasSource: 'visible-group'
										}
									},
									{
										type: 'SYMBOL',
										name: 'parenthesized_expression'
									}
								]
							},
							annotations: {
								variantOf: 'for_in_statement',
								definedBy: 'enrich'
							}
						},
						{
							type: 'FIELD',
							name: 'left',
							content: {
								type: 'SYMBOL',
								name: 'for_declaration'
							},
							annotations: {
								fieldSource: 'override',
								variantOf: 'for_in_statement',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'FIELD',
					name: 'operator',
					content: {
						type: 'SYMBOL',
						name: '__for_header_operator'
					}
				},
				{
					type: 'FIELD',
					name: 'right',
					content: {
						type: 'SYMBOL',
						name: '_expressions'
					}
				},
				{
					type: 'STRING',
					value: ')'
				}
			]
		},
		while_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'while'
				},
				{
					type: 'FIELD',
					name: 'condition',
					content: {
						type: 'SYMBOL',
						name: 'parenthesized_expression'
					}
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: '_single_statement'
					}
				}
			]
		},
		do_statement: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: 'do'
					},
					{
						type: 'FIELD',
						name: 'body',
						content: {
							type: 'SYMBOL',
							name: '_single_statement'
						}
					},
					{
						type: 'STRING',
						value: 'while'
					},
					{
						type: 'FIELD',
						name: 'condition',
						content: {
							type: 'SYMBOL',
							name: 'parenthesized_expression'
						}
					},
					{
						type: 'FIELD',
						name: 'terminator',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: '_semicolon'
								},
								{
									type: 'BLANK'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				]
			},
			value: 0
		},
		try_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'try'
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'statement_block'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'handler',
							content: {
								type: 'SYMBOL',
								name: 'catch_clause'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'finalizer',
							content: {
								type: 'SYMBOL',
								name: 'finally_clause'
							}
						},
						{
							type: 'BLANK'
						}
					]
				}
			]
		},
		with_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'with'
				},
				{
					type: 'FIELD',
					name: 'object',
					content: {
						type: 'SYMBOL',
						name: 'parenthesized_expression'
					}
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: '_single_statement'
					}
				}
			]
		},
		break_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'break'
				},
				{
					type: 'FIELD',
					name: 'label',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'identifier'
							},
							{
								type: 'BLANK'
							}
						]
					}
				},
				{
					type: 'FIELD',
					name: 'terminator',
					content: {
						type: 'SYMBOL',
						name: '_semicolon'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		continue_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'continue'
				},
				{
					type: 'FIELD',
					name: 'label',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'identifier'
							},
							{
								type: 'BLANK'
							}
						]
					}
				},
				{
					type: 'FIELD',
					name: 'terminator',
					content: {
						type: 'SYMBOL',
						name: '_semicolon'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		debugger_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'debugger'
				},
				{
					type: 'FIELD',
					name: 'terminator',
					content: {
						type: 'SYMBOL',
						name: '_semicolon'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		return_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'return'
				},
				{
					type: 'FIELD',
					name: 'expression',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_expressions'
							},
							{
								type: 'BLANK'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'FIELD',
					name: 'terminator',
					content: {
						type: 'SYMBOL',
						name: '_semicolon'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		throw_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'throw'
				},
				{
					type: 'FIELD',
					name: 'expression',
					content: {
						type: 'SYMBOL',
						name: '_expressions'
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'FIELD',
					name: 'terminator',
					content: {
						type: 'SYMBOL',
						name: '_semicolon'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		empty_statement: {
			type: 'STRING',
			value: ';'
		},
		labeled_statement: {
			type: 'PREC_DYNAMIC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'label',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'declare'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'namespace'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'type'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'public'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'private'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'protected'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'override'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'readonly'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'module'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'any'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'number'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'boolean'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'string'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'symbol'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'export'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'object'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'new'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'readonly'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'get'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'set'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'async'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'await'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'static'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'export'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'let'
									},
									named: true,
									value: 'identifier'
								}
							]
						}
					},
					{
						type: 'STRING',
						value: ':'
					},
					{
						type: 'FIELD',
						name: 'body',
						content: {
							type: 'SYMBOL',
							name: '_statement_without_declaration'
						}
					}
				]
			},
			value: -1
		},
		switch_body: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '{'
				},
				{
					type: 'FIELD',
					name: 'cases',
					content: {
						type: 'REPEAT',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'switch_case'
								},
								{
									type: 'SYMBOL',
									name: 'switch_default'
								}
							]
						}
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'STRING',
					value: '}'
				}
			]
		},
		switch_case: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'case'
				},
				{
					type: 'FIELD',
					name: 'value',
					content: {
						type: 'SYMBOL',
						name: '_expressions'
					}
				},
				{
					type: 'STRING',
					value: ':'
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_case_clause_statement'
						}
					}
				}
			]
		},
		switch_default: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'labels',
					content: {
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_default_case_label'
						},
						named: true,
						value: 'default_case_label'
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'STRING',
					value: ':'
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_case_clause_statement'
						}
					}
				}
			]
		},
		catch_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'catch'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'catch_clause_group',
							annotations: {
								symbolSource: 'group-lift'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'statement_block'
					}
				}
			]
		},
		finally_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'finally'
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'statement_block'
					}
				}
			]
		},
		parenthesized_expression: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'parenthesized_expression_typed',
					annotations: {
						variant: 'typed',
						variantOf: 'parenthesized_expression'
					}
				},
				{
					type: 'SYMBOL',
					name: 'parenthesized_expression_sequence',
					annotations: {
						variant: 'sequence',
						variantOf: 'parenthesized_expression'
					}
				}
			]
		},
		_expressions: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'expression',
					annotations: {
						variant: 'expression',
						variantOf: '_expressions',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'sequence_expression',
					annotations: {
						variant: 'sequence_expression',
						variantOf: '_expressions',
						definedBy: 'enrich'
					}
				}
			]
		},
		expression: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'as_expression',
					annotations: {
						variant: 'as',
						variantOf: 'expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'satisfies_expression',
					annotations: {
						variant: 'satisfies',
						variantOf: 'expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'instantiation_expression',
					annotations: {
						variant: 'instantiation',
						variantOf: 'expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'type_assertion',
					annotations: {
						variant: 'type_assertion',
						variantOf: 'expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'primary_expression',
					annotations: {
						variant: 'primary',
						variantOf: 'expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'assignment_expression',
					annotations: {
						variant: 'assignment',
						variantOf: 'expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'augmented_assignment_expression',
					annotations: {
						variant: 'augmented_assignment',
						variantOf: 'expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'await_expression',
					annotations: {
						variant: 'await',
						variantOf: 'expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'unary_expression',
					annotations: {
						variant: 'unary',
						variantOf: 'expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'binary_expression',
					annotations: {
						variant: 'binary',
						variantOf: 'expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'ternary_expression',
					annotations: {
						variant: 'ternary',
						variantOf: 'expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'update_expression',
					annotations: {
						variant: 'update',
						variantOf: 'expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'new_expression',
					annotations: {
						variant: 'new',
						variantOf: 'expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'yield_expression',
					annotations: {
						variant: 'yield',
						variantOf: 'expression',
						definedBy: 'enrich'
					}
				}
			]
		},
		primary_expression: {
			type: 'CHOICE',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'subscript_expression',
							annotations: {
								variant: 'subscript',
								variantOf: 'primary_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'member_expression',
							annotations: {
								variant: 'member',
								variantOf: 'primary_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'parenthesized_expression',
							annotations: {
								variant: 'parenthesized',
								variantOf: 'primary_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: '_identifier',
							annotations: {
								variant: 'identifier',
								variantOf: 'primary_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'declare'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'namespace'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'type'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'public'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'private'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'protected'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'override'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'readonly'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'module'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'any'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'number'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'boolean'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'string'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'symbol'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'export'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'object'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'new'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'readonly'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'get'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'set'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'async'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'await'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'static'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'export'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'let'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'SYMBOL',
							name: 'this',
							annotations: {
								variant: 'this',
								variantOf: 'primary_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'super',
							annotations: {
								variant: 'super',
								variantOf: 'primary_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'number',
							annotations: {
								variant: 'number',
								variantOf: 'primary_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'string',
							annotations: {
								variant: 'string',
								variantOf: 'primary_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'template_string',
							annotations: {
								variant: 'template_string',
								variantOf: 'primary_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'regex',
							annotations: {
								variant: 'regex',
								variantOf: 'primary_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'true',
							annotations: {
								variant: 'true',
								variantOf: 'primary_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'false',
							annotations: {
								variant: 'false',
								variantOf: 'primary_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'null',
							annotations: {
								variant: 'null',
								variantOf: 'primary_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'object',
							annotations: {
								variant: 'object',
								variantOf: 'primary_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'array',
							annotations: {
								variant: 'array',
								variantOf: 'primary_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'function_expression',
							annotations: {
								variant: 'function',
								variantOf: 'primary_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'arrow_function',
							annotations: {
								variant: 'arrow_function',
								variantOf: 'primary_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'generator_function',
							annotations: {
								variant: 'generator_function',
								variantOf: 'primary_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'class',
							annotations: {
								variant: 'class',
								variantOf: 'primary_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'meta_property',
							annotations: {
								variant: 'meta_property',
								variantOf: 'primary_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'call_expression',
							annotations: {
								variant: 'call',
								variantOf: 'primary_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'using'
							},
							named: true,
							value: 'identifier'
						}
					]
				},
				{
					type: 'SYMBOL',
					name: 'non_null_expression',
					annotations: {
						variant: 'non_null',
						variantOf: 'primary_expression',
						definedBy: 'enrich'
					}
				}
			]
		},
		yield_expression: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: 'yield'
					},
					{
						type: 'FIELD',
						name: 'expression',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'yield_expression_delegate',
									annotations: {
										variant: 'delegate',
										variantOf: 'yield_expression'
									}
								},
								{
									type: 'CHOICE',
									members: [
										{
											type: 'SYMBOL',
											name: 'expression'
										},
										{
											type: 'BLANK'
										}
									]
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				]
			},
			value: 0
		},
		object: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '{'
					},
					{
						type: 'FIELD',
						name: 'properties',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SEQ',
									members: [
										{
											type: 'CHOICE',
											members: [
												{
													type: 'RESERVED',
													content: {
														type: 'CHOICE',
														members: [
															{
																type: 'SYMBOL',
																name: 'pair'
															},
															{
																type: 'SYMBOL',
																name: 'spread_element'
															},
															{
																type: 'SYMBOL',
																name: 'method_definition'
															},
															{
																type: 'SYMBOL',
																name: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'declare'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'namespace'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'type'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'public'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'private'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'protected'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'override'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'readonly'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'module'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'any'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'number'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'boolean'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'string'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'symbol'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'object'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'readonly'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'get'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'set'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'async'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'await'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'static'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'let'
																},
																named: true,
																value: 'identifier'
															}
														]
													},
													context_name: 'global'
												},
												{
													type: 'BLANK'
												}
											]
										},
										{
											type: 'REPEAT',
											content: {
												type: 'SEQ',
												members: [
													{
														type: 'STRING',
														value: ','
													},
													{
														type: 'CHOICE',
														members: [
															{
																type: 'RESERVED',
																content: {
																	type: 'CHOICE',
																	members: [
																		{
																			type: 'SYMBOL',
																			name: 'pair'
																		},
																		{
																			type: 'SYMBOL',
																			name: 'spread_element'
																		},
																		{
																			type: 'SYMBOL',
																			name: 'method_definition'
																		},
																		{
																			type: 'SYMBOL',
																			name: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'declare'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'namespace'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'type'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'public'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'private'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'protected'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'override'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'readonly'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'module'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'any'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'number'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'boolean'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'string'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'symbol'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'object'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'readonly'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'get'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'set'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'async'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'await'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'static'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'let'
																			},
																			named: true,
																			value: 'identifier'
																		}
																	]
																},
																context_name: 'global'
															},
															{
																type: 'BLANK'
															}
														]
													}
												]
											}
										}
									]
								},
								{
									type: 'BLANK'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					},
					{
						type: 'STRING',
						value: '}'
					}
				]
			},
			value: 'object'
		},
		object_pattern: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '{'
					},
					{
						type: 'FIELD',
						name: 'properties',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SEQ',
									members: [
										{
											type: 'CHOICE',
											members: [
												{
													type: 'RESERVED',
													content: {
														type: 'CHOICE',
														members: [
															{
																type: 'SYMBOL',
																name: 'pair_pattern'
															},
															{
																type: 'SYMBOL',
																name: 'rest_pattern'
															},
															{
																type: 'SYMBOL',
																name: 'object_assignment_pattern'
															},
															{
																type: 'SYMBOL',
																name: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'declare'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'namespace'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'type'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'public'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'private'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'protected'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'override'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'readonly'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'module'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'any'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'number'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'boolean'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'string'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'symbol'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'object'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'readonly'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'get'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'set'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'async'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'await'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'static'
																},
																named: true,
																value: 'identifier'
															},
															{
																type: 'ALIAS',
																content: {
																	type: 'STRING',
																	value: 'let'
																},
																named: true,
																value: 'identifier'
															}
														]
													},
													context_name: 'global'
												},
												{
													type: 'BLANK'
												}
											]
										},
										{
											type: 'REPEAT',
											content: {
												type: 'SEQ',
												members: [
													{
														type: 'STRING',
														value: ','
													},
													{
														type: 'CHOICE',
														members: [
															{
																type: 'RESERVED',
																content: {
																	type: 'CHOICE',
																	members: [
																		{
																			type: 'SYMBOL',
																			name: 'pair_pattern'
																		},
																		{
																			type: 'SYMBOL',
																			name: 'rest_pattern'
																		},
																		{
																			type: 'SYMBOL',
																			name: 'object_assignment_pattern'
																		},
																		{
																			type: 'SYMBOL',
																			name: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'declare'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'namespace'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'type'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'public'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'private'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'protected'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'override'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'readonly'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'module'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'any'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'number'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'boolean'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'string'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'symbol'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'object'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'readonly'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'get'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'set'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'async'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'await'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'static'
																			},
																			named: true,
																			value: 'identifier'
																		},
																		{
																			type: 'ALIAS',
																			content: {
																				type: 'STRING',
																				value: 'let'
																			},
																			named: true,
																			value: 'identifier'
																		}
																	]
																},
																context_name: 'global'
															},
															{
																type: 'BLANK'
															}
														]
													}
												]
											}
										}
									]
								},
								{
									type: 'BLANK'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					},
					{
						type: 'SEQ',
						members: [
							{
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: '_before_pattern_close'
									},
									{
										type: 'BLANK'
									}
								]
							},
							{
								type: 'STRING',
								value: '}'
							}
						]
					}
				]
			},
			value: 'object'
		},
		assignment_pattern: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'left',
					content: {
						type: 'SYMBOL',
						name: 'pattern'
					}
				},
				{
					type: 'STRING',
					value: '='
				},
				{
					type: 'FIELD',
					name: 'right',
					content: {
						type: 'SYMBOL',
						name: 'expression'
					}
				}
			]
		},
		object_assignment_pattern: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'left',
					content: {
						type: 'RESERVED',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'declare'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'namespace'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'type'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'public'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'private'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'protected'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'override'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'readonly'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'module'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'any'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'number'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'boolean'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'string'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'symbol'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'object'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'readonly'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'get'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'set'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'async'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'await'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'static'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'let'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'SYMBOL',
									name: 'identifier'
								},
								{
									type: 'SYMBOL',
									name: '_destructuring_pattern'
								}
							]
						},
						context_name: 'global'
					}
				},
				{
					type: 'STRING',
					value: '='
				},
				{
					type: 'FIELD',
					name: 'right',
					content: {
						type: 'SYMBOL',
						name: 'expression'
					}
				}
			]
		},
		array: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '['
				},
				{
					type: 'FIELD',
					name: 'elements',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SEQ',
								members: [
									{
										type: 'CHOICE',
										members: [
											{
												type: 'CHOICE',
												members: [
													{
														type: 'SYMBOL',
														name: 'expression'
													},
													{
														type: 'SYMBOL',
														name: 'spread_element'
													}
												]
											},
											{
												type: 'BLANK'
											}
										]
									},
									{
										type: 'REPEAT',
										content: {
											type: 'SEQ',
											members: [
												{
													type: 'STRING',
													value: ','
												},
												{
													type: 'CHOICE',
													members: [
														{
															type: 'CHOICE',
															members: [
																{
																	type: 'SYMBOL',
																	name: 'expression'
																},
																{
																	type: 'SYMBOL',
																	name: 'spread_element'
																}
															]
														},
														{
															type: 'BLANK'
														}
													]
												}
											]
										}
									}
								]
							},
							{
								type: 'BLANK'
							}
						]
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'STRING',
					value: ']'
				}
			]
		},
		array_pattern: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '['
				},
				{
					type: 'FIELD',
					name: 'elements',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SEQ',
								members: [
									{
										type: 'CHOICE',
										members: [
											{
												type: 'CHOICE',
												members: [
													{
														type: 'SYMBOL',
														name: 'pattern'
													},
													{
														type: 'SYMBOL',
														name: 'assignment_pattern'
													}
												]
											},
											{
												type: 'BLANK'
											}
										]
									},
									{
										type: 'REPEAT',
										content: {
											type: 'SEQ',
											members: [
												{
													type: 'STRING',
													value: ','
												},
												{
													type: 'CHOICE',
													members: [
														{
															type: 'CHOICE',
															members: [
																{
																	type: 'SYMBOL',
																	name: 'pattern'
																},
																{
																	type: 'SYMBOL',
																	name: 'assignment_pattern'
																}
															]
														},
														{
															type: 'BLANK'
														}
													]
												}
											]
										}
									}
								]
							},
							{
								type: 'BLANK'
							}
						]
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'STRING',
					value: ']'
				}
			]
		},
		_jsx_element: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'jsx_element',
					annotations: {
						variant: 'jsx_element',
						variantOf: '_jsx_element',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'jsx_self_closing_element',
					annotations: {
						variant: 'jsx_self_closing_element',
						variantOf: '_jsx_element',
						definedBy: 'enrich'
					}
				}
			]
		},
		jsx_element: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'open_tag',
					content: {
						type: 'SYMBOL',
						name: 'jsx_opening_element'
					}
				},
				{
					type: 'FIELD',
					name: 'children',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_jsx_child'
						}
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'FIELD',
					name: 'close_tag',
					content: {
						type: 'SYMBOL',
						name: 'jsx_closing_element'
					}
				}
			]
		},
		html_character_reference: {
			type: 'PATTERN',
			value: '&(#([xX][0-9a-fA-F]{1,6}|[0-9]{1,5})|[A-Za-z]{1,30});'
		},
		jsx_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '{'
				},
				{
					type: 'FIELD',
					name: 'expression',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: 'expression'
									},
									{
										type: 'SYMBOL',
										name: 'sequence_expression'
									},
									{
										type: 'SYMBOL',
										name: 'spread_element'
									}
								]
							},
							{
								type: 'BLANK'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'STRING',
					value: '}'
				}
			]
		},
		_jsx_child: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'jsx_text',
					annotations: {
						variant: 'jsx_text',
						variantOf: '_jsx_child',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'html_character_reference',
					annotations: {
						variant: 'html_character_reference',
						variantOf: '_jsx_child',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: '_jsx_element',
					annotations: {
						variant: 'jsx_element',
						variantOf: '_jsx_child',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'jsx_expression',
					annotations: {
						variant: 'jsx_expression',
						variantOf: '_jsx_child',
						definedBy: 'enrich'
					}
				}
			]
		},
		jsx_opening_element: {
			type: 'PREC_DYNAMIC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'SYMBOL',
						name: '_jsx_start_opening_element'
					},
					{
						type: 'STRING',
						value: '>'
					}
				]
			},
			value: -1
		},
		jsx_identifier: {
			type: 'PATTERN',
			value: '[a-zA-Z_$][a-zA-Z\\d_$]*-[a-zA-Z\\d_$\\-]*'
		},
		_jsx_identifier: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'jsx_identifier',
					annotations: {
						variant: 'jsx_identifier',
						variantOf: '_jsx_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'identifier',
					annotations: {
						variant: 'identifier',
						variantOf: '_jsx_identifier',
						definedBy: 'enrich'
					}
				}
			]
		},
		nested_identifier: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'object',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'identifier'
								},
								{
									type: 'SYMBOL',
									name: 'nested_identifier'
								}
							]
						}
					},
					{
						type: 'STRING',
						value: '.'
					},
					{
						type: 'FIELD',
						name: 'property',
						content: {
							type: 'SYMBOL',
							name: 'identifier'
						}
					}
				]
			},
			value: 'member'
		},
		jsx_namespace_name: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'namespace',
					content: {
						type: 'SYMBOL',
						name: '_jsx_identifier'
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'STRING',
					value: ':'
				},
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: '_jsx_identifier'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		_jsx_element_name: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: '_jsx_identifier',
					annotations: {
						variant: 'jsx_identifier',
						variantOf: '_jsx_element_name',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'nested_identifier',
					annotations: {
						variant: 'nested_identifier',
						variantOf: '_jsx_element_name',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'jsx_namespace_name',
					annotations: {
						variant: 'jsx_namespace_name',
						variantOf: '_jsx_element_name',
						definedBy: 'enrich'
					}
				}
			]
		},
		jsx_closing_element: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '</'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'name',
							content: {
								type: 'SYMBOL',
								name: '_jsx_element_name'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'STRING',
					value: '>'
				}
			]
		},
		jsx_self_closing_element: {
			type: 'PREC_DYNAMIC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'SYMBOL',
						name: '_jsx_start_opening_element'
					},
					{
						type: 'STRING',
						value: '/>'
					}
				]
			},
			value: -1
		},
		_jsx_attribute: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'jsx_attribute',
					annotations: {
						variant: 'jsx_attribute',
						variantOf: '_jsx_attribute',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'jsx_expression',
					annotations: {
						variant: 'jsx_expression',
						variantOf: '_jsx_attribute',
						definedBy: 'enrich'
					}
				}
			]
		},
		_jsx_attribute_name: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'jsx_identifier',
					annotations: {
						variant: 'jsx_identifier',
						variantOf: '_jsx_attribute_name',
						definedBy: 'enrich'
					}
				},
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: 'identifier',
						annotations: {
							variant: 'identifier',
							variantOf: '_jsx_attribute_name',
							definedBy: 'enrich'
						}
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'SYMBOL',
					name: 'jsx_namespace_name',
					annotations: {
						variant: 'jsx_namespace_name',
						variantOf: '_jsx_attribute_name',
						definedBy: 'enrich'
					}
				}
			]
		},
		jsx_attribute: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: '_jsx_attribute_name'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_jsx_attribute_optional1',
							annotations: {
								symbolSource: 'group-lift'
							}
						},
						{
							type: 'BLANK'
						}
					]
				}
			]
		},
		_jsx_string: {
			type: 'CHOICE',
			members: [
				{
					type: 'SEQ',
					members: [
						{
							type: 'STRING',
							value: '"'
						},
						{
							type: 'FIELD',
							name: 'elements',
							content: {
								type: 'REPEAT',
								content: {
									type: 'CHOICE',
									members: [
										{
											type: 'SYMBOL',
											name: 'unescaped_double_jsx_string_fragment'
										},
										{
											type: 'SYMBOL',
											name: 'html_character_reference'
										}
									]
								}
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'STRING',
							value: '"'
						}
					],
					annotations: {
						variantOf: '_jsx_string',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'STRING',
							value: "'"
						},
						{
							type: 'FIELD',
							name: 'elements',
							content: {
								type: 'REPEAT',
								content: {
									type: 'CHOICE',
									members: [
										{
											type: 'SYMBOL',
											name: 'unescaped_single_jsx_string_fragment'
										},
										{
											type: 'SYMBOL',
											name: 'html_character_reference'
										}
									]
								}
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'STRING',
							value: "'"
						}
					],
					annotations: {
						variantOf: '_jsx_string',
						definedBy: 'enrich'
					}
				}
			]
		},
		unescaped_double_jsx_string_fragment: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'PREC',
				content: {
					type: 'PATTERN',
					value: '([^"&]|&[^#A-Za-z])+'
				},
				value: 1
			}
		},
		unescaped_single_jsx_string_fragment: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'PREC',
				content: {
					type: 'PATTERN',
					value: "([^'&]|&[^#A-Za-z])+"
				},
				value: 1
			}
		},
		_jsx_attribute_value: {
			type: 'CHOICE',
			members: [
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_jsx_string',
						annotations: {
							variant: 'jsx_string',
							variantOf: '_jsx_attribute_value',
							definedBy: 'enrich'
						}
					},
					named: true,
					value: 'jsx_string'
				},
				{
					type: 'SYMBOL',
					name: 'jsx_expression',
					annotations: {
						variant: 'jsx_expression',
						variantOf: '_jsx_attribute_value',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: '_jsx_element',
					annotations: {
						variant: 'jsx_element',
						variantOf: '_jsx_attribute_value',
						definedBy: 'enrich'
					}
				}
			]
		},
		class: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'REPEAT',
						content: {
							type: 'FIELD',
							name: 'decorator',
							content: {
								type: 'SYMBOL',
								name: 'decorator'
							}
						}
					},
					{
						type: 'STRING',
						value: 'class'
					},
					{
						type: 'FIELD',
						name: 'name',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: '_type_identifier'
								},
								{
									type: 'BLANK'
								}
							]
						}
					},
					{
						type: 'FIELD',
						name: 'type_parameters',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'type_parameters'
								},
								{
									type: 'BLANK'
								}
							]
						}
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'heritage',
								content: {
									type: 'SYMBOL',
									name: 'class_heritage'
								},
								annotations: {
									fieldSource: 'override'
								}
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'FIELD',
						name: 'body',
						content: {
							type: 'SYMBOL',
							name: 'class_body'
						}
					}
				]
			},
			value: 'literal'
		},
		class_declaration: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'REPEAT',
						content: {
							type: 'FIELD',
							name: 'decorator',
							content: {
								type: 'SYMBOL',
								name: 'decorator'
							}
						}
					},
					{
						type: 'STRING',
						value: 'class'
					},
					{
						type: 'FIELD',
						name: 'name',
						content: {
							type: 'SYMBOL',
							name: '_type_identifier'
						}
					},
					{
						type: 'FIELD',
						name: 'type_parameters',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'type_parameters'
								},
								{
									type: 'BLANK'
								}
							]
						}
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'heritage',
								content: {
									type: 'SYMBOL',
									name: 'class_heritage'
								},
								annotations: {
									fieldSource: 'override'
								}
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'FIELD',
						name: 'body',
						content: {
							type: 'SYMBOL',
							name: 'class_body'
						}
					},
					{
						type: 'FIELD',
						name: 'terminator',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'ALIAS',
									content: {
										type: 'SYMBOL',
										name: '_automatic_semicolon'
									},
									named: true,
									value: 'automatic_semicolon'
								},
								{
									type: 'BLANK'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				]
			},
			value: 'declaration'
		},
		class_heritage: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'class_heritage_extends_clause',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'extends_clause',
						variantOf: 'class_heritage'
					}
				},
				{
					type: 'SYMBOL',
					name: 'implements_clause',
					annotations: {
						variant: 'implements_clause',
						variantOf: 'class_heritage',
						definedBy: 'enrich'
					}
				}
			]
		},
		function_expression: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'async',
								content: {
									type: 'SYMBOL',
									name: '_kw_async'
								},
								annotations: {
									fieldSource: 'enriched'
								}
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'STRING',
						value: 'function'
					},
					{
						type: 'FIELD',
						name: 'name',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'identifier'
								},
								{
									type: 'BLANK'
								}
							]
						}
					},
					{
						type: 'SYMBOL',
						name: '_call_signature'
					},
					{
						type: 'FIELD',
						name: 'body',
						content: {
							type: 'SYMBOL',
							name: 'statement_block'
						}
					}
				]
			},
			value: 'literal'
		},
		function_declaration: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'async',
								content: {
									type: 'SYMBOL',
									name: '_kw_async'
								},
								annotations: {
									fieldSource: 'enriched'
								}
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'STRING',
						value: 'function'
					},
					{
						type: 'FIELD',
						name: 'name',
						content: {
							type: 'SYMBOL',
							name: 'identifier'
						}
					},
					{
						type: 'SYMBOL',
						name: '_call_signature'
					},
					{
						type: 'FIELD',
						name: 'body',
						content: {
							type: 'SYMBOL',
							name: 'statement_block'
						}
					},
					{
						type: 'FIELD',
						name: 'terminator',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'ALIAS',
									content: {
										type: 'SYMBOL',
										name: '_automatic_semicolon'
									},
									named: true,
									value: 'automatic_semicolon'
								},
								{
									type: 'BLANK'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				]
			},
			value: 'declaration'
		},
		generator_function: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'async',
								content: {
									type: 'SYMBOL',
									name: '_kw_async'
								},
								annotations: {
									fieldSource: 'enriched'
								}
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'STRING',
						value: 'function'
					},
					{
						type: 'STRING',
						value: '*'
					},
					{
						type: 'FIELD',
						name: 'name',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'identifier'
								},
								{
									type: 'BLANK'
								}
							]
						}
					},
					{
						type: 'SYMBOL',
						name: '_call_signature'
					},
					{
						type: 'FIELD',
						name: 'body',
						content: {
							type: 'SYMBOL',
							name: 'statement_block'
						}
					}
				]
			},
			value: 'literal'
		},
		generator_function_declaration: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'async',
								content: {
									type: 'SYMBOL',
									name: '_kw_async'
								},
								annotations: {
									fieldSource: 'enriched'
								}
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'STRING',
						value: 'function'
					},
					{
						type: 'STRING',
						value: '*'
					},
					{
						type: 'FIELD',
						name: 'name',
						content: {
							type: 'SYMBOL',
							name: 'identifier'
						}
					},
					{
						type: 'SYMBOL',
						name: '_call_signature'
					},
					{
						type: 'FIELD',
						name: 'body',
						content: {
							type: 'SYMBOL',
							name: 'statement_block'
						}
					},
					{
						type: 'FIELD',
						name: 'terminator',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'ALIAS',
									content: {
										type: 'SYMBOL',
										name: '_automatic_semicolon'
									},
									named: true,
									value: 'automatic_semicolon'
								},
								{
									type: 'BLANK'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				]
			},
			value: 'declaration'
		},
		arrow_function: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'async',
							content: {
								type: 'SYMBOL',
								name: '_kw_async'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'arrow_function_parameter',
							annotations: {
								variant: 'parameter',
								variantOf: 'arrow_function'
							}
						},
						{
							type: 'SYMBOL',
							name: 'call_signature',
							annotations: {
								variant: 'call_signature',
								variantOf: 'arrow_function',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'STRING',
					value: '=>'
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'expression'
							},
							{
								type: 'SYMBOL',
								name: 'statement_block'
							}
						]
					}
				}
			]
		},
		_call_signature: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'type_parameters',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'type_parameters'
							},
							{
								type: 'BLANK'
							}
						]
					}
				},
				{
					type: 'FIELD',
					name: 'parameters',
					content: {
						type: 'SYMBOL',
						name: 'formal_parameters'
					}
				},
				{
					type: 'FIELD',
					name: 'return_type',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: 'type_annotation'
									},
									{
										type: 'SYMBOL',
										name: 'asserts_annotation'
									},
									{
										type: 'SYMBOL',
										name: 'type_predicate_annotation'
									}
								]
							},
							{
								type: 'BLANK'
							}
						]
					}
				}
			]
		},
		_formal_parameter: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'required_parameter',
					annotations: {
						variant: 'required',
						variantOf: '_formal_parameter',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'optional_parameter',
					annotations: {
						variant: 'optional',
						variantOf: '_formal_parameter',
						definedBy: 'enrich'
					}
				}
			]
		},
		optional_chain: {
			type: 'STRING',
			value: '?.'
		},
		call_expression: {
			type: 'CHOICE',
			members: [
				{
					type: 'PREC',
					content: {
						type: 'SYMBOL',
						name: 'call_expression_call',
						annotations: {
							symbolSource: 'group-lift',
							variant: 'call',
							variantOf: 'call_expression'
						}
					},
					value: 'call'
				},
				{
					type: 'PREC',
					content: {
						type: 'SYMBOL',
						name: 'call_expression_template_call',
						annotations: {
							symbolSource: 'group-lift',
							variant: 'template_call',
							variantOf: 'call_expression'
						}
					},
					value: 'template_call'
				},
				{
					type: 'PREC',
					content: {
						type: 'SYMBOL',
						name: 'call_expression_member',
						annotations: {
							symbolSource: 'group-lift',
							variant: 'member',
							variantOf: 'call_expression'
						}
					},
					value: 'member'
				}
			]
		},
		new_expression: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: 'new'
					},
					{
						type: 'FIELD',
						name: 'constructor',
						content: {
							type: 'SYMBOL',
							name: 'primary_expression'
						}
					},
					{
						type: 'FIELD',
						name: 'type_arguments',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'type_arguments'
								},
								{
									type: 'BLANK'
								}
							]
						}
					},
					{
						type: 'FIELD',
						name: 'arguments',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'arguments'
								},
								{
									type: 'BLANK'
								}
							]
						}
					}
				]
			},
			value: 'new'
		},
		await_expression: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: 'await'
					},
					{
						type: 'FIELD',
						name: 'expression',
						content: {
							type: 'SYMBOL',
							name: 'expression'
						},
						annotations: {
							fieldSource: 'enriched'
						}
					}
				]
			},
			value: 'unary_void'
		},
		member_expression: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'object',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'expression'
								},
								{
									type: 'SYMBOL',
									name: 'primary_expression'
								},
								{
									type: 'SYMBOL',
									name: 'import'
								}
							]
						}
					},
					{
						type: 'FIELD',
						name: 'operator',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'STRING',
									value: '.'
								},
								{
									type: 'FIELD',
									name: 'operator',
									content: {
										type: 'SYMBOL',
										name: 'optional_chain'
									},
									annotations: {
										fieldSource: 'override'
									}
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					},
					{
						type: 'FIELD',
						name: 'property',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'private_property_identifier'
								},
								{
									type: 'RESERVED',
									content: {
										type: 'CHOICE',
										members: [
											{
												type: 'SYMBOL',
												name: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'break'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'case'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'catch'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'class'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'const'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'continue'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'debugger'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'default'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'delete'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'do'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'else'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'export'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'extends'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'false'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'finally'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'for'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'function'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'if'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'import'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'in'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'instanceof'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'new'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'null'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'return'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'super'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'switch'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'this'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'throw'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'true'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'try'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'typeof'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'var'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'void'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'while'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'with'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'get'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'set'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'async'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'await'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'static'
												},
												named: true,
												value: 'identifier'
											},
											{
												type: 'ALIAS',
												content: {
													type: 'STRING',
													value: 'let'
												},
												named: true,
												value: 'identifier'
											}
										]
									},
									context_name: 'properties'
								}
							]
						}
					}
				]
			},
			value: 'member'
		},
		subscript_expression: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'object',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'expression'
								},
								{
									type: 'SYMBOL',
									name: 'primary_expression'
								}
							]
						}
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'optional_chain',
								content: {
									type: 'SYMBOL',
									name: 'optional_chain'
								}
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'STRING',
						value: '['
					},
					{
						type: 'FIELD',
						name: 'index',
						content: {
							type: 'SYMBOL',
							name: '_expressions'
						}
					},
					{
						type: 'STRING',
						value: ']'
					}
				]
			},
			value: 'member'
		},
		_lhs_expression: {
			type: 'CHOICE',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'member_expression',
							annotations: {
								variant: 'member_expression',
								variantOf: '_lhs_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'subscript_expression',
							annotations: {
								variant: 'subscript_expression',
								variantOf: '_lhs_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: '_identifier',
							annotations: {
								variant: 'identifier',
								variantOf: '_lhs_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'declare'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'namespace'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'type'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'public'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'private'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'protected'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'override'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'readonly'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'module'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'any'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'number'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'boolean'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'string'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'symbol'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'export'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'object'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'new'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'readonly'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'get'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'set'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'async'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'await'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'static'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'export'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'let'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'SYMBOL',
							name: '_destructuring_pattern',
							annotations: {
								variant: 'destructuring_pattern',
								variantOf: '_lhs_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'using'
							},
							named: true,
							value: 'identifier'
						}
					]
				},
				{
					type: 'SYMBOL',
					name: 'non_null_expression',
					annotations: {
						variant: 'non_null_expression',
						variantOf: '_lhs_expression',
						definedBy: 'enrich'
					}
				}
			]
		},
		assignment_expression: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'left',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'parenthesized_expression'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'SYMBOL',
										name: '_lhs_expression'
									},
									named: true,
									value: 'lhs_expression'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					},
					{
						type: 'STRING',
						value: '='
					},
					{
						type: 'FIELD',
						name: 'right',
						content: {
							type: 'SYMBOL',
							name: 'expression'
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				]
			},
			value: 'assign'
		},
		_augmented_assignment_lhs: {
			type: 'CHOICE',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'member_expression',
							annotations: {
								variant: 'member',
								variantOf: '_augmented_assignment_lhs',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'subscript_expression',
							annotations: {
								variant: 'subscript',
								variantOf: '_augmented_assignment_lhs',
								definedBy: 'enrich'
							}
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'declare'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'namespace'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'type'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'public'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'private'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'protected'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'override'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'readonly'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'module'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'any'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'number'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'boolean'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'string'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'symbol'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'export'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'object'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'new'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'readonly'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'get'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'set'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'async'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'await'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'static'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'export'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: 'let'
							},
							named: true,
							value: 'identifier'
						},
						{
							type: 'SYMBOL',
							name: 'identifier',
							annotations: {
								variant: 'identifier',
								variantOf: '_augmented_assignment_lhs',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'parenthesized_expression',
							annotations: {
								variant: 'parenthesized',
								variantOf: '_augmented_assignment_lhs',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'SYMBOL',
					name: 'non_null_expression',
					annotations: {
						variant: 'non_null',
						variantOf: '_augmented_assignment_lhs',
						definedBy: 'enrich'
					}
				}
			]
		},
		augmented_assignment_expression: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'left',
						content: {
							type: 'SYMBOL',
							name: '_augmented_assignment_lhs'
						}
					},
					{
						type: 'FIELD',
						name: 'operator',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'STRING',
									value: '+='
								},
								{
									type: 'STRING',
									value: '-='
								},
								{
									type: 'STRING',
									value: '*='
								},
								{
									type: 'STRING',
									value: '/='
								},
								{
									type: 'STRING',
									value: '%='
								},
								{
									type: 'STRING',
									value: '^='
								},
								{
									type: 'STRING',
									value: '&='
								},
								{
									type: 'STRING',
									value: '|='
								},
								{
									type: 'STRING',
									value: '>>='
								},
								{
									type: 'STRING',
									value: '>>>='
								},
								{
									type: 'STRING',
									value: '<<='
								},
								{
									type: 'STRING',
									value: '**='
								},
								{
									type: 'STRING',
									value: '&&='
								},
								{
									type: 'STRING',
									value: '||='
								},
								{
									type: 'STRING',
									value: '??='
								}
							]
						}
					},
					{
						type: 'FIELD',
						name: 'right',
						content: {
							type: 'SYMBOL',
							name: 'expression'
						}
					}
				]
			},
			value: 'assign'
		},
		_initializer: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '='
				},
				{
					type: 'FIELD',
					name: 'value',
					content: {
						type: 'SYMBOL',
						name: 'expression'
					}
				}
			]
		},
		_destructuring_pattern: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'object_pattern',
					annotations: {
						variant: 'object',
						variantOf: '_destructuring_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'array_pattern',
					annotations: {
						variant: 'array',
						variantOf: '_destructuring_pattern',
						definedBy: 'enrich'
					}
				}
			]
		},
		spread_element: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '...'
				},
				{
					type: 'FIELD',
					name: 'expression',
					content: {
						type: 'SYMBOL',
						name: 'expression'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		ternary_expression: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'condition',
						content: {
							type: 'SYMBOL',
							name: 'expression'
						}
					},
					{
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_ternary_qmark'
						},
						named: false,
						value: '?'
					},
					{
						type: 'FIELD',
						name: 'consequence',
						content: {
							type: 'SYMBOL',
							name: 'expression'
						}
					},
					{
						type: 'STRING',
						value: ':'
					},
					{
						type: 'FIELD',
						name: 'alternative',
						content: {
							type: 'SYMBOL',
							name: 'expression'
						}
					}
				]
			},
			value: 'ternary'
		},
		binary_expression: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'binary_expression_default',
					annotations: {
						variant: '',
						variantOf: 'binary_expression',
						default: true
					}
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SYMBOL',
						name: 'binary_expression_in',
						annotations: {
							symbolSource: 'group-lift',
							variant: 'in',
							variantOf: 'binary_expression'
						}
					},
					value: 'binary_relation'
				}
			]
		},
		unary_expression: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'operator',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'STRING',
									value: '!'
								},
								{
									type: 'STRING',
									value: '~'
								},
								{
									type: 'STRING',
									value: '-'
								},
								{
									type: 'STRING',
									value: '+'
								},
								{
									type: 'STRING',
									value: 'typeof'
								},
								{
									type: 'STRING',
									value: 'void'
								},
								{
									type: 'STRING',
									value: 'delete'
								}
							]
						}
					},
					{
						type: 'FIELD',
						name: 'argument',
						content: {
							type: 'SYMBOL',
							name: 'expression'
						}
					}
				]
			},
			value: 'unary_void'
		},
		update_expression: {
			type: 'PREC_LEFT',
			content: {
				type: 'CHOICE',
				members: [
					{
						type: 'SYMBOL',
						name: 'update_expression_postfix',
						annotations: {
							symbolSource: 'group-lift',
							variant: 'postfix',
							variantOf: 'update_expression',
							default: true
						}
					},
					{
						type: 'SYMBOL',
						name: 'update_expression_prefix',
						annotations: {
							symbolSource: 'group-lift',
							variant: 'prefix',
							variantOf: 'update_expression'
						}
					}
				]
			},
			value: 0
		},
		sequence_expression: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'expression',
						content: {
							type: 'SYMBOL',
							name: 'expression'
						},
						annotations: {
							fieldSource: 'enriched'
						}
					},
					{
						type: 'REPEAT',
						content: {
							type: 'SEQ',
							members: [
								{
									type: 'STRING',
									value: ','
								},
								{
									type: 'FIELD',
									name: 'expression',
									content: {
										type: 'SYMBOL',
										name: 'expression'
									},
									annotations: {
										fieldSource: 'enriched'
									}
								}
							]
						}
					}
				]
			},
			value: 0
		},
		string: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'string_double',
					annotations: {
						variant: 'double',
						variantOf: 'string'
					}
				},
				{
					type: 'SYMBOL',
					name: 'string_single',
					annotations: {
						variant: 'single',
						variantOf: 'string'
					}
				}
			]
		},
		unescaped_double_string_fragment: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'PREC',
				content: {
					type: 'PATTERN',
					value: '[^"\\\\\\r\\n]+'
				},
				value: 1
			}
		},
		unescaped_single_string_fragment: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'PREC',
				content: {
					type: 'PATTERN',
					value: "[^'\\\\\\r\\n]+"
				},
				value: 1
			}
		},
		escape_sequence: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '\\'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'PATTERN',
								value: '[^xu0-7]'
							},
							{
								type: 'PATTERN',
								value: '[0-7]{1,3}'
							},
							{
								type: 'PATTERN',
								value: 'x[0-9a-fA-F]{2}'
							},
							{
								type: 'PATTERN',
								value: 'u[0-9a-fA-F]{4}'
							},
							{
								type: 'PATTERN',
								value: 'u\\{[0-9a-fA-F]+\\}'
							},
							{
								type: 'PATTERN',
								value: '[\\r?][\\n\\u2028\\u2029]'
							}
						]
					}
				]
			}
		},
		comment: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'comment_line',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'line',
						variantOf: 'comment',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'comment_block',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'block',
						variantOf: 'comment'
					}
				}
			]
		},
		template_string: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '`'
				},
				{
					type: 'FIELD',
					name: 'elements',
					content: {
						type: 'REPEAT',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'ALIAS',
									content: {
										type: 'SYMBOL',
										name: '_template_chars'
									},
									named: true,
									value: 'string_fragment'
								},
								{
									type: 'SYMBOL',
									name: 'escape_sequence'
								},
								{
									type: 'SYMBOL',
									name: 'template_substitution'
								}
							]
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'STRING',
					value: '`'
				}
			]
		},
		template_substitution: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '${'
				},
				{
					type: 'FIELD',
					name: 'expression',
					content: {
						type: 'SYMBOL',
						name: '_expressions'
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'STRING',
					value: '}'
				}
			]
		},
		regex: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '/'
				},
				{
					type: 'FIELD',
					name: 'pattern',
					content: {
						type: 'SYMBOL',
						name: 'regex_pattern'
					}
				},
				{
					type: 'IMMEDIATE_TOKEN',
					content: {
						type: 'PREC',
						content: {
							type: 'STRING',
							value: '/'
						},
						value: 1
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'flags',
							content: {
								type: 'SYMBOL',
								name: 'regex_flags'
							}
						},
						{
							type: 'BLANK'
						}
					]
				}
			]
		},
		regex_pattern: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'PREC',
				content: {
					type: 'REPEAT1',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SEQ',
								members: [
									{
										type: 'STRING',
										value: '['
									},
									{
										type: 'REPEAT',
										content: {
											type: 'CHOICE',
											members: [
												{
													type: 'SEQ',
													members: [
														{
															type: 'STRING',
															value: '\\'
														},
														{
															type: 'PATTERN',
															value: '.'
														}
													]
												},
												{
													type: 'PATTERN',
													value: '[^\\]\\n\\\\]'
												}
											]
										}
									},
									{
										type: 'STRING',
										value: ']'
									}
								]
							},
							{
								type: 'SEQ',
								members: [
									{
										type: 'STRING',
										value: '\\'
									},
									{
										type: 'PATTERN',
										value: '.'
									}
								]
							},
							{
								type: 'PATTERN',
								value: '[^/\\\\\\[\\n]'
							}
						]
					}
				},
				value: -1
			}
		},
		regex_flags: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'PATTERN',
				value: '[a-z]+'
			}
		},
		number: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'number_hex',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'hex',
						variantOf: 'number'
					}
				},
				{
					type: 'SYMBOL',
					name: 'number_float_point',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'float_point',
						variantOf: 'number'
					}
				},
				{
					type: 'SYMBOL',
					name: 'number_float_leading_point',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'float_leading_point',
						variantOf: 'number'
					}
				},
				{
					type: 'SYMBOL',
					name: 'number_float_scientific',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'float_scientific',
						variantOf: 'number'
					}
				},
				{
					type: 'SYMBOL',
					name: 'number_legacy_octal',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'legacy_octal',
						variantOf: 'number'
					}
				},
				{
					type: 'SYMBOL',
					name: 'number_decimal',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'decimal',
						variantOf: 'number',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'number_binary',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'binary',
						variantOf: 'number'
					}
				},
				{
					type: 'SYMBOL',
					name: 'number_octal',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'octal',
						variantOf: 'number'
					}
				},
				{
					type: 'SYMBOL',
					name: 'number_bigint',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'bigint',
						variantOf: 'number'
					}
				}
			]
		},
		_identifier: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'undefined',
					annotations: {
						variant: 'undefined',
						variantOf: '_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'identifier',
					annotations: {
						variant: 'identifier',
						variantOf: '_identifier',
						definedBy: 'enrich'
					}
				}
			]
		},
		identifier: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'PATTERN',
						value:
							'[^\\x00-\\x1F\\s\\p{Zs}0-9:;`"\'@#.,|^&<=>+\\-*/\\\\%?!~()\\[\\]{}\\uFEFF\\u2060\\u200B\\u2028\\u2029]|\\\\u[0-9a-fA-F]{4}|\\\\u\\{[0-9a-fA-F]+\\}'
					},
					{
						type: 'REPEAT',
						content: {
							type: 'PATTERN',
							value:
								'[^\\x00-\\x1F\\s\\p{Zs}:;`"\'@#.,|^&<=>+\\-*/\\\\%?!~()\\[\\]{}\\uFEFF\\u2060\\u200B\\u2028\\u2029]|\\\\u[0-9a-fA-F]{4}|\\\\u\\{[0-9a-fA-F]+\\}'
						}
					}
				]
			}
		},
		private_property_identifier: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '#'
					},
					{
						type: 'PATTERN',
						value:
							'[^\\x00-\\x1F\\s\\p{Zs}0-9:;`"\'@#.,|^&<=>+\\-*/\\\\%?!~()\\[\\]{}\\uFEFF\\u2060\\u200B\\u2028\\u2029]|\\\\u[0-9a-fA-F]{4}|\\\\u\\{[0-9a-fA-F]+\\}'
					},
					{
						type: 'REPEAT',
						content: {
							type: 'PATTERN',
							value:
								'[^\\x00-\\x1F\\s\\p{Zs}:;`"\'@#.,|^&<=>+\\-*/\\\\%?!~()\\[\\]{}\\uFEFF\\u2060\\u200B\\u2028\\u2029]|\\\\u[0-9a-fA-F]{4}|\\\\u\\{[0-9a-fA-F]+\\}'
						}
					}
				]
			}
		},
		meta_property: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'meta_property_new_target',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'new_target',
						variantOf: 'meta_property'
					}
				},
				{
					type: 'SYMBOL',
					name: 'meta_property_import_meta',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'import_meta',
						variantOf: 'meta_property'
					}
				}
			]
		},
		this: {
			type: 'STRING',
			value: 'this'
		},
		super: {
			type: 'STRING',
			value: 'super'
		},
		true: {
			type: 'STRING',
			value: 'true'
		},
		false: {
			type: 'STRING',
			value: 'false'
		},
		null: {
			type: 'STRING',
			value: 'null'
		},
		undefined: {
			type: 'STRING',
			value: 'undefined'
		},
		arguments: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'FIELD',
					name: 'elements',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SEQ',
								members: [
									{
										type: 'CHOICE',
										members: [
											{
												type: 'CHOICE',
												members: [
													{
														type: 'SYMBOL',
														name: 'expression'
													},
													{
														type: 'SYMBOL',
														name: 'spread_element'
													}
												]
											},
											{
												type: 'BLANK'
											}
										]
									},
									{
										type: 'REPEAT',
										content: {
											type: 'SEQ',
											members: [
												{
													type: 'STRING',
													value: ','
												},
												{
													type: 'CHOICE',
													members: [
														{
															type: 'CHOICE',
															members: [
																{
																	type: 'SYMBOL',
																	name: 'expression'
																},
																{
																	type: 'SYMBOL',
																	name: 'spread_element'
																}
															]
														},
														{
															type: 'BLANK'
														}
													]
												}
											]
										}
									}
								]
							},
							{
								type: 'BLANK'
							}
						]
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'STRING',
					value: ')'
				}
			]
		},
		decorator: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '@'
				},
				{
					type: 'FIELD',
					name: 'expression',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'identifier'
							},
							{
								type: 'SYMBOL',
								name: 'decorator_member_expression'
							},
							{
								type: 'SYMBOL',
								name: 'decorator_call_expression'
							},
							{
								type: 'SYMBOL',
								name: 'decorator_parenthesized_expression'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		decorator_member_expression: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'object',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'identifier'
								},
								{
									type: 'SYMBOL',
									name: 'super'
								},
								{
									type: 'SYMBOL',
									name: 'decorator_member_expression'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					},
					{
						type: 'STRING',
						value: '.'
					},
					{
						type: 'FIELD',
						name: 'property',
						content: {
							type: 'SYMBOL',
							name: 'identifier'
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				]
			},
			value: 'member'
		},
		decorator_call_expression: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'function',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'identifier'
								},
								{
									type: 'SYMBOL',
									name: 'decorator_member_expression'
								}
							]
						}
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'type_arguments',
								content: {
									type: 'SYMBOL',
									name: 'type_arguments'
								}
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'FIELD',
						name: 'arguments',
						content: {
							type: 'SYMBOL',
							name: 'arguments'
						}
					}
				]
			},
			value: 'call'
		},
		class_body: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '{'
				},
				{
					type: 'FIELD',
					name: 'members',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_class_body_member',
							annotations: {
								symbolSource: 'group-lift'
							}
						}
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'STRING',
					value: '}'
				}
			]
		},
		field_definition: {
			type: 'SEQ',
			members: [
				{
					type: 'REPEAT',
					content: {
						type: 'FIELD',
						name: 'decorator',
						content: {
							type: 'SYMBOL',
							name: 'decorator'
						}
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'static',
							content: {
								type: 'SYMBOL',
								name: '_kw_static'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'FIELD',
					name: 'property',
					content: {
						type: 'SYMBOL',
						name: '_property_name'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_initializer'
						},
						{
							type: 'BLANK'
						}
					]
				}
			]
		},
		formal_parameters: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'elements',
							content: {
								type: 'SYMBOL',
								name: 'formal_parameters_elements',
								annotations: {
									symbolSource: 'group-lift'
								}
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'STRING',
					value: ')'
				}
			]
		},
		class_static_block: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'static'
				},
				{
					type: 'FIELD',
					name: 'terminator',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_automatic_semicolon'
								},
								named: true,
								value: 'automatic_semicolon'
							},
							{
								type: 'BLANK'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'statement_block'
					}
				}
			]
		},
		pattern: {
			type: 'PREC_DYNAMIC',
			content: {
				type: 'CHOICE',
				members: [
					{
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_lhs_expression',
							annotations: {
								variant: 'lhs',
								variantOf: 'pattern',
								definedBy: 'enrich'
							}
						},
						named: true,
						value: 'lhs_expression',
						annotations: {
							aliasSource: 'visible-group'
						}
					},
					{
						type: 'SYMBOL',
						name: 'rest_pattern',
						annotations: {
							variant: 'rest',
							variantOf: 'pattern',
							definedBy: 'enrich'
						}
					}
				]
			},
			value: -1
		},
		rest_pattern: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '...'
					},
					{
						type: 'SYMBOL',
						name: '_lhs_expression'
					}
				]
			},
			value: 0
		},
		method_definition: {
			type: 'CHOICE',
			members: [
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SYMBOL',
						name: 'method_definition_plain',
						annotations: {
							variant: 'plain',
							variantOf: 'method_definition'
						}
					},
					value: 0
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SYMBOL',
						name: 'method_definition_getter',
						annotations: {
							variant: 'getter',
							variantOf: 'method_definition'
						}
					},
					value: 0
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SYMBOL',
						name: 'method_definition_setter',
						annotations: {
							variant: 'setter',
							variantOf: 'method_definition'
						}
					},
					value: 0
				}
			]
		},
		pair: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'key',
					content: {
						type: 'SYMBOL',
						name: '_property_name'
					}
				},
				{
					type: 'STRING',
					value: ':'
				},
				{
					type: 'FIELD',
					name: 'value',
					content: {
						type: 'SYMBOL',
						name: 'expression'
					}
				}
			]
		},
		pair_pattern: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'key',
					content: {
						type: 'SYMBOL',
						name: '_property_name'
					}
				},
				{
					type: 'STRING',
					value: ':'
				},
				{
					type: 'FIELD',
					name: 'value',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'pattern'
							},
							{
								type: 'SYMBOL',
								name: 'assignment_pattern'
							}
						]
					}
				}
			]
		},
		_property_name: {
			type: 'RESERVED',
			content: {
				type: 'CHOICE',
				members: [
					{
						type: 'SYMBOL',
						name: 'identifier',
						annotations: {
							variant: 'identifier',
							variantOf: '_property_name',
							definedBy: 'enrich'
						}
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'declare'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'namespace'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'type'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'public'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'private'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'protected'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'override'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'readonly'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'module'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'any'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'number'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'boolean'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'string'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'symbol'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'export'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'object'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'new'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'readonly'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'get'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'set'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'async'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'await'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'static'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'export'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'let'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'SYMBOL',
						name: 'private_property_identifier',
						annotations: {
							variant: 'private_property_identifier',
							variantOf: '_property_name',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'string',
						annotations: {
							variant: 'string',
							variantOf: '_property_name',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'number',
						annotations: {
							variant: 'number',
							variantOf: '_property_name',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'computed_property_name',
						annotations: {
							variant: 'computed_property_name',
							variantOf: '_property_name',
							definedBy: 'enrich'
						}
					}
				]
			},
			context_name: 'properties'
		},
		computed_property_name: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '['
				},
				{
					type: 'FIELD',
					name: 'expression',
					content: {
						type: 'SYMBOL',
						name: 'expression'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'STRING',
					value: ']'
				}
			]
		},
		_reserved_identifier: {
			type: 'CHOICE',
			members: [
				{
					type: 'STRING',
					value: 'declare',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'namespace',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'type',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'public',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'private',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'protected',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'override',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'readonly',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'module',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'any',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'number',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'boolean',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'string',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'symbol',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'export',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'object',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'new',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'readonly',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: 'get',
							annotations: {
								variantOf: '_reserved_identifier',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: 'set',
							annotations: {
								variantOf: '_reserved_identifier',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: 'async',
							annotations: {
								variantOf: '_reserved_identifier',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: 'await',
							annotations: {
								variantOf: '_reserved_identifier',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: 'static',
							annotations: {
								variantOf: '_reserved_identifier',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: 'export',
							annotations: {
								variantOf: '_reserved_identifier',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: 'let',
							annotations: {
								variantOf: '_reserved_identifier',
								definedBy: 'enrich'
							}
						}
					]
				}
			]
		},
		_semicolon: {
			type: 'CHOICE',
			members: [
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_automatic_semicolon',
						annotations: {
							variant: 'automatic_semicolon',
							variantOf: '_semicolon',
							definedBy: 'enrich'
						}
					},
					named: true,
					value: 'automatic_semicolon'
				},
				{
					type: 'STRING',
					value: ';',
					annotations: {
						variantOf: '_semicolon',
						definedBy: 'enrich'
					}
				}
			]
		},
		public_field_definition: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'public_field_definition_plain',
					annotations: {
						variant: 'plain',
						variantOf: 'public_field_definition'
					}
				},
				{
					type: 'SYMBOL',
					name: 'public_field_definition_accessor',
					annotations: {
						variant: 'accessor',
						variantOf: 'public_field_definition'
					}
				}
			]
		},
		_jsx_start_opening_element: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '<'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '__jsx_start_opening_element_optional1',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'optional1',
								variantOf: '_jsx_start_opening_element',
								definedBy: 'enrich'
							}
						},
						{
							type: 'BLANK'
						}
					]
				}
			]
		},
		_import_identifier: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'identifier',
					annotations: {
						variant: 'identifier',
						variantOf: '_import_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'type'
					},
					named: true,
					value: 'identifier'
				}
			]
		},
		non_null_expression: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'expression',
						content: {
							type: 'SYMBOL',
							name: 'expression'
						},
						annotations: {
							fieldSource: 'enriched'
						}
					},
					{
						type: 'STRING',
						value: '!'
					}
				]
			},
			value: 'unary'
		},
		method_signature: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'method_signature_plain',
					annotations: {
						variant: 'plain',
						variantOf: 'method_signature'
					}
				},
				{
					type: 'SYMBOL',
					name: 'method_signature_getter',
					annotations: {
						variant: 'getter',
						variantOf: 'method_signature'
					}
				},
				{
					type: 'SYMBOL',
					name: 'method_signature_setter',
					annotations: {
						variant: 'setter',
						variantOf: 'method_signature'
					}
				}
			]
		},
		abstract_method_signature: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'abstract_method_signature_plain',
					annotations: {
						variant: 'plain',
						variantOf: 'abstract_method_signature'
					}
				},
				{
					type: 'SYMBOL',
					name: 'abstract_method_signature_getter',
					annotations: {
						variant: 'getter',
						variantOf: 'abstract_method_signature'
					}
				},
				{
					type: 'SYMBOL',
					name: 'abstract_method_signature_setter',
					annotations: {
						variant: 'setter',
						variantOf: 'abstract_method_signature'
					}
				}
			]
		},
		function_signature: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'async',
							content: {
								type: 'SYMBOL',
								name: '_kw_async'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'STRING',
					value: 'function'
				},
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: 'identifier'
					}
				},
				{
					type: 'SYMBOL',
					name: '_call_signature'
				},
				{
					type: 'FIELD',
					name: 'terminator',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_semicolon'
							},
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_function_signature_automatic_semicolon'
								},
								named: true,
								value: 'function_signature_automatic_semicolon'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		decorator_parenthesized_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'FIELD',
					name: 'expression',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'identifier'
							},
							{
								type: 'SYMBOL',
								name: 'decorator_member_expression'
							},
							{
								type: 'SYMBOL',
								name: 'decorator_call_expression'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'STRING',
					value: ')'
				}
			]
		},
		type_assertion: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'type_arguments',
						content: {
							type: 'SYMBOL',
							name: 'type_arguments'
						},
						annotations: {
							fieldSource: 'enriched'
						}
					},
					{
						type: 'FIELD',
						name: 'expression',
						content: {
							type: 'SYMBOL',
							name: 'expression'
						},
						annotations: {
							fieldSource: 'enriched'
						}
					}
				]
			},
			value: 'unary'
		},
		as_expression: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'expression',
						content: {
							type: 'SYMBOL',
							name: 'expression'
						},
						annotations: {
							fieldSource: 'enriched'
						}
					},
					{
						type: 'STRING',
						value: 'as'
					},
					{
						type: 'FIELD',
						name: 'type_annotation',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'STRING',
									value: 'const'
								},
								{
									type: 'SYMBOL',
									name: 'type'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				]
			},
			value: 'binary'
		},
		satisfies_expression: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'expression',
						content: {
							type: 'SYMBOL',
							name: 'expression'
						},
						annotations: {
							fieldSource: 'enriched'
						}
					},
					{
						type: 'STRING',
						value: 'satisfies'
					},
					{
						type: 'FIELD',
						name: 'type_annotation',
						content: {
							type: 'SYMBOL',
							name: 'type'
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				]
			},
			value: 'binary'
		},
		instantiation_expression: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'expression',
						content: {
							type: 'SYMBOL',
							name: 'expression'
						},
						annotations: {
							fieldSource: 'enriched'
						}
					},
					{
						type: 'FIELD',
						name: 'type_arguments',
						content: {
							type: 'SYMBOL',
							name: 'type_arguments'
						}
					}
				]
			},
			value: 'instantiation'
		},
		import_require_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: 'identifier'
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'STRING',
					value: '='
				},
				{
					type: 'STRING',
					value: 'require'
				},
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'FIELD',
					name: 'source',
					content: {
						type: 'SYMBOL',
						name: 'string'
					}
				},
				{
					type: 'STRING',
					value: ')'
				}
			]
		},
		extends_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'extends'
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'types',
							content: {
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_extends_clause_single'
								},
								named: true,
								value: 'extends_clause_single'
							},
							annotations: {
								fieldSource: 'override'
							}
						},
						{
							type: 'REPEAT',
							content: {
								type: 'SEQ',
								members: [
									{
										type: 'STRING',
										value: ','
									},
									{
										type: 'FIELD',
										name: 'types',
										content: {
											type: 'ALIAS',
											content: {
												type: 'SYMBOL',
												name: '_extends_clause_single'
											},
											named: true,
											value: 'extends_clause_single'
										},
										annotations: {
											fieldSource: 'override'
										}
									}
								]
							}
						}
					]
				}
			]
		},
		_extends_clause_single: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'value',
						content: {
							type: 'SYMBOL',
							name: 'expression'
						}
					},
					{
						type: 'FIELD',
						name: 'type_arguments',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'type_arguments'
								},
								{
									type: 'BLANK'
								}
							]
						}
					}
				]
			},
			value: 'extends'
		},
		implements_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'implements'
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'type',
							content: {
								type: 'SYMBOL',
								name: 'type'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'REPEAT',
							content: {
								type: 'SEQ',
								members: [
									{
										type: 'STRING',
										value: ','
									},
									{
										type: 'FIELD',
										name: 'type',
										content: {
											type: 'SYMBOL',
											name: 'type'
										},
										annotations: {
											fieldSource: 'enriched'
										}
									}
								]
							}
						}
					]
				}
			]
		},
		ambient_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'declare'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'declaration',
							annotations: {
								variant: 'declaration',
								variantOf: 'ambient_declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'ambient_declaration_global',
							annotations: {
								variant: 'global',
								variantOf: 'ambient_declaration'
							}
						},
						{
							type: 'SYMBOL',
							name: 'ambient_declaration_module',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'module',
								variantOf: 'ambient_declaration'
							}
						}
					]
				}
			]
		},
		abstract_class_declaration: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'REPEAT',
						content: {
							type: 'FIELD',
							name: 'decorator',
							content: {
								type: 'SYMBOL',
								name: 'decorator'
							}
						}
					},
					{
						type: 'STRING',
						value: 'abstract'
					},
					{
						type: 'STRING',
						value: 'class'
					},
					{
						type: 'FIELD',
						name: 'name',
						content: {
							type: 'SYMBOL',
							name: '_type_identifier'
						}
					},
					{
						type: 'FIELD',
						name: 'type_parameters',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'type_parameters'
								},
								{
									type: 'BLANK'
								}
							]
						}
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'heritage',
								content: {
									type: 'SYMBOL',
									name: 'class_heritage'
								},
								annotations: {
									fieldSource: 'override'
								}
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'FIELD',
						name: 'body',
						content: {
							type: 'SYMBOL',
							name: 'class_body'
						}
					}
				]
			},
			value: 'declaration'
		},
		module: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'module'
				},
				{
					type: 'SYMBOL',
					name: '_module'
				}
			]
		},
		internal_module: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'namespace'
				},
				{
					type: 'SYMBOL',
					name: '_module'
				}
			]
		},
		_module: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'name',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'string'
								},
								{
									type: 'SYMBOL',
									name: 'identifier'
								},
								{
									type: 'SYMBOL',
									name: 'nested_identifier'
								}
							]
						}
					},
					{
						type: 'FIELD',
						name: 'body',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'statement_block'
								},
								{
									type: 'BLANK'
								}
							]
						}
					}
				]
			},
			value: 0
		},
		import_alias: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'import'
				},
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: 'identifier'
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'STRING',
					value: '='
				},
				{
					type: 'FIELD',
					name: 'value',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'identifier'
							},
							{
								type: 'SYMBOL',
								name: 'nested_identifier'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'FIELD',
					name: 'terminator',
					content: {
						type: 'SYMBOL',
						name: '_semicolon'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		nested_type_identifier: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'module',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'identifier'
								},
								{
									type: 'SYMBOL',
									name: 'nested_identifier'
								}
							]
						}
					},
					{
						type: 'STRING',
						value: '.'
					},
					{
						type: 'FIELD',
						name: 'name',
						content: {
							type: 'SYMBOL',
							name: '_type_identifier'
						}
					}
				]
			},
			value: 'member'
		},
		interface_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'interface'
				},
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: '_type_identifier'
					}
				},
				{
					type: 'FIELD',
					name: 'type_parameters',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'type_parameters'
							},
							{
								type: 'BLANK'
							}
						]
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'extends_type_clause',
							content: {
								type: 'SYMBOL',
								name: 'extends_type_clause'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: 'object_type'
						},
						named: true,
						value: 'interface_body'
					}
				}
			]
		},
		extends_type_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'extends'
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'type',
							content: {
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: '_type_identifier'
									},
									{
										type: 'SYMBOL',
										name: 'nested_type_identifier'
									},
									{
										type: 'SYMBOL',
										name: 'generic_type'
									}
								]
							}
						},
						{
							type: 'REPEAT',
							content: {
								type: 'SEQ',
								members: [
									{
										type: 'STRING',
										value: ','
									},
									{
										type: 'FIELD',
										name: 'type',
										content: {
											type: 'CHOICE',
											members: [
												{
													type: 'SYMBOL',
													name: '_type_identifier'
												},
												{
													type: 'SYMBOL',
													name: 'nested_type_identifier'
												},
												{
													type: 'SYMBOL',
													name: 'generic_type'
												}
											]
										}
									}
								]
							}
						}
					]
				}
			]
		},
		enum_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'const',
							content: {
								type: 'SYMBOL',
								name: '_kw_const'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'STRING',
					value: 'enum'
				},
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: 'identifier'
					}
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'enum_body'
					}
				}
			]
		},
		enum_body: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '{'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'elements',
							content: {
								type: 'SYMBOL',
								name: 'enum_body_elements',
								annotations: {
									symbolSource: 'group-lift'
								}
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'STRING',
					value: '}'
				}
			]
		},
		enum_assignment: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: '_property_name'
					}
				},
				{
					type: 'SYMBOL',
					name: '_initializer'
				}
			]
		},
		type_alias_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'type'
				},
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: '_type_identifier'
					}
				},
				{
					type: 'FIELD',
					name: 'type_parameters',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'type_parameters'
							},
							{
								type: 'BLANK'
							}
						]
					}
				},
				{
					type: 'STRING',
					value: '='
				},
				{
					type: 'FIELD',
					name: 'value',
					content: {
						type: 'SYMBOL',
						name: 'type'
					}
				},
				{
					type: 'FIELD',
					name: 'terminator',
					content: {
						type: 'SYMBOL',
						name: '_semicolon'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		accessibility_modifier: {
			type: 'CHOICE',
			members: [
				{
					type: 'STRING',
					value: 'public',
					annotations: {
						variantOf: 'accessibility_modifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'private',
					annotations: {
						variantOf: 'accessibility_modifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'protected',
					annotations: {
						variantOf: 'accessibility_modifier',
						definedBy: 'enrich'
					}
				}
			]
		},
		override_modifier: {
			type: 'STRING',
			value: 'override'
		},
		required_parameter: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: '_parameter_name'
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'type_annotation'
							},
							{
								type: 'BLANK'
							}
						]
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_initializer'
						},
						{
							type: 'BLANK'
						}
					]
				}
			]
		},
		optional_parameter: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: '_parameter_name'
				},
				{
					type: 'STRING',
					value: '?'
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'type_annotation'
							},
							{
								type: 'BLANK'
							}
						]
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_initializer'
						},
						{
							type: 'BLANK'
						}
					]
				}
			]
		},
		_parameter_name: {
			type: 'SEQ',
			members: [
				{
					type: 'REPEAT',
					content: {
						type: 'FIELD',
						name: 'decorator',
						content: {
							type: 'SYMBOL',
							name: 'decorator'
						}
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'accessibility_modifier'
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'override',
							content: {
								type: 'SYMBOL',
								name: 'override_modifier'
							},
							annotations: {
								fieldSource: 'override'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'readonly',
							content: {
								type: 'SYMBOL',
								name: '_kw_readonly'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'FIELD',
					name: 'pattern',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'pattern'
							},
							{
								type: 'SYMBOL',
								name: 'this'
							}
						]
					}
				}
			]
		},
		omitting_type_annotation: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '-?:'
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: 'type'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		adding_type_annotation: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '+?:'
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: 'type'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		opting_type_annotation: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '?:'
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: 'type'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		type_annotation: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: ':'
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: 'type'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		_type_query_member_expression_in_type_annotation: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'object',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'import'
							},
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_type_query_member_expression_in_type_annotation'
								},
								named: true,
								value: 'type_query_member_expression_in_type_annotation'
							},
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_type_query_call_expression_in_type_annotation'
								},
								named: true,
								value: 'type_query_call_expression_in_type_annotation'
							}
						]
					}
				},
				{
					type: 'STRING',
					value: '.'
				},
				{
					type: 'FIELD',
					name: 'property',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'private_property_identifier'
							},
							{
								type: 'SYMBOL',
								name: 'identifier'
							}
						]
					}
				}
			]
		},
		_type_query_call_expression_in_type_annotation: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'function',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'import'
							},
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_type_query_member_expression_in_type_annotation'
								},
								named: true,
								value: 'type_query_member_expression_in_type_annotation'
							}
						]
					}
				},
				{
					type: 'FIELD',
					name: 'arguments',
					content: {
						type: 'SYMBOL',
						name: 'arguments'
					}
				}
			]
		},
		asserts: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'asserts'
				},
				{
					type: 'FIELD',
					name: 'value',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'type_predicate'
							},
							{
								type: 'SYMBOL',
								name: 'identifier'
							},
							{
								type: 'SYMBOL',
								name: 'this'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		asserts_annotation: {
			type: 'SEQ',
			members: [
				{
					type: 'SEQ',
					members: [
						{
							type: 'STRING',
							value: ':'
						},
						{
							type: 'SYMBOL',
							name: 'asserts'
						}
					]
				}
			]
		},
		type: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'primary_type',
					annotations: {
						variant: 'primary',
						variantOf: 'type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'function_type',
					annotations: {
						variant: 'function',
						variantOf: 'type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'readonly_type',
					annotations: {
						variant: 'readonly',
						variantOf: 'type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'constructor_type',
					annotations: {
						variant: 'constructor',
						variantOf: 'type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'infer_type',
					annotations: {
						variant: 'infer',
						variantOf: 'type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'PREC',
					content: {
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_type_query_member_expression_in_type_annotation',
							annotations: {
								variant: 'query_member_expression_in_annotation',
								variantOf: 'type',
								definedBy: 'enrich'
							}
						},
						named: true,
						value: 'type_query_member_expression_in_type_annotation'
					},
					value: -1
				},
				{
					type: 'PREC',
					content: {
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_type_query_call_expression_in_type_annotation',
							annotations: {
								variant: 'query_call_expression_in_annotation',
								variantOf: 'type',
								definedBy: 'enrich'
							}
						},
						named: true,
						value: 'type_query_call_expression_in_type_annotation'
					},
					value: -1
				}
			]
		},
		tuple_parameter: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'identifier'
							},
							{
								type: 'SYMBOL',
								name: 'rest_pattern'
							}
						]
					}
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: 'type_annotation'
					}
				}
			]
		},
		optional_tuple_parameter: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: 'identifier'
					}
				},
				{
					type: 'STRING',
					value: '?'
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: 'type_annotation'
					}
				}
			]
		},
		optional_type: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: 'type'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'STRING',
					value: '?'
				}
			]
		},
		rest_type: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '...'
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: 'type'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		_tuple_type_member: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'tuple_parameter',
					annotations: {
						variant: 'parameter',
						variantOf: '_tuple_type_member',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'optional_tuple_parameter',
					annotations: {
						variant: 'optional_parameter',
						variantOf: '_tuple_type_member',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'optional_type',
					annotations: {
						variant: 'optional',
						variantOf: '_tuple_type_member',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'rest_type',
					annotations: {
						variant: 'rest',
						variantOf: '_tuple_type_member',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'type',
					annotations: {
						variant: 'type',
						variantOf: '_tuple_type_member',
						definedBy: 'enrich'
					}
				}
			]
		},
		constructor_type: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'abstract',
								content: {
									type: 'SYMBOL',
									name: '_kw_abstract'
								},
								annotations: {
									fieldSource: 'enriched'
								}
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'STRING',
						value: 'new'
					},
					{
						type: 'FIELD',
						name: 'type_parameters',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'type_parameters'
								},
								{
									type: 'BLANK'
								}
							]
						}
					},
					{
						type: 'FIELD',
						name: 'parameters',
						content: {
							type: 'SYMBOL',
							name: 'formal_parameters'
						}
					},
					{
						type: 'STRING',
						value: '=>'
					},
					{
						type: 'FIELD',
						name: 'type',
						content: {
							type: 'SYMBOL',
							name: 'type'
						}
					}
				]
			},
			value: 0
		},
		primary_type: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'parenthesized_type',
					annotations: {
						variant: 'parenthesized',
						variantOf: 'primary_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'predefined_type',
					annotations: {
						variant: 'predefined',
						variantOf: 'primary_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: '_type_identifier',
					annotations: {
						variant: 'identifier',
						variantOf: 'primary_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'nested_type_identifier',
					annotations: {
						variant: 'nested_identifier',
						variantOf: 'primary_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'generic_type',
					annotations: {
						variant: 'generic',
						variantOf: 'primary_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'object_type',
					annotations: {
						variant: 'object',
						variantOf: 'primary_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'array_type',
					annotations: {
						variant: 'array',
						variantOf: 'primary_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'tuple_type',
					annotations: {
						variant: 'tuple',
						variantOf: 'primary_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'flow_maybe_type',
					annotations: {
						variant: 'flow_maybe',
						variantOf: 'primary_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'type_query',
					annotations: {
						variant: 'query',
						variantOf: 'primary_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'index_type_query',
					annotations: {
						variant: 'index_query',
						variantOf: 'primary_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: 'this',
						annotations: {
							variant: 'this',
							variantOf: 'primary_type',
							definedBy: 'enrich'
						}
					},
					named: true,
					value: 'this_type'
				},
				{
					type: 'SYMBOL',
					name: 'existential_type',
					annotations: {
						variant: 'existential',
						variantOf: 'primary_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'literal_type',
					annotations: {
						variant: 'literal',
						variantOf: 'primary_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'lookup_type',
					annotations: {
						variant: 'lookup',
						variantOf: 'primary_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'conditional_type',
					annotations: {
						variant: 'conditional',
						variantOf: 'primary_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'template_literal_type',
					annotations: {
						variant: 'template_literal',
						variantOf: 'primary_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'intersection_type',
					annotations: {
						variant: 'intersection',
						variantOf: 'primary_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'union_type',
					annotations: {
						variant: 'union',
						variantOf: 'primary_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'const',
					annotations: {
						variantOf: 'primary_type',
						definedBy: 'enrich'
					}
				}
			]
		},
		template_type: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '${'
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'primary_type'
							},
							{
								type: 'SYMBOL',
								name: 'infer_type'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'STRING',
					value: '}'
				}
			]
		},
		template_literal_type: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '`'
				},
				{
					type: 'FIELD',
					name: 'elements',
					content: {
						type: 'REPEAT',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'ALIAS',
									content: {
										type: 'SYMBOL',
										name: '_template_chars'
									},
									named: true,
									value: 'string_fragment'
								},
								{
									type: 'SYMBOL',
									name: 'escape_sequence'
								},
								{
									type: 'SYMBOL',
									name: 'template_type'
								}
							]
						}
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'STRING',
					value: '`'
				}
			]
		},
		infer_type: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: 'infer'
					},
					{
						type: 'FIELD',
						name: 'name',
						content: {
							type: 'SYMBOL',
							name: '_type_identifier'
						},
						annotations: {
							fieldSource: 'override'
						}
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_infer_type_optional1',
								annotations: {
									symbolSource: 'group-lift'
								}
							},
							{
								type: 'BLANK'
							}
						]
					}
				]
			},
			value: 0
		},
		conditional_type: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'left',
						content: {
							type: 'SYMBOL',
							name: 'type'
						}
					},
					{
						type: 'STRING',
						value: 'extends'
					},
					{
						type: 'FIELD',
						name: 'right',
						content: {
							type: 'SYMBOL',
							name: 'type'
						}
					},
					{
						type: 'STRING',
						value: '?'
					},
					{
						type: 'FIELD',
						name: 'consequence',
						content: {
							type: 'SYMBOL',
							name: 'type'
						}
					},
					{
						type: 'STRING',
						value: ':'
					},
					{
						type: 'FIELD',
						name: 'alternative',
						content: {
							type: 'SYMBOL',
							name: 'type'
						}
					}
				]
			},
			value: 0
		},
		generic_type: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'name',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: '_type_identifier'
								},
								{
									type: 'SYMBOL',
									name: 'nested_type_identifier'
								}
							]
						}
					},
					{
						type: 'FIELD',
						name: 'type_arguments',
						content: {
							type: 'SYMBOL',
							name: 'type_arguments'
						}
					}
				]
			},
			value: 'call'
		},
		type_predicate: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'identifier'
							},
							{
								type: 'SYMBOL',
								name: 'this'
							},
							{
								type: 'SYMBOL',
								name: 'predefined_type'
							}
						]
					}
				},
				{
					type: 'STRING',
					value: 'is'
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: 'type'
					}
				}
			]
		},
		type_predicate_annotation: {
			type: 'SEQ',
			members: [
				{
					type: 'SEQ',
					members: [
						{
							type: 'STRING',
							value: ':'
						},
						{
							type: 'SYMBOL',
							name: 'type_predicate'
						}
					]
				}
			]
		},
		_type_query_member_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'object',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'identifier'
							},
							{
								type: 'SYMBOL',
								name: 'this'
							},
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_type_query_subscript_expression'
								},
								named: true,
								value: 'type_query_subscript_expression'
							},
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_type_query_member_expression'
								},
								named: true,
								value: 'type_query_member_expression'
							},
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_type_query_call_expression'
								},
								named: true,
								value: 'type_query_call_expression'
							}
						]
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: '.',
							annotations: {
								variantOf: '_type_query_member_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: '?.',
							annotations: {
								variantOf: '_type_query_member_expression',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'FIELD',
					name: 'property',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'private_property_identifier'
							},
							{
								type: 'SYMBOL',
								name: 'identifier'
							}
						]
					}
				}
			]
		},
		_type_query_subscript_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'object',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'identifier'
							},
							{
								type: 'SYMBOL',
								name: 'this'
							},
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_type_query_subscript_expression'
								},
								named: true,
								value: 'type_query_subscript_expression'
							},
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_type_query_member_expression'
								},
								named: true,
								value: 'type_query_member_expression'
							},
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_type_query_call_expression'
								},
								named: true,
								value: 'type_query_call_expression'
							}
						]
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'optional_chain',
							content: {
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_optional_chain_marker'
								},
								named: true,
								value: 'optional_chain_marker'
							},
							annotations: {
								fieldSource: 'override'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'STRING',
					value: '['
				},
				{
					type: 'FIELD',
					name: 'index',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'predefined_type'
							},
							{
								type: 'SYMBOL',
								name: 'string'
							},
							{
								type: 'SYMBOL',
								name: 'number'
							}
						]
					}
				},
				{
					type: 'STRING',
					value: ']'
				}
			]
		},
		_type_query_call_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'function',
					content: {
						type: 'SYMBOL',
						name: 'import'
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'FIELD',
					name: 'arguments',
					content: {
						type: 'SYMBOL',
						name: 'arguments'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		_type_query_instantiation_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'function',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'import'
							},
							{
								type: 'SYMBOL',
								name: 'identifier'
							},
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_type_query_member_expression'
								},
								named: true,
								value: 'type_query_member_expression'
							},
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_type_query_subscript_expression'
								},
								named: true,
								value: 'type_query_subscript_expression'
							}
						]
					}
				},
				{
					type: 'FIELD',
					name: 'type_arguments',
					content: {
						type: 'SYMBOL',
						name: 'type_arguments'
					}
				}
			]
		},
		type_query: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: 'typeof'
					},
					{
						type: 'FIELD',
						name: 'expression',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'ALIAS',
									content: {
										type: 'SYMBOL',
										name: '_type_query_subscript_expression'
									},
									named: true,
									value: 'type_query_subscript_expression'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'SYMBOL',
										name: '_type_query_member_expression'
									},
									named: true,
									value: 'type_query_member_expression'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'SYMBOL',
										name: '_type_query_call_expression'
									},
									named: true,
									value: 'type_query_call_expression'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'SYMBOL',
										name: '_type_query_instantiation_expression'
									},
									named: true,
									value: 'type_query_instantiation_expression'
								},
								{
									type: 'SYMBOL',
									name: 'identifier'
								},
								{
									type: 'SYMBOL',
									name: 'this'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				]
			},
			value: 0
		},
		index_type_query: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'keyof'
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: 'primary_type'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		lookup_type: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: 'primary_type'
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'STRING',
					value: '['
				},
				{
					type: 'FIELD',
					name: 'index_type',
					content: {
						type: 'SYMBOL',
						name: 'type'
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'STRING',
					value: ']'
				}
			]
		},
		mapped_type_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: '_type_identifier'
					}
				},
				{
					type: 'STRING',
					value: 'in'
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: 'type'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_mapped_type_clause_optional1',
							annotations: {
								symbolSource: 'group-lift'
							}
						},
						{
							type: 'BLANK'
						}
					]
				}
			]
		},
		literal_type: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'literal_type_negative_number',
					annotations: {
						variant: 'negative_number',
						variantOf: 'literal_type'
					}
				},
				{
					type: 'SYMBOL',
					name: 'number',
					annotations: {
						variant: 'number',
						variantOf: 'literal_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'string',
					annotations: {
						variant: 'string',
						variantOf: 'literal_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'true',
					annotations: {
						variant: 'true',
						variantOf: 'literal_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'false',
					annotations: {
						variant: 'false',
						variantOf: 'literal_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'null',
					annotations: {
						variant: 'null',
						variantOf: 'literal_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'undefined',
					annotations: {
						variant: 'undefined',
						variantOf: 'literal_type',
						definedBy: 'enrich'
					}
				}
			]
		},
		_number: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'operator',
						content: {
							type: 'STRING',
							value: '-'
						}
					},
					{
						type: 'FIELD',
						name: 'argument',
						content: {
							type: 'SYMBOL',
							name: 'number'
						}
					}
				]
			},
			value: 1
		},
		existential_type: {
			type: 'STRING',
			value: '*'
		},
		flow_maybe_type: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '?'
					},
					{
						type: 'FIELD',
						name: 'type',
						content: {
							type: 'SYMBOL',
							name: 'primary_type'
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				]
			},
			value: 0
		},
		parenthesized_type: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: 'type'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'STRING',
					value: ')'
				}
			]
		},
		predefined_type: {
			type: 'CHOICE',
			members: [
				{
					type: 'STRING',
					value: 'any',
					annotations: {
						variantOf: 'predefined_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'number',
					annotations: {
						variantOf: 'predefined_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'boolean',
					annotations: {
						variantOf: 'predefined_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'string',
					annotations: {
						variantOf: 'predefined_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'symbol',
					annotations: {
						variantOf: 'predefined_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'ALIAS',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'STRING',
								value: 'unique'
							},
							{
								type: 'STRING',
								value: 'symbol'
							}
						],
						annotations: {
							variantOf: 'predefined_type',
							definedBy: 'enrich'
						}
					},
					named: false,
					value: 'unique symbol'
				},
				{
					type: 'STRING',
					value: 'void',
					annotations: {
						variantOf: 'predefined_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'unknown',
					annotations: {
						variantOf: 'predefined_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'string',
					annotations: {
						variantOf: 'predefined_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'never',
					annotations: {
						variantOf: 'predefined_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'object',
					annotations: {
						variantOf: 'predefined_type',
						definedBy: 'enrich'
					}
				}
			]
		},
		type_arguments: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '<'
				},
				{
					type: 'SYMBOL',
					name: 'types',
					annotations: {
						symbolSource: 'group-lift'
					}
				},
				{
					type: 'STRING',
					value: '>'
				}
			]
		},
		object_type: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'opening',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'STRING',
								value: '{'
							},
							{
								type: 'STRING',
								value: '{|'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'FIELD',
					name: 'members',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'object_type_content'
							},
							{
								type: 'BLANK'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'FIELD',
					name: 'closing',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'STRING',
								value: '}'
							},
							{
								type: 'STRING',
								value: '|}'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		call_signature: {
			type: 'SYMBOL',
			name: '_call_signature'
		},
		property_signature: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'accessibility_modifier',
							content: {
								type: 'SYMBOL',
								name: 'accessibility_modifier'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'static',
							content: {
								type: 'SYMBOL',
								name: '_kw_static'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'override',
							content: {
								type: 'SYMBOL',
								name: 'override_modifier'
							},
							annotations: {
								fieldSource: 'override'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'readonly',
							content: {
								type: 'SYMBOL',
								name: '_kw_readonly'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: '_property_name'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'optional',
							content: {
								type: 'SYMBOL',
								name: '_kw_optional'
							},
							annotations: {
								fieldSource: 'override'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'type_annotation'
							},
							{
								type: 'BLANK'
							}
						]
					}
				}
			]
		},
		type_parameters: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '<'
				},
				{
					type: 'FIELD',
					name: 'elements',
					content: {
						type: 'SYMBOL',
						name: 'type_parameters_elements',
						annotations: {
							symbolSource: 'group-lift'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'STRING',
					value: '>'
				}
			]
		},
		type_parameter: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'const',
							content: {
								type: 'SYMBOL',
								name: '_kw_const'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: '_type_identifier'
					}
				},
				{
					type: 'FIELD',
					name: 'constraint',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'constraint'
							},
							{
								type: 'BLANK'
							}
						]
					}
				},
				{
					type: 'FIELD',
					name: 'value',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'default_type'
							},
							{
								type: 'BLANK'
							}
						]
					}
				}
			]
		},
		default_type: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '='
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: 'type'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		constraint: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: 'extends',
							annotations: {
								variantOf: 'constraint',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: ':',
							annotations: {
								variantOf: 'constraint',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: 'type'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		construct_signature: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'abstract',
							content: {
								type: 'SYMBOL',
								name: '_kw_abstract'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'STRING',
					value: 'new'
				},
				{
					type: 'FIELD',
					name: 'type_parameters',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'type_parameters'
							},
							{
								type: 'BLANK'
							}
						]
					}
				},
				{
					type: 'FIELD',
					name: 'parameters',
					content: {
						type: 'SYMBOL',
						name: 'formal_parameters'
					}
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'type_annotation'
							},
							{
								type: 'BLANK'
							}
						]
					}
				}
			]
		},
		index_signature: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'index_signature_colon',
					annotations: {
						variant: 'colon',
						variantOf: 'index_signature'
					}
				},
				{
					type: 'SYMBOL',
					name: 'index_signature_mapped_type_clause',
					annotations: {
						variant: 'mapped_type_clause',
						variantOf: 'index_signature'
					}
				}
			]
		},
		array_type: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: 'primary_type'
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'STRING',
					value: '['
				},
				{
					type: 'STRING',
					value: ']'
				}
			]
		},
		tuple_type: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '['
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'tuple_type_members',
							annotations: {
								symbolSource: 'group-lift'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'STRING',
					value: ']'
				}
			]
		},
		readonly_type: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'readonly'
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: 'type'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		union_type: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: 'type'
								},
								annotations: {
									fieldSource: 'override'
								}
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'STRING',
						value: '|'
					},
					{
						type: 'FIELD',
						name: 'right',
						content: {
							type: 'SYMBOL',
							name: 'type'
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				]
			},
			value: 0
		},
		intersection_type: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: 'type'
								},
								annotations: {
									fieldSource: 'override'
								}
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'STRING',
						value: '&'
					},
					{
						type: 'FIELD',
						name: 'right',
						content: {
							type: 'SYMBOL',
							name: 'type'
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				]
			},
			value: 0
		},
		function_type: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'type_parameters',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'type_parameters'
								},
								{
									type: 'BLANK'
								}
							]
						}
					},
					{
						type: 'FIELD',
						name: 'parameters',
						content: {
							type: 'SYMBOL',
							name: 'formal_parameters'
						}
					},
					{
						type: 'STRING',
						value: '=>'
					},
					{
						type: 'FIELD',
						name: 'return_type',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'type'
								},
								{
									type: 'SYMBOL',
									name: 'asserts'
								},
								{
									type: 'SYMBOL',
									name: 'type_predicate'
								}
							]
						}
					}
				]
			},
			value: 0
		},
		_type_identifier: {
			type: 'SYMBOL',
			name: 'identifier'
		},
		_kw_await: {
			type: 'STRING',
			value: 'await'
		},
		_kw_async: {
			type: 'STRING',
			value: 'async'
		},
		_kw_using: {
			type: 'BLANK'
		},
		_kw_static: {
			type: 'STRING',
			value: 'static'
		},
		_kw_readonly: {
			type: 'STRING',
			value: 'readonly'
		},
		_kw_declare: {
			type: 'STRING',
			value: 'declare'
		},
		_kw_abstract: {
			type: 'STRING',
			value: 'abstract'
		},
		_kw_accessor: {
			type: 'STRING',
			value: 'accessor'
		},
		_kw_const: {
			type: 'STRING',
			value: 'const'
		},
		comment_arm1: {
			type: 'BLANK'
		},
		comment_arm2: {
			type: 'BLANK'
		},
		number_arm1: {
			type: 'BLANK'
		},
		number_arm2: {
			type: 'BLANK'
		},
		number_arm3: {
			type: 'BLANK'
		},
		number_arm4: {
			type: 'BLANK'
		},
		number_arm5: {
			type: 'BLANK'
		},
		number_arm6: {
			type: 'BLANK'
		},
		number_arm7: {
			type: 'BLANK'
		},
		number_arm8: {
			type: 'BLANK'
		},
		number_arm9: {
			type: 'BLANK'
		},
		number_arm9_arm1: {
			type: 'BLANK'
		},
		number_arm9_arm2: {
			type: 'BLANK'
		},
		number_arm9_arm3: {
			type: 'BLANK'
		},
		number_arm9_arm4: {
			type: 'BLANK'
		},
		export_statement_arm1: {
			type: 'BLANK'
		},
		export_statement_arm2: {
			type: 'BLANK'
		},
		export_statement_arm3: {
			type: 'BLANK'
		},
		export_statement_arm4: {
			type: 'BLANK'
		},
		export_statement_arm5: {
			type: 'BLANK'
		},
		export_statement_arm6: {
			type: 'BLANK'
		},
		export_statement_arm7: {
			type: 'BLANK'
		},
		export_statement_arm8: {
			type: 'BLANK'
		},
		export_specifiers: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: 'export_specifier'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'STRING',
								value: ','
							},
							{
								type: 'FIELD',
								name: 'item',
								content: {
									type: 'SYMBOL',
									name: 'export_specifier'
								},
								annotations: {
									fieldSource: 'enriched'
								}
							}
						]
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: ','
						},
						{
							type: 'BLANK'
						}
					]
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_export_specifier_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'as'
				},
				{
					type: 'FIELD',
					name: 'alias',
					content: {
						type: 'SYMBOL',
						name: '_module_export_name'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		import_specifiers: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: 'import_specifier'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'STRING',
								value: ','
							},
							{
								type: 'FIELD',
								name: 'item',
								content: {
									type: 'SYMBOL',
									name: 'import_specifier'
								},
								annotations: {
									fieldSource: 'enriched'
								}
							}
						]
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: ','
						},
						{
							type: 'BLANK'
						}
					]
				}
			],
			annotations: {
				hoisted: true
			}
		},
		variable_declarator_arm1: {
			type: 'BLANK'
		},
		variable_declarator_arm2: {
			type: 'BLANK'
		},
		for_header_arm1: {
			type: 'BLANK'
		},
		for_header_arm2: {
			type: 'BLANK'
		},
		for_header_arm3: {
			type: 'BLANK'
		},
		_jsx_attribute_optional1: {
			type: 'BLANK'
		},
		call_expression_arm1: {
			type: 'BLANK'
		},
		call_expression_arm2: {
			type: 'BLANK'
		},
		call_expression_arm3: {
			type: 'BLANK'
		},
		update_expression_arm1: {
			type: 'BLANK'
		},
		update_expression_arm2: {
			type: 'BLANK'
		},
		meta_property_arm1: {
			type: 'BLANK'
		},
		meta_property_arm2: {
			type: 'BLANK'
		},
		class_body_member_arm1: {
			type: 'BLANK'
		},
		class_body_member_arm2: {
			type: 'BLANK'
		},
		_class_body_member: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'class_body_member_method',
					annotations: {
						variant: 'method',
						variantOf: '_class_body_member'
					}
				},
				{
					type: 'SYMBOL',
					name: 'class_body_member_method_sig',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'method_sig',
						variantOf: '_class_body_member'
					}
				},
				{
					type: 'SYMBOL',
					name: 'class_static_block',
					annotations: {
						variant: 'static_block',
						variantOf: '_class_body_member',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'class_body_member_declaration',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'declaration',
						variantOf: '_class_body_member'
					}
				},
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_empty_member',
						annotations: {
							variant: 'empty',
							variantOf: '_class_body_member',
							definedBy: 'enrich'
						}
					},
					named: true,
					value: 'empty_member'
				}
			]
		},
		formal_parameters_elements: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: '_formal_parameter'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'STRING',
								value: ','
							},
							{
								type: 'FIELD',
								name: 'item',
								content: {
									type: 'SYMBOL',
									name: '_formal_parameter'
								},
								annotations: {
									fieldSource: 'enriched'
								}
							}
						]
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: ','
						},
						{
							type: 'BLANK'
						}
					]
				}
			],
			annotations: {
				hoisted: true
			}
		},
		__jsx_start_opening_element_optional1: {
			type: 'BLANK'
		},
		enum_body_element_name: {
			type: 'FIELD',
			name: 'name',
			content: {
				type: 'SYMBOL',
				name: '_property_name'
			},
			annotations: {
				hoisted: true
			}
		},
		_enum_body_element: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'enum_body_element_name',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'name',
						variantOf: '_enum_body_element',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'enum_assignment',
					annotations: {
						variant: 'assignment',
						variantOf: '_enum_body_element',
						definedBy: 'enrich'
					}
				}
			]
		},
		enum_body_elements: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: '_enum_body_element',
						annotations: {
							symbolSource: 'group-lift'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'STRING',
								value: ','
							},
							{
								type: 'FIELD',
								name: 'item',
								content: {
									type: 'SYMBOL',
									name: '_enum_body_element',
									annotations: {
										symbolSource: 'group-lift'
									}
								},
								annotations: {
									fieldSource: 'enriched'
								}
							}
						]
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: ','
						},
						{
							type: 'BLANK'
						}
					]
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_infer_type_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'extends'
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: 'type'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_mapped_type_clause_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'as'
				},
				{
					type: 'FIELD',
					name: 'alias',
					content: {
						type: 'SYMBOL',
						name: 'type'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		types: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: 'type'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'STRING',
								value: ','
							},
							{
								type: 'FIELD',
								name: 'item',
								content: {
									type: 'SYMBOL',
									name: 'type'
								},
								annotations: {
									fieldSource: 'enriched'
								}
							}
						]
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: ','
						},
						{
							type: 'BLANK'
						}
					]
				}
			],
			annotations: {
				hoisted: true
			}
		},
		object_type_elements: {
			type: 'BLANK'
		},
		type_parameters_elements: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: 'type_parameter'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'STRING',
								value: ','
							},
							{
								type: 'FIELD',
								name: 'item',
								content: {
									type: 'SYMBOL',
									name: 'type_parameter'
								},
								annotations: {
									fieldSource: 'enriched'
								}
							}
						]
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: ','
						},
						{
							type: 'BLANK'
						}
					]
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_index_signature_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'sign',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'CHOICE',
								members: [
									{
										type: 'STRING',
										value: '-'
									},
									{
										type: 'STRING',
										value: '+'
									}
								]
							},
							{
								type: 'BLANK'
							}
						]
					}
				},
				{
					type: 'FIELD',
					name: 'readonly',
					content: {
						type: 'SYMBOL',
						name: '_kw_readonly'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		tuple_type_members: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: '_tuple_type_member'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'STRING',
								value: ','
							},
							{
								type: 'FIELD',
								name: 'item',
								content: {
									type: 'SYMBOL',
									name: '_tuple_type_member'
								},
								annotations: {
									fieldSource: 'enriched'
								}
							}
						]
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: ','
						},
						{
							type: 'BLANK'
						}
					]
				}
			],
			annotations: {
				hoisted: true
			}
		},
		import_statement_arm: {
			type: 'BLANK'
		},
		import_clause_group: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: ','
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'namespace_import',
							annotations: {
								variant: 'namespace_import',
								variantOf: 'import_clause_group',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'named_imports',
							annotations: {
								variant: 'named_imports',
								variantOf: 'import_clause_group',
								definedBy: 'enrich'
							}
						}
					]
				}
			],
			annotations: {
				hoisted: true
			}
		},
		import_clause_arm: {
			type: 'BLANK'
		},
		import_specifier_arm: {
			type: 'BLANK'
		},
		using_declaration_arm: {
			type: 'BLANK'
		},
		catch_clause_group: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'FIELD',
					name: 'parameter',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'identifier'
							},
							{
								type: 'SYMBOL',
								name: '_destructuring_pattern'
							}
						]
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'type',
							content: {
								type: 'SYMBOL',
								name: 'type_annotation'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'STRING',
					value: ')'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		parenthesized_expression_arm: {
			type: 'BLANK'
		},
		class_heritage_arm: {
			type: 'BLANK'
		},
		binary_expression_arm: {
			type: 'BLANK'
		},
		jsx_start_opening_element_arm: {
			type: 'BLANK'
		},
		ambient_declaration_arm: {
			type: 'BLANK'
		},
		index_signature_arm: {
			type: 'BLANK'
		},
		_kind: {
			type: 'CHOICE',
			members: [
				{
					type: 'STRING',
					value: 'let',
					annotations: {
						variantOf: '_kind',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'const',
					annotations: {
						variantOf: '_kind',
						definedBy: 'enrich'
					}
				}
			]
		},
		__for_header_operator: {
			type: 'CHOICE',
			members: [
				{
					type: 'STRING',
					value: 'in',
					annotations: {
						variantOf: '__for_header_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'of',
					annotations: {
						variantOf: '__for_header_operator',
						definedBy: 'enrich'
					}
				}
			]
		},
		_get_accessor_signature: {
			type: 'SYMBOL',
			name: '_call_signature_get_accessor_signature'
		},
		_set_accessor_signature: {
			type: 'FIELD',
			name: 'parameter',
			content: {
				type: 'ALIAS',
				content: {
					type: 'SYMBOL',
					name: '_formal_parameters_set_accessor_signature'
				},
				named: true,
				value: 'setter_parameters'
			},
			annotations: {
				fieldSource: 'override'
			}
		},
		_for_initializer: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'for_initializer_let_const_kind',
					annotations: {
						variant: 'let_const_kind',
						variantOf: '_for_initializer'
					}
				},
				{
					type: 'SYMBOL',
					name: 'for_initializer_var_kind',
					annotations: {
						variant: 'var_kind',
						variantOf: '_for_initializer'
					}
				},
				{
					type: 'SYMBOL',
					name: 'for_initializer_using_kind',
					annotations: {
						variant: 'using_kind',
						variantOf: '_for_initializer'
					}
				}
			]
		},
		ambient_declaration_global: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'global'
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'statement_block'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		ambient_declaration_module: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: 'module'
					},
					{
						type: 'STRING',
						value: '.'
					},
					{
						type: 'FIELD',
						name: 'name',
						content: {
							type: 'SYMBOL',
							name: 'identifier'
						},
						annotations: {
							fieldSource: 'override'
						}
					},
					{
						type: 'STRING',
						value: ':'
					},
					{
						type: 'FIELD',
						name: 'type',
						content: {
							type: 'SYMBOL',
							name: 'type'
						},
						annotations: {
							fieldSource: 'override'
						}
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'terminator',
								content: {
									type: 'SYMBOL',
									name: '_semicolon'
								},
								annotations: {
									fieldSource: 'override'
								}
							},
							{
								type: 'BLANK'
							}
						]
					}
				]
			},
			value: 0
		},
		for_declaration: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'for_declaration_var_kind',
					annotations: {
						variant: 'var_kind',
						variantOf: 'for_declaration'
					}
				},
				{
					type: 'SYMBOL',
					name: 'for_declaration_let_const_kind',
					annotations: {
						variant: 'let_const_kind',
						variantOf: 'for_declaration'
					}
				},
				{
					type: 'SYMBOL',
					name: 'for_declaration_using_kind',
					annotations: {
						variant: 'using_kind',
						variantOf: 'for_declaration'
					}
				}
			]
		},
		for_binding: {
			type: 'FIELD',
			name: 'name',
			content: {
				type: 'SYMBOL',
				name: '_for_binding_name'
			},
			annotations: {
				fieldSource: 'override'
			}
		},
		object_type_content: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'CHOICE',
							members: [
								{
									type: 'STRING',
									value: ',',
									annotations: {
										variantOf: 'object_type_content',
										definedBy: 'enrich'
									}
								},
								{
									type: 'STRING',
									value: ';',
									annotations: {
										variantOf: 'object_type_content',
										definedBy: 'enrich'
									}
								}
							]
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'export_statement'
							},
							{
								type: 'SYMBOL',
								name: 'property_signature'
							},
							{
								type: 'SYMBOL',
								name: 'call_signature'
							},
							{
								type: 'SYMBOL',
								name: 'construct_signature'
							},
							{
								type: 'SYMBOL',
								name: 'index_signature'
							},
							{
								type: 'SYMBOL',
								name: 'method_signature'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'CHOICE',
								members: [
									{
										type: 'STRING',
										value: ',',
										annotations: {
											variantOf: 'object_type_content',
											definedBy: 'enrich'
										}
									},
									{
										type: 'STRING',
										value: ';',
										annotations: {
											variantOf: 'object_type_content',
											definedBy: 'enrich'
										}
									},
									{
										type: 'ALIAS',
										content: {
											type: 'SYMBOL',
											name: '_automatic_semicolon',
											annotations: {
												variant: 'automatic_semicolon',
												variantOf: 'object_type_content',
												definedBy: 'enrich'
											}
										},
										named: true,
										value: 'automatic_semicolon'
									}
								]
							},
							{
								type: 'FIELD',
								name: 'item',
								content: {
									type: 'CHOICE',
									members: [
										{
											type: 'SYMBOL',
											name: 'export_statement'
										},
										{
											type: 'SYMBOL',
											name: 'property_signature'
										},
										{
											type: 'SYMBOL',
											name: 'call_signature'
										},
										{
											type: 'SYMBOL',
											name: 'construct_signature'
										},
										{
											type: 'SYMBOL',
											name: 'index_signature'
										},
										{
											type: 'SYMBOL',
											name: 'method_signature'
										}
									]
								},
								annotations: {
									fieldSource: 'override'
								}
							}
						]
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'CHOICE',
							members: [
								{
									type: 'STRING',
									value: ',',
									annotations: {
										variantOf: 'object_type_content',
										definedBy: 'enrich'
									}
								},
								{
									type: 'STRING',
									value: ';',
									annotations: {
										variantOf: 'object_type_content',
										definedBy: 'enrich'
									}
								},
								{
									type: 'ALIAS',
									content: {
										type: 'SYMBOL',
										name: '_automatic_semicolon',
										annotations: {
											variant: 'automatic_semicolon',
											variantOf: 'object_type_content',
											definedBy: 'enrich'
										}
									},
									named: true,
									value: 'automatic_semicolon'
								}
							]
						},
						{
							type: 'BLANK'
						}
					]
				}
			]
		},
		_kw_expression: {
			type: 'BLANK'
		},
		_kw_value: {
			type: 'BLANK'
		},
		comment_line: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '//'
					},
					{
						type: 'PATTERN',
						value: '[^\\r\\n\\u2028\\u2029]*'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		comment_block: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '/*'
					},
					{
						type: 'PATTERN',
						value: '([^*]|\\*+[^*\\/])*\\**'
					},
					{
						type: 'STRING',
						value: '*/'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		literal_type_negative_number: {
			type: 'SYMBOL',
			name: '_number',
			annotations: {
				hoisted: true
			}
		},
		number_hex: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'radix_prefix',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'STRING',
									value: '0x'
								},
								{
									type: 'STRING',
									value: '0X'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					},
					{
						type: 'PATTERN',
						value: '[\\da-fA-F](_?[\\da-fA-F])*'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		number_float_point: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'integer',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'STRING',
									value: '0'
								},
								{
									type: 'SEQ',
									members: [
										{
											type: 'CHOICE',
											members: [
												{
													type: 'STRING',
													value: '0'
												},
												{
													type: 'BLANK'
												}
											]
										},
										{
											type: 'PATTERN',
											value: '[1-9]'
										},
										{
											type: 'CHOICE',
											members: [
												{
													type: 'SEQ',
													members: [
														{
															type: 'CHOICE',
															members: [
																{
																	type: 'STRING',
																	value: '_'
																},
																{
																	type: 'BLANK'
																}
															]
														},
														{
															type: 'PATTERN',
															value: '\\d(_?\\d)*'
														}
													]
												},
												{
													type: 'BLANK'
												}
											]
										}
									]
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					},
					{
						type: 'STRING',
						value: '.'
					},
					{
						type: 'FIELD',
						name: 'fraction',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'PATTERN',
									value: '\\d(_?\\d)*'
								},
								{
									type: 'BLANK'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'SEQ',
								members: [
									{
										type: 'FIELD',
										name: 'marker',
										content: {
											type: 'CHOICE',
											members: [
												{
													type: 'STRING',
													value: 'e'
												},
												{
													type: 'STRING',
													value: 'E'
												}
											]
										},
										annotations: {
											fieldSource: 'override'
										}
									},
									{
										type: 'SEQ',
										members: [
											{
												type: 'FIELD',
												name: 'exponent_sign',
												content: {
													type: 'CHOICE',
													members: [
														{
															type: 'CHOICE',
															members: [
																{
																	type: 'STRING',
																	value: '-'
																},
																{
																	type: 'STRING',
																	value: '+'
																}
															]
														},
														{
															type: 'BLANK'
														}
													]
												},
												annotations: {
													fieldSource: 'override'
												}
											},
											{
												type: 'FIELD',
												name: 'exponent',
												content: {
													type: 'PATTERN',
													value: '\\d(_?\\d)*'
												},
												annotations: {
													fieldSource: 'override'
												}
											}
										]
									}
								]
							},
							{
								type: 'BLANK'
							}
						]
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		number_float_leading_point: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '.'
					},
					{
						type: 'FIELD',
						name: 'fraction',
						content: {
							type: 'PATTERN',
							value: '\\d(_?\\d)*'
						},
						annotations: {
							fieldSource: 'override'
						}
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'SEQ',
								members: [
									{
										type: 'FIELD',
										name: 'marker',
										content: {
											type: 'CHOICE',
											members: [
												{
													type: 'STRING',
													value: 'e'
												},
												{
													type: 'STRING',
													value: 'E'
												}
											]
										},
										annotations: {
											fieldSource: 'override'
										}
									},
									{
										type: 'SEQ',
										members: [
											{
												type: 'FIELD',
												name: 'exponent_sign',
												content: {
													type: 'CHOICE',
													members: [
														{
															type: 'CHOICE',
															members: [
																{
																	type: 'STRING',
																	value: '-'
																},
																{
																	type: 'STRING',
																	value: '+'
																}
															]
														},
														{
															type: 'BLANK'
														}
													]
												},
												annotations: {
													fieldSource: 'override'
												}
											},
											{
												type: 'FIELD',
												name: 'exponent',
												content: {
													type: 'PATTERN',
													value: '\\d(_?\\d)*'
												},
												annotations: {
													fieldSource: 'override'
												}
											}
										]
									}
								]
							},
							{
								type: 'BLANK'
							}
						]
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		number_float_scientific: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'integer',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'STRING',
									value: '0'
								},
								{
									type: 'SEQ',
									members: [
										{
											type: 'CHOICE',
											members: [
												{
													type: 'STRING',
													value: '0'
												},
												{
													type: 'BLANK'
												}
											]
										},
										{
											type: 'PATTERN',
											value: '[1-9]'
										},
										{
											type: 'CHOICE',
											members: [
												{
													type: 'SEQ',
													members: [
														{
															type: 'CHOICE',
															members: [
																{
																	type: 'STRING',
																	value: '_'
																},
																{
																	type: 'BLANK'
																}
															]
														},
														{
															type: 'PATTERN',
															value: '\\d(_?\\d)*'
														}
													]
												},
												{
													type: 'BLANK'
												}
											]
										}
									]
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					},
					{
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'marker',
								content: {
									type: 'CHOICE',
									members: [
										{
											type: 'STRING',
											value: 'e'
										},
										{
											type: 'STRING',
											value: 'E'
										}
									]
								},
								annotations: {
									fieldSource: 'override'
								}
							},
							{
								type: 'SEQ',
								members: [
									{
										type: 'FIELD',
										name: 'exponent_sign',
										content: {
											type: 'CHOICE',
											members: [
												{
													type: 'CHOICE',
													members: [
														{
															type: 'STRING',
															value: '-'
														},
														{
															type: 'STRING',
															value: '+'
														}
													]
												},
												{
													type: 'BLANK'
												}
											]
										},
										annotations: {
											fieldSource: 'override'
										}
									},
									{
										type: 'FIELD',
										name: 'exponent',
										content: {
											type: 'PATTERN',
											value: '\\d(_?\\d)*'
										},
										annotations: {
											fieldSource: 'override'
										}
									}
								]
							}
						]
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		number_legacy_octal: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '0'
					},
					{
						type: 'PATTERN',
						value: '0*[1-7][0-7]*'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		number_decimal: {
			type: 'TOKEN',
			content: {
				type: 'PATTERN',
				value: '\\d(_?\\d)*'
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		number_binary: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'radix_prefix',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'STRING',
									value: '0b'
								},
								{
									type: 'STRING',
									value: '0B'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					},
					{
						type: 'PATTERN',
						value: '[0-1](_?[0-1])*'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		number_octal: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'radix_prefix',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'STRING',
									value: '0o'
								},
								{
									type: 'STRING',
									value: '0O'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					},
					{
						type: 'PATTERN',
						value: '[0-7](_?[0-7])*'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		number_bigint: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'number_bigint_hex',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'hex',
						variantOf: 'number_bigint'
					}
				},
				{
					type: 'SYMBOL',
					name: 'number_bigint_binary',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'binary',
						variantOf: 'number_bigint'
					}
				},
				{
					type: 'SYMBOL',
					name: 'number_bigint_octal',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'octal',
						variantOf: 'number_bigint'
					}
				},
				{
					type: 'SYMBOL',
					name: 'number_bigint_decimal',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'decimal',
						variantOf: 'number_bigint',
						default: true
					}
				}
			],
			annotations: {
				tokenForm: true
			}
		},
		_kw_radix_prefix: {
			type: 'BLANK'
		},
		_kw_integer: {
			type: 'BLANK'
		},
		_kw_fraction: {
			type: 'BLANK'
		},
		_kw_marker: {
			type: 'BLANK'
		},
		_kw_exponent_sign: {
			type: 'BLANK'
		},
		_kw_exponent: {
			type: 'BLANK'
		},
		number_bigint_hex: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'SEQ',
						members: [
							{
								type: 'CHOICE',
								members: [
									{
										type: 'STRING',
										value: '0x'
									},
									{
										type: 'STRING',
										value: '0X'
									}
								]
							},
							{
								type: 'PATTERN',
								value: '[\\da-fA-F](_?[\\da-fA-F])*'
							}
						]
					},
					{
						type: 'STRING',
						value: 'n'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		number_bigint_binary: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'SEQ',
						members: [
							{
								type: 'CHOICE',
								members: [
									{
										type: 'STRING',
										value: '0b'
									},
									{
										type: 'STRING',
										value: '0B'
									}
								]
							},
							{
								type: 'PATTERN',
								value: '[0-1](_?[0-1])*'
							}
						]
					},
					{
						type: 'STRING',
						value: 'n'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		number_bigint_octal: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'SEQ',
						members: [
							{
								type: 'CHOICE',
								members: [
									{
										type: 'STRING',
										value: '0o'
									},
									{
										type: 'STRING',
										value: '0O'
									}
								]
							},
							{
								type: 'PATTERN',
								value: '[0-7](_?[0-7])*'
							}
						]
					},
					{
						type: 'STRING',
						value: 'n'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		number_bigint_decimal: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'PATTERN',
						value: '\\d(_?\\d)*'
					},
					{
						type: 'STRING',
						value: 'n'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		binary_expression_in: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'left',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'expression'
								},
								{
									type: 'SYMBOL',
									name: 'private_property_identifier'
								}
							]
						}
					},
					{
						type: 'FIELD',
						name: 'operator',
						content: {
							type: 'STRING',
							value: 'in'
						}
					},
					{
						type: 'FIELD',
						name: 'right',
						content: {
							type: 'SYMBOL',
							name: 'expression'
						}
					}
				]
			},
			value: 'binary_relation',
			annotations: {
				hoisted: true
			}
		},
		binary_expression_default: {
			type: 'CHOICE',
			members: [
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							},
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'STRING',
									value: '&&'
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 'logical_and'
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							},
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'STRING',
									value: '||'
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 'logical_or'
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							},
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'STRING',
									value: '>>'
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 'binary_shift'
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							},
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'STRING',
									value: '>>>'
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 'binary_shift'
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							},
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'STRING',
									value: '<<'
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 'binary_shift'
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							},
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'STRING',
									value: '&'
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 'bitwise_and'
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							},
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'STRING',
									value: '^'
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 'bitwise_xor'
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							},
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'STRING',
									value: '|'
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 'bitwise_or'
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							},
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'STRING',
									value: '+'
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 'binary_plus'
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							},
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'STRING',
									value: '-'
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 'binary_plus'
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							},
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'STRING',
									value: '*'
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 'binary_times'
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							},
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'STRING',
									value: '/'
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 'binary_times'
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							},
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'STRING',
									value: '%'
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 'binary_times'
				},
				{
					type: 'PREC_RIGHT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							},
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'STRING',
									value: '**'
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 'binary_exp'
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							},
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'STRING',
									value: '<'
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 'binary_relation'
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							},
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'STRING',
									value: '<='
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 'binary_relation'
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							},
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'STRING',
									value: '=='
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 'binary_equality'
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							},
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'STRING',
									value: '==='
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 'binary_equality'
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							},
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'STRING',
									value: '!='
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 'binary_equality'
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							},
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'STRING',
									value: '!=='
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 'binary_equality'
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							},
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'STRING',
									value: '>='
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 'binary_relation'
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							},
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'STRING',
									value: '>'
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 'binary_relation'
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							},
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'STRING',
									value: '??'
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 'ternary'
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							},
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'STRING',
									value: 'instanceof'
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 'binary_relation'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_kw_properties: {
			type: 'BLANK'
		},
		_kw_cases: {
			type: 'BLANK'
		},
		_default_case_label: {
			type: 'STRING',
			value: 'default'
		},
		_kw_labels: {
			type: 'BLANK'
		},
		_empty_member: {
			type: 'STRING',
			value: ';'
		},
		_kw_terminator: {
			type: 'BLANK'
		},
		_kw_member: {
			type: 'BLANK'
		},
		_kw_members: {
			type: 'BLANK'
		},
		class_body_method: {
			type: 'BLANK'
		},
		class_body_member_method: {
			type: 'SEQ',
			members: [
				{
					type: 'REPEAT',
					content: {
						type: 'FIELD',
						name: 'decorator',
						content: {
							type: 'SYMBOL',
							name: 'decorator'
						}
					}
				},
				{
					type: 'SYMBOL',
					name: 'method_definition'
				},
				{
					type: 'FIELD',
					name: 'terminator',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_semicolon'
							},
							{
								type: 'BLANK'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		class_body_method_sig: {
			type: 'BLANK'
		},
		class_body_member_method_sig: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: 'method_signature'
				},
				{
					type: 'FIELD',
					name: 'terminator',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_function_signature_automatic_semicolon'
								},
								named: true,
								value: 'function_signature_automatic_semicolon'
							},
							{
								type: 'STRING',
								value: ','
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		class_body_declaration: {
			type: 'BLANK'
		},
		class_body_member_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'member',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'abstract_method_signature'
							},
							{
								type: 'SYMBOL',
								name: 'index_signature'
							},
							{
								type: 'SYMBOL',
								name: 'method_signature'
							},
							{
								type: 'SYMBOL',
								name: 'public_field_definition'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'FIELD',
					name: 'terminator',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_semicolon'
							},
							{
								type: 'STRING',
								value: ','
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_kw_namespace: {
			type: 'BLANK'
		},
		_kw_name: {
			type: 'BLANK'
		},
		_kw_type_annotation: {
			type: 'BLANK'
		},
		_kw_heritage: {
			type: 'BLANK'
		},
		_kw_attribute_kind: {
			type: 'BLANK'
		},
		index_signature_colon: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_index_signature_optional1',
							annotations: {
								symbolSource: 'group-lift'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'STRING',
					value: '['
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'name',
							content: {
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: 'identifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'declare'
										},
										named: true,
										value: 'identifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'namespace'
										},
										named: true,
										value: 'identifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'type'
										},
										named: true,
										value: 'identifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'public'
										},
										named: true,
										value: 'identifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'private'
										},
										named: true,
										value: 'identifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'protected'
										},
										named: true,
										value: 'identifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'override'
										},
										named: true,
										value: 'identifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'readonly'
										},
										named: true,
										value: 'identifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'module'
										},
										named: true,
										value: 'identifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'any'
										},
										named: true,
										value: 'identifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'number'
										},
										named: true,
										value: 'identifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'boolean'
										},
										named: true,
										value: 'identifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'string'
										},
										named: true,
										value: 'identifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'symbol'
										},
										named: true,
										value: 'identifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'export'
										},
										named: true,
										value: 'identifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'object'
										},
										named: true,
										value: 'identifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'new'
										},
										named: true,
										value: 'identifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'readonly'
										},
										named: true,
										value: 'identifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'get'
										},
										named: true,
										value: 'identifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'set'
										},
										named: true,
										value: 'identifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'async'
										},
										named: true,
										value: 'identifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'await'
										},
										named: true,
										value: 'identifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'static'
										},
										named: true,
										value: 'identifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'export'
										},
										named: true,
										value: 'identifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'let'
										},
										named: true,
										value: 'identifier'
									}
								]
							}
						},
						{
							type: 'STRING',
							value: ':'
						},
						{
							type: 'FIELD',
							name: 'index_type',
							content: {
								type: 'SYMBOL',
								name: 'type'
							}
						}
					],
					annotations: {
						hoisted: true
					}
				},
				{
					type: 'STRING',
					value: ']'
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'type_annotation'
							},
							{
								type: 'SYMBOL',
								name: 'omitting_type_annotation'
							},
							{
								type: 'SYMBOL',
								name: 'adding_type_annotation'
							},
							{
								type: 'SYMBOL',
								name: 'opting_type_annotation'
							}
						]
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		index_signature_mapped_type_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_index_signature_optional1',
							annotations: {
								symbolSource: 'group-lift'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'STRING',
					value: '['
				},
				{
					type: 'SYMBOL',
					name: 'mapped_type_clause',
					annotations: {
						variant: 'mapped_type_clause',
						variantOf: 'index_signature',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: ']'
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'type_annotation'
							},
							{
								type: 'SYMBOL',
								name: 'omitting_type_annotation'
							},
							{
								type: 'SYMBOL',
								name: 'adding_type_annotation'
							},
							{
								type: 'SYMBOL',
								name: 'opting_type_annotation'
							}
						]
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		import_statement_clause_from: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: 'import_clause'
				},
				{
					type: 'SYMBOL',
					name: '_from_clause'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_kw_type_keyword: {
			type: 'BLANK'
		},
		_kw_from_clause: {
			type: 'BLANK'
		},
		_kw_left: {
			type: 'BLANK'
		},
		_kw_right: {
			type: 'BLANK'
		},
		_kw_declarators: {
			type: 'BLANK'
		},
		_kw_type: {
			type: 'STRING',
			value: 'type'
		},
		_kw_index_type: {
			type: 'BLANK'
		},
		_kw_operator: {
			type: 'BLANK'
		},
		_kw_override: {
			type: 'BLANK'
		},
		_kw_optional: {
			type: 'STRING',
			value: '?'
		},
		yield_expression_delegate: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '*'
					},
					{
						type: 'SYMBOL',
						name: 'expression'
					}
				],
				annotations: {
					variantOf: 'yield_expression',
					definedBy: 'enrich',
					hoisted: true
				}
			},
			value: 0
		},
		_optional_chain_marker: {
			type: 'STRING',
			value: '?.'
		},
		_kw_optional_chain: {
			type: 'BLANK'
		},
		import_specifier_name: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'type_keyword',
							content: {
								type: 'CHOICE',
								members: [
									{
										type: 'STRING',
										value: 'type'
									},
									{
										type: 'STRING',
										value: 'typeof'
									}
								]
							},
							annotations: {
								fieldSource: 'override'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: '_import_identifier'
					},
					annotations: {
						variantOf: 'import_specifier',
						definedBy: 'enrich'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		import_specifier_as: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'type_keyword',
							content: {
								type: 'CHOICE',
								members: [
									{
										type: 'STRING',
										value: 'type'
									},
									{
										type: 'STRING',
										value: 'typeof'
									}
								]
							},
							annotations: {
								fieldSource: 'override'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'name',
							content: {
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: '_module_export_name'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'type'
										},
										named: true,
										value: 'identifier'
									}
								]
							}
						},
						{
							type: 'STRING',
							value: 'as'
						},
						{
							type: 'FIELD',
							name: 'alias',
							content: {
								type: 'SYMBOL',
								name: '_import_identifier'
							}
						}
					],
					annotations: {
						hoisted: true
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		parenthesized_expression_typed: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'SYMBOL',
							name: 'expression'
						},
						{
							type: 'FIELD',
							name: 'type',
							content: {
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: 'type_annotation'
									},
									{
										type: 'BLANK'
									}
								]
							}
						}
					],
					annotations: {
						hoisted: true
					}
				},
				{
					type: 'STRING',
					value: ')'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		parenthesized_expression_sequence: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'SYMBOL',
					name: 'sequence_expression',
					annotations: {
						variant: 'sequence_expression',
						variantOf: 'parenthesized_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: ')'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		export_statement_default: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'export_statement_default_from',
					annotations: {
						variant: 'from',
						variantOf: 'export_statement_default'
					}
				},
				{
					type: 'SYMBOL',
					name: 'export_statement_default_declaration',
					annotations: {
						variant: 'declaration',
						variantOf: 'export_statement_default'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		export_statement_equals_export: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'export'
				},
				{
					type: 'STRING',
					value: '='
				},
				{
					type: 'FIELD',
					name: 'expression',
					content: {
						type: 'SYMBOL',
						name: 'expression'
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'FIELD',
					name: 'terminator',
					content: {
						type: 'SYMBOL',
						name: '_semicolon'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		export_statement_namespace_export: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'export'
				},
				{
					type: 'STRING',
					value: 'as'
				},
				{
					type: 'STRING',
					value: 'namespace'
				},
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: 'identifier'
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'FIELD',
					name: 'terminator',
					content: {
						type: 'SYMBOL',
						name: '_semicolon'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		call_expression_call: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'function',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'expression'
								},
								{
									type: 'SYMBOL',
									name: 'import'
								}
							]
						}
					},
					{
						type: 'FIELD',
						name: 'type_arguments',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'type_arguments'
								},
								{
									type: 'BLANK'
								}
							]
						}
					},
					{
						type: 'FIELD',
						name: 'arguments',
						content: {
							type: 'SYMBOL',
							name: 'arguments'
						}
					}
				]
			},
			value: 'call',
			annotations: {
				hoisted: true
			}
		},
		call_expression_template_call: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'function',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'primary_expression'
								},
								{
									type: 'SYMBOL',
									name: 'new_expression'
								}
							]
						}
					},
					{
						type: 'FIELD',
						name: 'arguments',
						content: {
							type: 'SYMBOL',
							name: 'template_string'
						}
					}
				]
			},
			value: 'template_call',
			annotations: {
				hoisted: true
			}
		},
		call_expression_member: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'function',
						content: {
							type: 'SYMBOL',
							name: 'primary_expression'
						}
					},
					{
						type: 'STRING',
						value: '?.'
					},
					{
						type: 'FIELD',
						name: 'type_arguments',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'type_arguments'
								},
								{
									type: 'BLANK'
								}
							]
						}
					},
					{
						type: 'FIELD',
						name: 'arguments',
						content: {
							type: 'SYMBOL',
							name: 'arguments'
						}
					}
				]
			},
			value: 'member',
			annotations: {
				hoisted: true
			}
		},
		string_double: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '"'
				},
				{
					type: 'FIELD',
					name: 'elements',
					content: {
						type: 'REPEAT',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'ALIAS',
									content: {
										type: 'SYMBOL',
										name: 'unescaped_double_string_fragment'
									},
									named: true,
									value: 'string_fragment'
								},
								{
									type: 'SYMBOL',
									name: 'escape_sequence'
								}
							]
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'IMMEDIATE_TOKEN',
					content: {
						type: 'STRING',
						value: '"'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		string_single: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: "'"
				},
				{
					type: 'FIELD',
					name: 'elements',
					content: {
						type: 'REPEAT',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'ALIAS',
									content: {
										type: 'SYMBOL',
										name: 'unescaped_single_string_fragment'
									},
									named: true,
									value: 'string_fragment'
								},
								{
									type: 'SYMBOL',
									name: 'escape_sequence'
								}
							]
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'IMMEDIATE_TOKEN',
					content: {
						type: 'STRING',
						value: "'"
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		update_expression_postfix: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'argument',
						content: {
							type: 'SYMBOL',
							name: 'expression'
						}
					},
					{
						type: 'FIELD',
						name: 'operator',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'STRING',
									value: '++'
								},
								{
									type: 'STRING',
									value: '--'
								}
							]
						}
					}
				]
			},
			value: 0,
			annotations: {
				hoisted: true
			}
		},
		update_expression_prefix: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'operator',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'STRING',
									value: '++'
								},
								{
									type: 'STRING',
									value: '--'
								}
							]
						}
					},
					{
						type: 'FIELD',
						name: 'argument',
						content: {
							type: 'SYMBOL',
							name: 'expression'
						}
					}
				]
			},
			value: 0,
			annotations: {
				hoisted: true
			}
		},
		arrow_function_parameter: {
			type: 'FIELD',
			name: 'parameter',
			content: {
				type: 'CHOICE',
				members: [
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'declare'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'namespace'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'type'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'public'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'private'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'protected'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'override'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'readonly'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'module'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'any'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'number'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'boolean'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'string'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'symbol'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'export'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'object'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'new'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'readonly'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'get'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'set'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'async'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'await'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'static'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'export'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'ALIAS',
						content: {
							type: 'STRING',
							value: 'let'
						},
						named: true,
						value: 'identifier'
					},
					{
						type: 'SYMBOL',
						name: 'identifier'
					}
				]
			},
			annotations: {
				hoisted: true
			}
		},
		class_heritage_extends_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'extends_clause',
					content: {
						type: 'SYMBOL',
						name: 'extends_clause'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'implements_clause'
						},
						{
							type: 'BLANK'
						}
					]
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_kw_types: {
			type: 'BLANK'
		},
		import_clause_default_import: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: '_import_identifier'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'import_clause_group',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'import_clause_group',
								variantOf: 'import_clause_default_import',
								definedBy: 'enrich'
							}
						},
						{
							type: 'BLANK'
						}
					]
				}
			],
			annotations: {
				hoisted: true
			}
		},
		export_statement_default_from: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'export'
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_kw_type'
							},
							{
								type: 'BLANK'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'export_statement_default_from_star_from',
							annotations: {
								variant: 'star_from',
								variantOf: 'export_statement_default_from'
							}
						},
						{
							type: 'SYMBOL',
							name: 'export_statement_default_from_ns_from',
							annotations: {
								variant: 'ns_from',
								variantOf: 'export_statement_default_from'
							}
						},
						{
							type: 'SYMBOL',
							name: 'export_statement_default_from_clause_from',
							annotations: {
								variant: 'clause_from',
								variantOf: 'export_statement_default_from'
							}
						}
					]
				},
				{
					type: 'FIELD',
					name: 'terminator',
					content: {
						type: 'SYMBOL',
						name: '_semicolon'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		export_statement_default_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'REPEAT',
					content: {
						type: 'FIELD',
						name: 'decorator',
						content: {
							type: 'SYMBOL',
							name: 'decorator'
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				},
				{
					type: 'STRING',
					value: 'export'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_declaration_without_using',
							annotations: {
								variant: 'declaration_without_using',
								variantOf: 'export_statement_default_declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'export_statement_default_declaration_default_kw',
							annotations: {
								variant: 'default_kw',
								variantOf: 'export_statement_default_declaration'
							}
						}
					]
				}
			],
			annotations: {
				hoisted: true
			}
		},
		export_statement_default_from_star_from: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '*'
				},
				{
					type: 'SYMBOL',
					name: '_from_clause'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		export_statement_default_from_ns_from: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: 'namespace_export'
				},
				{
					type: 'SYMBOL',
					name: '_from_clause'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		export_statement_default_from_clause_from: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: 'export_clause'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_from_clause'
						},
						{
							type: 'BLANK'
						}
					]
				}
			],
			annotations: {
				hoisted: true
			}
		},
		export_statement_default_declaration_default_kw: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'default'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_declaration_without_using',
							annotations: {
								variant: 'declaration_without_using',
								variantOf: 'export_statement_default_declaration_default_kw',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'export_statement_default_declaration_default_kw_value',
							annotations: {
								variant: 'value',
								variantOf: 'export_statement_default_declaration_default_kw'
							}
						}
					]
				}
			],
			annotations: {
				hoisted: true
			}
		},
		export_statement_default_declaration_default_kw_value: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'value',
					content: {
						type: 'SYMBOL',
						name: 'expression'
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'SYMBOL',
					name: '_semicolon'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		variable_declarator_plain: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'identifier'
							},
							{
								type: 'SYMBOL',
								name: '_destructuring_pattern'
							}
						]
					}
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'type_annotation'
							},
							{
								type: 'BLANK'
							}
						]
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_initializer'
						},
						{
							type: 'BLANK'
						}
					]
				}
			],
			annotations: {
				hoisted: true
			}
		},
		variable_declarator_definite: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'name',
						content: {
							type: 'SYMBOL',
							name: 'identifier'
						}
					},
					{
						type: 'STRING',
						value: '!'
					},
					{
						type: 'FIELD',
						name: 'type',
						content: {
							type: 'SYMBOL',
							name: 'type_annotation'
						}
					}
				]
			},
			value: 'declaration',
			annotations: {
				hoisted: true
			}
		},
		meta_property_new_target: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'new'
				},
				{
					type: 'STRING',
					value: '.'
				},
				{
					type: 'STRING',
					value: 'target'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		meta_property_import_meta: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'import'
				},
				{
					type: 'STRING',
					value: '.'
				},
				{
					type: 'STRING',
					value: 'meta'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_kw_children: {
			type: 'BLANK'
		},
		for_declaration_var_kind: {
			type: 'SYMBOL',
			name: '_for_header_arm1_for_declaration',
			annotations: {
				hoisted: true
			}
		},
		for_declaration_let_const_kind: {
			type: 'SYMBOL',
			name: '_for_header_arm2_for_declaration',
			annotations: {
				hoisted: true
			}
		},
		for_declaration_using_kind: {
			type: 'SYMBOL',
			name: '_for_header_arm3_for_declaration',
			annotations: {
				hoisted: true
			}
		},
		for_initializer_let_const_kind: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'kind',
					content: {
						type: 'SYMBOL',
						name: '_kind'
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'declarators',
							content: {
								type: 'SYMBOL',
								name: 'variable_declarator'
							},
							annotations: {
								fieldSource: 'override'
							}
						},
						{
							type: 'REPEAT',
							content: {
								type: 'SEQ',
								members: [
									{
										type: 'STRING',
										value: ','
									},
									{
										type: 'FIELD',
										name: 'declarators',
										content: {
											type: 'SYMBOL',
											name: 'variable_declarator'
										},
										annotations: {
											fieldSource: 'override'
										}
									}
								]
							}
						}
					]
				}
			],
			annotations: {
				hoisted: true
			}
		},
		for_initializer_var_kind: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'var'
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'declarators',
							content: {
								type: 'SYMBOL',
								name: 'variable_declarator'
							},
							annotations: {
								fieldSource: 'override'
							}
						},
						{
							type: 'REPEAT',
							content: {
								type: 'SEQ',
								members: [
									{
										type: 'STRING',
										value: ','
									},
									{
										type: 'FIELD',
										name: 'declarators',
										content: {
											type: 'SYMBOL',
											name: 'variable_declarator'
										},
										annotations: {
											fieldSource: 'override'
										}
									}
								]
							}
						}
					]
				}
			],
			annotations: {
				hoisted: true
			}
		},
		for_initializer_using_kind: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'await',
							content: {
								type: 'SYMBOL',
								name: '_kw_await'
							},
							annotations: {
								fieldSource: 'override'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'STRING',
					value: 'using'
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'declarators',
							content: {
								type: 'SYMBOL',
								name: 'variable_declarator'
							},
							annotations: {
								fieldSource: 'override'
							}
						},
						{
							type: 'REPEAT',
							content: {
								type: 'SEQ',
								members: [
									{
										type: 'STRING',
										value: ','
									},
									{
										type: 'FIELD',
										name: 'declarators',
										content: {
											type: 'SYMBOL',
											name: 'variable_declarator'
										},
										annotations: {
											fieldSource: 'override'
										}
									}
								]
							}
						}
					]
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_call_signature_get_accessor_signature: {
			type: 'SEQ',
			members: [
				{
					type: 'BLANK'
				},
				{
					type: 'FIELD',
					name: 'parameters',
					content: {
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_formal_parameters_get_accessor_signature'
						},
						named: true,
						value: 'formal_parameters'
					}
				},
				{
					type: 'FIELD',
					name: 'return_type',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: 'type_annotation'
									},
									{
										type: 'SYMBOL',
										name: 'asserts_annotation'
									},
									{
										type: 'SYMBOL',
										name: 'type_predicate_annotation'
									}
								]
							},
							{
								type: 'BLANK'
							}
						]
					}
				}
			]
		},
		_formal_parameters_get_accessor_signature: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'BLANK'
				},
				{
					type: 'STRING',
					value: ')'
				}
			]
		},
		_formal_parameters_set_accessor_signature: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'parameter',
							content: {
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_required_parameter_set_accessor_signature'
								},
								named: true,
								value: 'setter_parameter'
							},
							annotations: {
								fieldSource: 'override'
							}
						},
						{
							type: 'CHOICE',
							members: [
								{
									type: 'FIELD',
									name: 'trailing_comma',
									content: {
										type: 'SYMBOL',
										name: '_kw_trailing_comma'
									},
									annotations: {
										fieldSource: 'override'
									}
								},
								{
									type: 'BLANK'
								}
							]
						}
					]
				},
				{
					type: 'STRING',
					value: ')'
				}
			]
		},
		_required_parameter_set_accessor_signature: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: '_parameter_name_set_accessor_signature'
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'type_annotation'
							},
							{
								type: 'BLANK'
							}
						]
					}
				},
				{
					type: 'BLANK'
				}
			]
		},
		_parameter_name_set_accessor_signature: {
			type: 'SEQ',
			members: [
				{
					type: 'REPEAT',
					content: {
						type: 'FIELD',
						name: 'decorator',
						content: {
							type: 'SYMBOL',
							name: 'decorator'
						}
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'accessibility_modifier'
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'override',
							content: {
								type: 'SYMBOL',
								name: 'override_modifier'
							},
							annotations: {
								fieldSource: 'override'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'readonly',
							content: {
								type: 'SYMBOL',
								name: '_kw_readonly'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'FIELD',
					name: 'pattern',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_pattern_0_set_accessor_signature'
							},
							{
								type: 'SYMBOL',
								name: 'this'
							}
						]
					}
				}
			]
		},
		_pattern_0_set_accessor_signature: {
			type: 'ALIAS',
			content: {
				type: 'SYMBOL',
				name: '_lhs_expression'
			},
			named: true,
			value: 'lhs_expression',
			annotations: {
				aliasSource: 'visible-group'
			}
		},
		_kw_trailing_comma: {
			type: 'STRING',
			value: ','
		},
		_case_clause_statement: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'debugger_statement',
					annotations: {
						variant: 'debugger',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'expression_statement',
					annotations: {
						variant: 'expression',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: '_case_clause_declaration',
					annotations: {
						variant: 'case_clause',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'statement_block',
					annotations: {
						variant: 'block',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'if_statement',
					annotations: {
						variant: 'if',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'switch_statement',
					annotations: {
						variant: 'switch',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'for_statement',
					annotations: {
						variant: 'for',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'for_in_statement',
					annotations: {
						variant: 'for_in',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'while_statement',
					annotations: {
						variant: 'while',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'do_statement',
					annotations: {
						variant: 'do',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'try_statement',
					annotations: {
						variant: 'try',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'with_statement',
					annotations: {
						variant: 'with',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'break_statement',
					annotations: {
						variant: 'break',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'continue_statement',
					annotations: {
						variant: 'continue',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'return_statement',
					annotations: {
						variant: 'return',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'throw_statement',
					annotations: {
						variant: 'throw',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'empty_statement',
					annotations: {
						variant: 'empty',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'labeled_statement',
					annotations: {
						variant: 'labeled',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				}
			]
		},
		_case_clause_declaration: {
			type: 'CHOICE',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'function_declaration',
							annotations: {
								variant: 'function',
								variantOf: 'declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'generator_function_declaration',
							annotations: {
								variant: 'generator_function',
								variantOf: 'declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'class_declaration',
							annotations: {
								variant: 'class',
								variantOf: 'declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'lexical_declaration',
							annotations: {
								variant: 'lexical',
								variantOf: 'declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'variable_declaration',
							annotations: {
								variant: 'variable',
								variantOf: 'declaration',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'SYMBOL',
					name: 'function_signature',
					annotations: {
						variant: 'function_signature',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'abstract_class_declaration',
					annotations: {
						variant: 'abstract_class',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'module',
					annotations: {
						variant: 'module',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'PREC',
					content: {
						type: 'SYMBOL',
						name: 'internal_module',
						annotations: {
							variant: 'internal_module',
							variantOf: 'declaration',
							definedBy: 'enrich'
						}
					},
					value: 'declaration'
				},
				{
					type: 'SYMBOL',
					name: 'type_alias_declaration',
					annotations: {
						variant: 'type_alias',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'enum_declaration',
					annotations: {
						variant: 'enum',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'interface_declaration',
					annotations: {
						variant: 'interface',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'ambient_declaration',
					annotations: {
						variant: 'ambient',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				}
			]
		},
		_declaration_without_using: {
			type: 'CHOICE',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'function_declaration',
							annotations: {
								variant: 'function',
								variantOf: 'declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'generator_function_declaration',
							annotations: {
								variant: 'generator_function',
								variantOf: 'declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'class_declaration',
							annotations: {
								variant: 'class',
								variantOf: 'declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'lexical_declaration',
							annotations: {
								variant: 'lexical',
								variantOf: 'declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'variable_declaration',
							annotations: {
								variant: 'variable',
								variantOf: 'declaration',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'SYMBOL',
					name: 'function_signature',
					annotations: {
						variant: 'function_signature',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'abstract_class_declaration',
					annotations: {
						variant: 'abstract_class',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'module',
					annotations: {
						variant: 'module',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'PREC',
					content: {
						type: 'SYMBOL',
						name: 'internal_module',
						annotations: {
							variant: 'internal_module',
							variantOf: 'declaration',
							definedBy: 'enrich'
						}
					},
					value: 'declaration'
				},
				{
					type: 'SYMBOL',
					name: 'type_alias_declaration',
					annotations: {
						variant: 'type_alias',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'enum_declaration',
					annotations: {
						variant: 'enum',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'interface_declaration',
					annotations: {
						variant: 'interface',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'import_alias',
					annotations: {
						variant: 'import_alias',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'ambient_declaration',
					annotations: {
						variant: 'ambient',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				}
			]
		},
		_single_statement: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'debugger_statement',
					annotations: {
						variant: 'debugger',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'expression_statement',
					annotations: {
						variant: 'expression',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: '_single_statement_declaration',
					annotations: {
						variant: 'single_declaration',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'statement_block',
					annotations: {
						variant: 'block',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'if_statement',
					annotations: {
						variant: 'if',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'switch_statement',
					annotations: {
						variant: 'switch',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'for_statement',
					annotations: {
						variant: 'for',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'for_in_statement',
					annotations: {
						variant: 'for_in',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'while_statement',
					annotations: {
						variant: 'while',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'do_statement',
					annotations: {
						variant: 'do',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'try_statement',
					annotations: {
						variant: 'try',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'with_statement',
					annotations: {
						variant: 'with',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'break_statement',
					annotations: {
						variant: 'break',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'continue_statement',
					annotations: {
						variant: 'continue',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'return_statement',
					annotations: {
						variant: 'return',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'throw_statement',
					annotations: {
						variant: 'throw',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'empty_statement',
					annotations: {
						variant: 'empty',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'labeled_statement',
					annotations: {
						variant: 'labeled',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				}
			]
		},
		_if_consequence: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'debugger_statement',
					annotations: {
						variant: 'debugger',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'expression_statement',
					annotations: {
						variant: 'expression',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: '_single_statement_declaration',
					annotations: {
						variant: 'single_declaration',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'statement_block',
					annotations: {
						variant: 'block',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'if_statement',
					annotations: {
						variant: 'if',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'switch_statement',
					annotations: {
						variant: 'switch',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'for_statement',
					annotations: {
						variant: 'for',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'for_in_statement',
					annotations: {
						variant: 'for_in',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'while_statement',
					annotations: {
						variant: 'while',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'do_statement',
					annotations: {
						variant: 'do',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'try_statement',
					annotations: {
						variant: 'try',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'with_statement',
					annotations: {
						variant: 'with',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'break_statement',
					annotations: {
						variant: 'break',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'continue_statement',
					annotations: {
						variant: 'continue',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'return_statement',
					annotations: {
						variant: 'return',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'throw_statement',
					annotations: {
						variant: 'throw',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'labeled_statement',
					annotations: {
						variant: 'labeled',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				}
			]
		},
		_single_statement_declaration: {
			type: 'CHOICE',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'function_declaration',
							annotations: {
								variant: 'function',
								variantOf: 'declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'generator_function_declaration',
							annotations: {
								variant: 'generator_function',
								variantOf: 'declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'class_declaration',
							annotations: {
								variant: 'class',
								variantOf: 'declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'variable_declaration',
							annotations: {
								variant: 'variable',
								variantOf: 'declaration',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'SYMBOL',
					name: 'function_signature',
					annotations: {
						variant: 'function_signature',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'abstract_class_declaration',
					annotations: {
						variant: 'abstract_class',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'enum_declaration',
					annotations: {
						variant: 'enum',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				}
			]
		},
		_statement_without_declaration: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'debugger_statement',
					annotations: {
						variant: 'debugger',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'expression_statement',
					annotations: {
						variant: 'expression',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'statement_block',
					annotations: {
						variant: 'block',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'if_statement',
					annotations: {
						variant: 'if',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'switch_statement',
					annotations: {
						variant: 'switch',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'for_statement',
					annotations: {
						variant: 'for',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'for_in_statement',
					annotations: {
						variant: 'for_in',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'while_statement',
					annotations: {
						variant: 'while',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'do_statement',
					annotations: {
						variant: 'do',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'try_statement',
					annotations: {
						variant: 'try',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'with_statement',
					annotations: {
						variant: 'with',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'break_statement',
					annotations: {
						variant: 'break',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'continue_statement',
					annotations: {
						variant: 'continue',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'return_statement',
					annotations: {
						variant: 'return',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'throw_statement',
					annotations: {
						variant: 'throw',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'empty_statement',
					annotations: {
						variant: 'empty',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'labeled_statement',
					annotations: {
						variant: 'labeled',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				}
			]
		},
		_kw_accessor_kind_star: {
			type: 'STRING',
			value: '*'
		},
		_kw_accessor_kind_get: {
			type: 'STRING',
			value: 'get'
		},
		_kw_accessor_kind_set: {
			type: 'STRING',
			value: 'set'
		},
		method_definition_plain: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'accessibility_modifier',
								content: {
									type: 'SYMBOL',
									name: 'accessibility_modifier'
								},
								annotations: {
									fieldSource: 'enriched'
								}
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'static',
								content: {
									type: 'SYMBOL',
									name: '_kw_static'
								},
								annotations: {
									fieldSource: 'enriched'
								}
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'override',
								content: {
									type: 'SYMBOL',
									name: 'override_modifier'
								},
								annotations: {
									fieldSource: 'override'
								}
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'readonly',
								content: {
									type: 'SYMBOL',
									name: '_kw_readonly'
								},
								annotations: {
									fieldSource: 'enriched'
								}
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'async',
								content: {
									type: 'SYMBOL',
									name: '_kw_async'
								},
								annotations: {
									fieldSource: 'enriched'
								}
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'accessor_kind',
								content: {
									type: 'SYMBOL',
									name: '_kw_accessor_kind_star'
								},
								annotations: {
									fieldSource: 'override'
								}
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'FIELD',
						name: 'name',
						content: {
							type: 'SYMBOL',
							name: '_property_name'
						}
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'optional',
								content: {
									type: 'SYMBOL',
									name: '_kw_optional'
								},
								annotations: {
									fieldSource: 'override'
								}
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'SYMBOL',
						name: '_call_signature'
					},
					{
						type: 'FIELD',
						name: 'body',
						content: {
							type: 'SYMBOL',
							name: 'statement_block'
						}
					}
				],
				annotations: {
					hoisted: true
				}
			},
			value: 0
		},
		method_definition_getter: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'accessibility_modifier',
								content: {
									type: 'SYMBOL',
									name: 'accessibility_modifier'
								},
								annotations: {
									fieldSource: 'enriched'
								}
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'static',
								content: {
									type: 'SYMBOL',
									name: '_kw_static'
								},
								annotations: {
									fieldSource: 'enriched'
								}
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'override',
								content: {
									type: 'SYMBOL',
									name: 'override_modifier'
								},
								annotations: {
									fieldSource: 'override'
								}
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'BLANK'
					},
					{
						type: 'BLANK'
					},
					{
						type: 'FIELD',
						name: 'accessor_kind',
						content: {
							type: 'SYMBOL',
							name: '_kw_accessor_kind_get'
						},
						annotations: {
							fieldSource: 'override'
						}
					},
					{
						type: 'FIELD',
						name: 'name',
						content: {
							type: 'SYMBOL',
							name: '_property_name'
						}
					},
					{
						type: 'BLANK'
					},
					{
						type: 'SYMBOL',
						name: '_get_accessor_signature'
					},
					{
						type: 'FIELD',
						name: 'body',
						content: {
							type: 'SYMBOL',
							name: 'statement_block'
						}
					}
				],
				annotations: {
					hoisted: true
				}
			},
			value: 0
		},
		method_definition_setter: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'accessibility_modifier',
								content: {
									type: 'SYMBOL',
									name: 'accessibility_modifier'
								},
								annotations: {
									fieldSource: 'enriched'
								}
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'static',
								content: {
									type: 'SYMBOL',
									name: '_kw_static'
								},
								annotations: {
									fieldSource: 'enriched'
								}
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'override',
								content: {
									type: 'SYMBOL',
									name: 'override_modifier'
								},
								annotations: {
									fieldSource: 'override'
								}
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'BLANK'
					},
					{
						type: 'BLANK'
					},
					{
						type: 'FIELD',
						name: 'accessor_kind',
						content: {
							type: 'SYMBOL',
							name: '_kw_accessor_kind_set'
						},
						annotations: {
							fieldSource: 'override'
						}
					},
					{
						type: 'FIELD',
						name: 'name',
						content: {
							type: 'SYMBOL',
							name: '_property_name'
						}
					},
					{
						type: 'BLANK'
					},
					{
						type: 'SYMBOL',
						name: '_set_accessor_signature'
					},
					{
						type: 'FIELD',
						name: 'body',
						content: {
							type: 'SYMBOL',
							name: 'statement_block'
						}
					}
				],
				annotations: {
					hoisted: true
				}
			},
			value: 0
		},
		method_signature_plain: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'accessibility_modifier',
							content: {
								type: 'SYMBOL',
								name: 'accessibility_modifier'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'static',
							content: {
								type: 'SYMBOL',
								name: '_kw_static'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'override',
							content: {
								type: 'SYMBOL',
								name: 'override_modifier'
							},
							annotations: {
								fieldSource: 'override'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'readonly',
							content: {
								type: 'SYMBOL',
								name: '_kw_readonly'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'async',
							content: {
								type: 'SYMBOL',
								name: '_kw_async'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'accessor_kind',
							content: {
								type: 'SYMBOL',
								name: '_kw_accessor_kind_star'
							},
							annotations: {
								fieldSource: 'override'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: '_property_name'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'optional',
							content: {
								type: 'SYMBOL',
								name: '_kw_optional'
							},
							annotations: {
								fieldSource: 'override'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'SYMBOL',
					name: '_call_signature'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		method_signature_getter: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'accessibility_modifier',
							content: {
								type: 'SYMBOL',
								name: 'accessibility_modifier'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'static',
							content: {
								type: 'SYMBOL',
								name: '_kw_static'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'override',
							content: {
								type: 'SYMBOL',
								name: 'override_modifier'
							},
							annotations: {
								fieldSource: 'override'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'BLANK'
				},
				{
					type: 'BLANK'
				},
				{
					type: 'FIELD',
					name: 'accessor_kind',
					content: {
						type: 'SYMBOL',
						name: '_kw_accessor_kind_get'
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: '_property_name'
					}
				},
				{
					type: 'BLANK'
				},
				{
					type: 'SYMBOL',
					name: '_get_accessor_signature'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		method_signature_setter: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'accessibility_modifier',
							content: {
								type: 'SYMBOL',
								name: 'accessibility_modifier'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'static',
							content: {
								type: 'SYMBOL',
								name: '_kw_static'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'override',
							content: {
								type: 'SYMBOL',
								name: 'override_modifier'
							},
							annotations: {
								fieldSource: 'override'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'BLANK'
				},
				{
					type: 'BLANK'
				},
				{
					type: 'FIELD',
					name: 'accessor_kind',
					content: {
						type: 'SYMBOL',
						name: '_kw_accessor_kind_set'
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: '_property_name'
					}
				},
				{
					type: 'BLANK'
				},
				{
					type: 'SYMBOL',
					name: '_set_accessor_signature'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		abstract_method_signature_plain: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'accessibility_modifier',
							content: {
								type: 'SYMBOL',
								name: 'accessibility_modifier'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'STRING',
					value: 'abstract'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'override',
							content: {
								type: 'SYMBOL',
								name: 'override_modifier'
							},
							annotations: {
								fieldSource: 'override'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'accessor_kind',
							content: {
								type: 'SYMBOL',
								name: '_kw_accessor_kind_star'
							},
							annotations: {
								fieldSource: 'override'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: '_property_name'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'optional',
							content: {
								type: 'SYMBOL',
								name: '_kw_optional'
							},
							annotations: {
								fieldSource: 'override'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'SYMBOL',
					name: '_call_signature'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		abstract_method_signature_getter: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'accessibility_modifier',
							content: {
								type: 'SYMBOL',
								name: 'accessibility_modifier'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'STRING',
					value: 'abstract'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'override',
							content: {
								type: 'SYMBOL',
								name: 'override_modifier'
							},
							annotations: {
								fieldSource: 'override'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'FIELD',
					name: 'accessor_kind',
					content: {
						type: 'SYMBOL',
						name: '_kw_accessor_kind_get'
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: '_property_name'
					}
				},
				{
					type: 'BLANK'
				},
				{
					type: 'SYMBOL',
					name: '_get_accessor_signature'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		abstract_method_signature_setter: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'accessibility_modifier',
							content: {
								type: 'SYMBOL',
								name: 'accessibility_modifier'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'STRING',
					value: 'abstract'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'override',
							content: {
								type: 'SYMBOL',
								name: 'override_modifier'
							},
							annotations: {
								fieldSource: 'override'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'FIELD',
					name: 'accessor_kind',
					content: {
						type: 'SYMBOL',
						name: '_kw_accessor_kind_set'
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: '_property_name'
					}
				},
				{
					type: 'BLANK'
				},
				{
					type: 'SYMBOL',
					name: '_set_accessor_signature'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		public_field_definition_plain: {
			type: 'SEQ',
			members: [
				{
					type: 'REPEAT',
					content: {
						type: 'FIELD',
						name: 'decorator',
						content: {
							type: 'SYMBOL',
							name: 'decorator'
						}
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'CHOICE',
							members: [
								{
									type: 'SEQ',
									members: [
										{
											type: 'FIELD',
											name: 'declare',
											content: {
												type: 'SYMBOL',
												name: '_kw_declare'
											},
											annotations: {
												fieldSource: 'enriched'
											}
										},
										{
											type: 'CHOICE',
											members: [
												{
													type: 'FIELD',
													name: 'accessibility_modifier',
													content: {
														type: 'SYMBOL',
														name: 'accessibility_modifier'
													},
													annotations: {
														fieldSource: 'override'
													}
												},
												{
													type: 'BLANK'
												}
											]
										}
									],
									annotations: {
										variantOf: 'public_field_definition',
										definedBy: 'enrich'
									}
								},
								{
									type: 'SEQ',
									members: [
										{
											type: 'FIELD',
											name: 'accessibility_modifier',
											content: {
												type: 'SYMBOL',
												name: 'accessibility_modifier'
											},
											annotations: {
												fieldSource: 'override'
											}
										},
										{
											type: 'CHOICE',
											members: [
												{
													type: 'FIELD',
													name: 'declare',
													content: {
														type: 'SYMBOL',
														name: '_kw_declare'
													},
													annotations: {
														fieldSource: 'enriched'
													}
												},
												{
													type: 'BLANK'
												}
											]
										}
									],
									annotations: {
										variantOf: 'public_field_definition',
										definedBy: 'enrich'
									}
								}
							]
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SEQ',
							members: [
								{
									type: 'CHOICE',
									members: [
										{
											type: 'CHOICE',
											members: [
												{
													type: 'FIELD',
													name: 'static',
													content: {
														type: 'SYMBOL',
														name: '_kw_static'
													},
													annotations: {
														fieldSource: 'enriched'
													}
												},
												{
													type: 'FIELD',
													name: 'abstract',
													content: {
														type: 'SYMBOL',
														name: '_kw_abstract'
													},
													annotations: {
														fieldSource: 'enriched'
													}
												}
											]
										},
										{
											type: 'BLANK'
										}
									]
								},
								{
									type: 'CHOICE',
									members: [
										{
											type: 'FIELD',
											name: 'override',
											content: {
												type: 'SYMBOL',
												name: 'override_modifier'
											},
											annotations: {
												fieldSource: 'override'
											}
										},
										{
											type: 'BLANK'
										}
									]
								},
								{
									type: 'CHOICE',
									members: [
										{
											type: 'FIELD',
											name: 'readonly',
											content: {
												type: 'SYMBOL',
												name: '_kw_readonly'
											},
											annotations: {
												fieldSource: 'enriched'
											}
										},
										{
											type: 'BLANK'
										}
									]
								}
							],
							annotations: {
								variantOf: 'public_field_definition_plain',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SEQ',
							members: [
								{
									type: 'CHOICE',
									members: [
										{
											type: 'FIELD',
											name: 'readonly',
											content: {
												type: 'SYMBOL',
												name: '_kw_readonly'
											},
											annotations: {
												fieldSource: 'enriched'
											}
										},
										{
											type: 'BLANK'
										}
									]
								},
								{
									type: 'CHOICE',
									members: [
										{
											type: 'FIELD',
											name: 'abstract',
											content: {
												type: 'SYMBOL',
												name: '_kw_abstract'
											},
											annotations: {
												fieldSource: 'enriched'
											}
										},
										{
											type: 'BLANK'
										}
									]
								}
							],
							annotations: {
								variantOf: 'public_field_definition',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: '_property_name'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'optionality',
							content: {
								type: 'CHOICE',
								members: [
									{
										type: 'STRING',
										value: '?'
									},
									{
										type: 'STRING',
										value: '!'
									}
								]
							},
							annotations: {
								fieldSource: 'override'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'type_annotation'
							},
							{
								type: 'BLANK'
							}
						]
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_initializer'
						},
						{
							type: 'BLANK'
						}
					]
				}
			],
			annotations: {
				hoisted: true
			}
		},
		public_field_definition_accessor: {
			type: 'SEQ',
			members: [
				{
					type: 'REPEAT',
					content: {
						type: 'FIELD',
						name: 'decorator',
						content: {
							type: 'SYMBOL',
							name: 'decorator'
						}
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'accessibility_modifier',
							content: {
								type: 'SYMBOL',
								name: 'accessibility_modifier'
							},
							annotations: {
								fieldSource: 'override'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'CHOICE',
							members: [
								{
									type: 'FIELD',
									name: 'static',
									content: {
										type: 'SYMBOL',
										name: '_kw_static'
									},
									annotations: {
										fieldSource: 'override'
									}
								},
								{
									type: 'BLANK'
								}
							]
						},
						{
							type: 'CHOICE',
							members: [
								{
									type: 'FIELD',
									name: 'abstract',
									content: {
										type: 'SYMBOL',
										name: '_kw_abstract'
									},
									annotations: {
										fieldSource: 'override'
									}
								},
								{
									type: 'BLANK'
								}
							]
						},
						{
							type: 'CHOICE',
							members: [
								{
									type: 'FIELD',
									name: 'override',
									content: {
										type: 'SYMBOL',
										name: 'override_modifier'
									},
									annotations: {
										fieldSource: 'override'
									}
								},
								{
									type: 'BLANK'
								}
							]
						},
						{
							type: 'FIELD',
							name: 'accessor',
							content: {
								type: 'SYMBOL',
								name: '_kw_accessor'
							},
							annotations: {
								fieldSource: 'override'
							}
						}
					]
				},
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: '_property_name'
					}
				},
				{
					type: 'BLANK'
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'type_annotation'
							},
							{
								type: 'BLANK'
							}
						]
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_initializer'
						},
						{
							type: 'BLANK'
						}
					]
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_for_header_arm1_for_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'kind',
					content: {
						type: 'STRING',
						value: 'var'
					}
				},
				{
					type: 'SYMBOL',
					name: 'for_binding'
				},
				{
					type: 'BLANK'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_for_header_arm2_for_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'kind',
					content: {
						type: 'SYMBOL',
						name: '_kind'
					}
				},
				{
					type: 'SYMBOL',
					name: 'for_binding'
				},
				{
					type: 'FIELD',
					name: 'terminator',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_automatic_semicolon'
								},
								named: true,
								value: 'automatic_semicolon'
							},
							{
								type: 'BLANK'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_for_header_arm3_for_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'SEQ',
					members: [
						{
							type: 'CHOICE',
							members: [
								{
									type: 'FIELD',
									name: 'await',
									content: {
										type: 'SYMBOL',
										name: '_kw_await'
									},
									annotations: {
										fieldSource: 'override'
									}
								},
								{
									type: 'BLANK'
								}
							]
						},
						{
							type: 'STRING',
							value: 'using'
						}
					]
				},
				{
					type: 'SYMBOL',
					name: 'for_binding'
				},
				{
					type: 'FIELD',
					name: 'terminator',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_automatic_semicolon'
								},
								named: true,
								value: 'automatic_semicolon'
							},
							{
								type: 'BLANK'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_for_binding_name: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'identifier',
					annotations: {
						variant: 'identifier',
						variantOf: '_for_binding_name',
						definedBy: 'enrich'
					}
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'of'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'SYMBOL',
					name: '_destructuring_pattern',
					annotations: {
						variant: 'destructuring',
						variantOf: '_for_binding_name',
						definedBy: 'enrich'
					}
				}
			]
		},
		_layout: {
			type: 'CHOICE',
			members: [
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_tight'
					},
					named: true,
					value: 'tight'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_space'
					},
					named: true,
					value: 'space'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_tab'
					},
					named: true,
					value: 'tab'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_newline'
					},
					named: true,
					value: 'newline'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_blankline'
					},
					named: true,
					value: 'blankline'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_double_blankline'
					},
					named: true,
					value: 'double_blankline'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_indent'
					},
					named: true,
					value: 'indent'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_dedent'
					},
					named: true,
					value: 'dedent'
				}
			]
		}
	}
} as const;

export type TypescriptEnrichedShape = typeof typescriptEnrichedShape;
