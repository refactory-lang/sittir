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
			value: '#!.*'
		},
		export_statement: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'export_statement_arm5',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm5',
						variantOf: 'export_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'export_statement_arm6',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm6',
						variantOf: 'export_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'export_statement_arm7',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm7',
						variantOf: 'export_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'export_statement_arm8',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm8',
						variantOf: 'export_statement',
						definedBy: 'enrich'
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
							type: 'CHOICE',
							members: [
								{
									type: 'STRING',
									value: 'type',
									annotations: {
										variantOf: 'export_specifier',
										definedBy: 'enrich'
									}
								},
								{
									type: 'STRING',
									value: 'typeof',
									annotations: {
										variantOf: 'export_specifier',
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
					type: 'CHOICE',
					members: [
						{
							type: 'CHOICE',
							members: [
								{
									type: 'STRING',
									value: 'type',
									annotations: {
										variantOf: 'import_statement',
										definedBy: 'enrich'
									}
								},
								{
									type: 'STRING',
									value: 'typeof',
									annotations: {
										variantOf: 'import_statement',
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
							type: 'SYMBOL',
							name: 'import_statement_arm',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm',
								variantOf: 'import_statement',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'import_require_clause',
							annotations: {
								variant: 'import_require_clause',
								variantOf: 'import_statement',
								definedBy: 'enrich'
							}
						},
						{
							type: 'FIELD',
							name: 'source',
							content: {
								type: 'SYMBOL',
								name: 'string'
							},
							annotations: {
								variantOf: 'import_statement',
								definedBy: 'enrich'
							}
						}
					]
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
					type: 'SYMBOL',
					name: '_semicolon'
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
					name: 'import_clause_arm',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm',
						variantOf: 'import_clause',
						definedBy: 'enrich'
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
					name: 'identifier',
					content: {
						type: 'SYMBOL',
						name: 'identifier'
					},
					annotations: {
						fieldSource: 'enriched'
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
									value: 'type',
									annotations: {
										variantOf: 'import_specifier',
										definedBy: 'enrich'
									}
								},
								{
									type: 'STRING',
									value: 'typeof',
									annotations: {
										variantOf: 'import_specifier',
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
						},
						{
							type: 'SYMBOL',
							name: 'import_specifier_arm',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm',
								variantOf: 'import_specifier',
								definedBy: 'enrich'
							}
						}
					]
				}
			]
		},
		import_attribute: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: 'with',
							annotations: {
								variantOf: 'import_attribute',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: 'assert',
							annotations: {
								variantOf: 'import_attribute',
								definedBy: 'enrich'
							}
						}
					]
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
					type: 'SYMBOL',
					name: '_expressions'
				},
				{
					type: 'SYMBOL',
					name: '_semicolon'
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
							name: 'variable_declarator',
							content: {
								type: 'SYMBOL',
								name: 'variable_declarator'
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
										name: 'variable_declarator',
										content: {
											type: 'SYMBOL',
											name: 'variable_declarator'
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
				{
					type: 'SYMBOL',
					name: '_semicolon'
				}
			]
		},
		lexical_declaration: {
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
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'variable_declarator',
							content: {
								type: 'SYMBOL',
								name: 'variable_declarator'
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
										name: 'variable_declarator',
										content: {
											type: 'SYMBOL',
											name: 'variable_declarator'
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
				{
					type: 'SYMBOL',
					name: '_semicolon'
				}
			]
		},
		using_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'kind',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'STRING',
								value: 'using'
							},
							{
								type: 'SYMBOL',
								name: 'using_declaration_arm',
								annotations: {
									symbolSource: 'group-lift'
								}
							}
						]
					}
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'variable_declarator',
							content: {
								type: 'SYMBOL',
								name: 'variable_declarator'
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
										name: 'variable_declarator',
										content: {
											type: 'SYMBOL',
											name: 'variable_declarator'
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
				{
					type: 'SYMBOL',
					name: '_semicolon'
				}
			]
		},
		variable_declarator: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'variable_declarator_arm1',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm1',
						variantOf: 'variable_declarator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'PREC',
					content: {
						type: 'SYMBOL',
						name: 'variable_declarator_arm2',
						annotations: {
							symbolSource: 'group-lift',
							variant: 'arm2',
							variantOf: 'variable_declarator',
							definedBy: 'enrich'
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
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_automatic_semicolon'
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
		else_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'else'
				},
				{
					type: 'FIELD',
					name: 'statement',
					content: {
						type: 'SYMBOL',
						name: 'statement'
					},
					annotations: {
						fieldSource: 'enriched'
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
							name: 'statement'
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
							type: 'FIELD',
							name: 'initializer',
							content: {
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: 'lexical_declaration'
									},
									{
										type: 'SYMBOL',
										name: 'variable_declaration'
									}
								]
							},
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
						name: 'statement'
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
						name: 'statement'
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
							type: 'SYMBOL',
							name: 'for_header_arm1',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'for_header_arm1',
								variantOf: 'for_in_statement',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'for_header_arm2',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'for_header_arm2',
								variantOf: 'for_in_statement',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'for_header_arm3',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'for_header_arm3',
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
						name: 'statement'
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
							name: 'statement'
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
						name: 'statement'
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
					type: 'SYMBOL',
					name: '_semicolon'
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
					type: 'SYMBOL',
					name: '_semicolon'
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
					type: 'SYMBOL',
					name: '_semicolon'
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
				{
					type: 'SYMBOL',
					name: '_semicolon'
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
					type: 'SYMBOL',
					name: '_expressions'
				},
				{
					type: 'SYMBOL',
					name: '_semicolon'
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
							name: 'statement'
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
					name: 'elements',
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
						fieldSource: 'enriched'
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
							name: 'statement'
						}
					}
				}
			]
		},
		switch_default: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'default'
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
							name: 'statement'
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
							type: 'SYMBOL',
							name: 'parenthesized_expression_arm',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm',
								variantOf: 'parenthesized_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'sequence_expression',
							annotations: {
								variant: 'sequence_expression',
								variantOf: 'parenthesized_expression',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'STRING',
					value: ')'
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
					name: 'internal_module',
					annotations: {
						variant: 'internal_module',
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
						type: 'CHOICE',
						members: [
							{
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
									definedBy: 'enrich'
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
								],
								annotations: {
									variantOf: 'yield_expression',
									definedBy: 'enrich'
								}
							}
						]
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
						value: '}'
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
							},
							{
								type: 'SYMBOL',
								name: '_destructuring_pattern'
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
					name: 'jsx_childs',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_jsx_child'
						}
					},
					annotations: {
						fieldSource: 'enriched'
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
					type: 'CHOICE',
					members: [
						{
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'expression',
									annotations: {
										variant: 'expression',
										variantOf: 'jsx_expression',
										definedBy: 'enrich'
									}
								},
								{
									type: 'SYMBOL',
									name: 'sequence_expression',
									annotations: {
										variant: 'sequence_expression',
										variantOf: 'jsx_expression',
										definedBy: 'enrich'
									}
								},
								{
									type: 'SYMBOL',
									name: 'spread_element',
									annotations: {
										variant: 'spread_element',
										variantOf: 'jsx_expression',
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
					type: 'SYMBOL',
					name: '_jsx_identifier'
				},
				{
					type: 'STRING',
					value: ':'
				},
				{
					type: 'SYMBOL',
					name: '_jsx_identifier'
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
								name: 'class_heritage',
								content: {
									type: 'SYMBOL',
									name: 'class_heritage'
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
								name: 'class_heritage',
								content: {
									type: 'SYMBOL',
									name: 'class_heritage'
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
							type: 'SYMBOL',
							name: 'class_body'
						}
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_automatic_semicolon'
							},
							{
								type: 'BLANK'
							}
						]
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
					name: 'class_heritage_arm',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm',
						variantOf: 'class_heritage',
						definedBy: 'enrich'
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
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_automatic_semicolon'
							},
							{
								type: 'BLANK'
							}
						]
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
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_automatic_semicolon'
							},
							{
								type: 'BLANK'
							}
						]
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
								variantOf: 'arrow_function',
								definedBy: 'enrich'
							}
						},
						{
							type: 'ALIAS',
							content: {
								type: 'SYMBOL',
								name: '_call_signature',
								annotations: {
									variant: 'arm1',
									variantOf: 'arrow_function',
									definedBy: 'enrich'
								}
							},
							named: true,
							value: 'arrow_function_arm1',
							annotations: {
								aliasSource: 'visible-group'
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
						name: 'call_expression_arm1',
						annotations: {
							symbolSource: 'group-lift',
							variant: 'arm1',
							variantOf: 'call_expression',
							definedBy: 'enrich'
						}
					},
					value: 'call'
				},
				{
					type: 'PREC',
					content: {
						type: 'SYMBOL',
						name: 'call_expression_arm2',
						annotations: {
							symbolSource: 'group-lift',
							variant: 'arm2',
							variantOf: 'call_expression',
							definedBy: 'enrich'
						}
					},
					value: 'template_call'
				},
				{
					type: 'PREC',
					content: {
						type: 'SYMBOL',
						name: 'call_expression_arm3',
						annotations: {
							symbolSource: 'group-lift',
							variant: 'arm3',
							variantOf: 'call_expression',
							definedBy: 'enrich'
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
						type: 'CHOICE',
						members: [
							{
								type: 'STRING',
								value: '.',
								annotations: {
									variantOf: 'member_expression',
									definedBy: 'enrich'
								}
							},
							{
								type: 'FIELD',
								name: 'optional_chain',
								content: {
									type: 'SYMBOL',
									name: 'optional_chain'
								},
								annotations: {
									variantOf: 'member_expression',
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
									type: 'RESERVED',
									content: {
										type: 'SYMBOL',
										name: 'identifier'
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
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'using',
								content: {
									type: 'SYMBOL',
									name: '_kw_using'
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
									value: 'lhs_expression',
									annotations: {
										aliasSource: 'visible-group'
									}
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
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SYMBOL',
						name: 'binary_expression_arm',
						annotations: {
							symbolSource: 'group-lift',
							variant: 'arm',
							variantOf: 'binary_expression',
							definedBy: 'enrich'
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
						name: 'update_expression_arm1',
						annotations: {
							symbolSource: 'group-lift',
							variant: 'arm1',
							variantOf: 'update_expression',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'update_expression_arm2',
						annotations: {
							symbolSource: 'group-lift',
							variant: 'arm2',
							variantOf: 'update_expression',
							definedBy: 'enrich'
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
							type: 'STRING',
							value: '"'
						}
					],
					annotations: {
						variantOf: 'string',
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
							type: 'STRING',
							value: "'"
						}
					],
					annotations: {
						variantOf: 'string',
						definedBy: 'enrich'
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
					name: 'comment_arm1',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm1',
						variantOf: 'comment',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'comment_arm2',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm2',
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
					type: 'SYMBOL',
					name: '_expressions'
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
					name: 'number_arm1',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm1',
						variantOf: 'number'
					}
				},
				{
					type: 'SYMBOL',
					name: 'number_arm2',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm2',
						variantOf: 'number'
					}
				},
				{
					type: 'SYMBOL',
					name: 'number_arm3',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm3',
						variantOf: 'number'
					}
				},
				{
					type: 'SYMBOL',
					name: 'number_arm4',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm4',
						variantOf: 'number'
					}
				},
				{
					type: 'SYMBOL',
					name: 'number_arm5',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm5',
						variantOf: 'number'
					}
				},
				{
					type: 'SYMBOL',
					name: 'number_arm6',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm6',
						variantOf: 'number',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'number_arm7',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm7',
						variantOf: 'number'
					}
				},
				{
					type: 'SYMBOL',
					name: 'number_arm8',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm8',
						variantOf: 'number'
					}
				},
				{
					type: 'SYMBOL',
					name: 'number_arm9',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm9',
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
					name: 'meta_property_arm1',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm1',
						variantOf: 'meta_property',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'meta_property_arm2',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm2',
						variantOf: 'meta_property',
						definedBy: 'enrich'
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
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'identifier',
							annotations: {
								variant: 'identifier',
								variantOf: 'decorator',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'decorator_member_expression',
							annotations: {
								variant: 'member_expression',
								variantOf: 'decorator',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'decorator_call_expression',
							annotations: {
								variant: 'call_expression',
								variantOf: 'decorator',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'decorator_parenthesized_expression',
							annotations: {
								variant: 'parenthesized_expression',
								variantOf: 'decorator',
								definedBy: 'enrich'
							}
						}
					]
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
									name: 'decorator_member_expression'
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
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: '_class_body_member',
						annotations: {
							symbolSource: 'group-lift'
						}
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
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_automatic_semicolon'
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
								name: 'override_modifier',
								content: {
									type: 'SYMBOL',
									name: 'override_modifier'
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
								type: 'CHOICE',
								members: [
									{
										type: 'STRING',
										value: 'get',
										annotations: {
											variantOf: 'method_definition',
											definedBy: 'enrich'
										}
									},
									{
										type: 'STRING',
										value: 'set',
										annotations: {
											variantOf: 'method_definition',
											definedBy: 'enrich'
										}
									},
									{
										type: 'STRING',
										value: '*',
										annotations: {
											variantOf: 'method_definition',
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
								type: 'STRING',
								value: '?'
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
				]
			},
			value: 0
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
					type: 'SYMBOL',
					name: '_automatic_semicolon',
					annotations: {
						variant: 'automatic_semicolon',
						variantOf: '_semicolon',
						definedBy: 'enrich'
					}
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
													type: 'SYMBOL',
													name: 'accessibility_modifier'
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
											type: 'SYMBOL',
											name: 'accessibility_modifier'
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
											type: 'SYMBOL',
											name: 'override_modifier'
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
								variantOf: 'public_field_definition',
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
								variantOf: 'public_field_definition',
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
						},
						{
							type: 'CHOICE',
							members: [
								{
									type: 'FIELD',
									name: 'accessor',
									content: {
										type: 'SYMBOL',
										name: '_kw_accessor'
									},
									annotations: {
										fieldSource: 'enriched'
									}
								},
								{
									type: 'BLANK'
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
							type: 'CHOICE',
							members: [
								{
									type: 'STRING',
									value: '?',
									annotations: {
										variantOf: 'public_field_definition',
										definedBy: 'enrich'
									}
								},
								{
									type: 'STRING',
									value: '!',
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
							name: 'override_modifier',
							content: {
								type: 'SYMBOL',
								name: 'override_modifier'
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
							type: 'CHOICE',
							members: [
								{
									type: 'STRING',
									value: 'get',
									annotations: {
										variantOf: 'method_signature',
										definedBy: 'enrich'
									}
								},
								{
									type: 'STRING',
									value: 'set',
									annotations: {
										variantOf: 'method_signature',
										definedBy: 'enrich'
									}
								},
								{
									type: 'STRING',
									value: '*',
									annotations: {
										variantOf: 'method_signature',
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
							type: 'STRING',
							value: '?'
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
			]
		},
		abstract_method_signature: {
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
							name: 'override_modifier',
							content: {
								type: 'SYMBOL',
								name: 'override_modifier'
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
							type: 'CHOICE',
							members: [
								{
									type: 'STRING',
									value: 'get',
									annotations: {
										variantOf: 'abstract_method_signature',
										definedBy: 'enrich'
									}
								},
								{
									type: 'STRING',
									value: 'set',
									annotations: {
										variantOf: 'abstract_method_signature',
										definedBy: 'enrich'
									}
								},
								{
									type: 'STRING',
									value: '*',
									annotations: {
										variantOf: 'abstract_method_signature',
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
							type: 'STRING',
							value: '?'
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
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_semicolon',
							annotations: {
								variant: 'semicolon',
								variantOf: 'function_signature',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: '_function_signature_automatic_semicolon',
							annotations: {
								variant: 'automatic_semicolon',
								variantOf: 'function_signature',
								definedBy: 'enrich'
							}
						}
					]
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
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'identifier',
							annotations: {
								variant: 'identifier',
								variantOf: 'decorator_parenthesized_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'decorator_member_expression',
							annotations: {
								variant: 'decorator_member_expression',
								variantOf: 'decorator_parenthesized_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'decorator_call_expression',
							annotations: {
								variant: 'decorator_call_expression',
								variantOf: 'decorator_parenthesized_expression',
								definedBy: 'enrich'
							}
						}
					]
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
						type: 'CHOICE',
						members: [
							{
								type: 'STRING',
								value: 'const',
								annotations: {
									variantOf: 'as_expression',
									definedBy: 'enrich'
								}
							},
							{
								type: 'SYMBOL',
								name: 'type',
								annotations: {
									variant: 'type',
									variantOf: 'as_expression',
									definedBy: 'enrich'
								}
							}
						]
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
					name: 'identifier',
					content: {
						type: 'SYMBOL',
						name: 'identifier'
					},
					annotations: {
						fieldSource: 'enriched'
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
							name: 'extends_clause_single',
							content: {
								type: 'SYMBOL',
								name: '_extends_clause_single'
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
										name: 'extends_clause_single',
										content: {
											type: 'SYMBOL',
											name: '_extends_clause_single'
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
							type: 'SEQ',
							members: [
								{
									type: 'STRING',
									value: 'global'
								},
								{
									type: 'SYMBOL',
									name: 'statement_block'
								}
							],
							annotations: {
								variantOf: 'ambient_declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'ambient_declaration_arm',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm',
								variantOf: 'ambient_declaration',
								definedBy: 'enrich'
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
								name: 'class_heritage',
								content: {
									type: 'SYMBOL',
									name: 'class_heritage'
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
					name: 'identifier',
					content: {
						type: 'SYMBOL',
						name: 'identifier'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'STRING',
					value: '='
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'identifier',
							annotations: {
								variant: 'identifier',
								variantOf: 'import_alias',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'nested_identifier',
							annotations: {
								variant: 'nested_identifier',
								variantOf: 'import_alias',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'SYMBOL',
					name: '_semicolon'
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
					type: 'SYMBOL',
					name: '_semicolon'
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
							type: 'SYMBOL',
							name: 'override_modifier'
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
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'type_predicate',
							annotations: {
								variant: 'type_predicate',
								variantOf: 'asserts',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'identifier',
							annotations: {
								variant: 'identifier',
								variantOf: 'asserts',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'this',
							annotations: {
								variant: 'this',
								variantOf: 'asserts',
								definedBy: 'enrich'
							}
						}
					]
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
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'primary_type',
							annotations: {
								variant: 'primary_type',
								variantOf: 'template_type',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'infer_type',
							annotations: {
								variant: 'infer_type',
								variantOf: 'template_type',
								definedBy: 'enrich'
							}
						}
					]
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
									name: 'template_type'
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
						type: 'SYMBOL',
						name: '_type_identifier'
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
							type: 'STRING',
							value: '?.'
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
					name: 'arguments',
					content: {
						type: 'SYMBOL',
						name: 'arguments'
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
						type: 'CHOICE',
						members: [
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_type_query_subscript_expression',
									annotations: {
										variant: 'subscript_expression',
										variantOf: 'type_query',
										definedBy: 'enrich'
									}
								},
								named: true,
								value: 'type_query_subscript_expression'
							},
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_type_query_member_expression',
									annotations: {
										variant: 'member_expression',
										variantOf: 'type_query',
										definedBy: 'enrich'
									}
								},
								named: true,
								value: 'type_query_member_expression'
							},
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_type_query_call_expression',
									annotations: {
										variant: 'call_expression',
										variantOf: 'type_query',
										definedBy: 'enrich'
									}
								},
								named: true,
								value: 'type_query_call_expression'
							},
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_type_query_instantiation_expression',
									annotations: {
										variant: 'instantiation_expression',
										variantOf: 'type_query',
										definedBy: 'enrich'
									}
								},
								named: true,
								value: 'type_query_instantiation_expression'
							},
							{
								type: 'SYMBOL',
								name: 'identifier',
								annotations: {
									variant: 'identifier',
									variantOf: 'type_query',
									definedBy: 'enrich'
								}
							},
							{
								type: 'SYMBOL',
								name: 'this',
								annotations: {
									variant: 'this',
									variantOf: 'type_query',
									definedBy: 'enrich'
								}
							}
						]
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
					name: 'primary_type',
					content: {
						type: 'SYMBOL',
						name: 'primary_type'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		lookup_type: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'primary_type',
					content: {
						type: 'SYMBOL',
						name: 'primary_type'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'STRING',
					value: '['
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
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_number',
						annotations: {
							variant: 'unary_expression_number',
							variantOf: 'literal_type',
							definedBy: 'enrich'
						}
					},
					named: true,
					value: 'unary_expression_number'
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
						name: 'primary_type',
						content: {
							type: 'SYMBOL',
							name: 'primary_type'
						},
						annotations: {
							fieldSource: 'enriched'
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
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: '{',
							annotations: {
								variantOf: 'object_type',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: '{|',
							annotations: {
								variantOf: 'object_type',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'elements',
							content: {
								type: 'SYMBOL',
								name: 'object_type_elements',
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
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: '}',
							annotations: {
								variantOf: 'object_type',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: '|}',
							annotations: {
								variantOf: 'object_type',
								definedBy: 'enrich'
							}
						}
					]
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
							name: 'override_modifier',
							content: {
								type: 'SYMBOL',
								name: 'override_modifier'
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
							type: 'STRING',
							value: '?'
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
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'index_signature_arm',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm',
								variantOf: 'index_signature',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'mapped_type_clause',
							annotations: {
								variant: 'mapped_type_clause',
								variantOf: 'index_signature',
								definedBy: 'enrich'
							}
						}
					]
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
			]
		},
		array_type: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'primary_type',
					content: {
						type: 'SYMBOL',
						name: 'primary_type'
					},
					annotations: {
						fieldSource: 'enriched'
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
								name: 'type1',
								content: {
									type: 'SYMBOL',
									name: 'type'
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
						value: '|'
					},
					{
						type: 'FIELD',
						name: 'type2',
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
								name: 'type1',
								content: {
									type: 'SYMBOL',
									name: 'type'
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
						value: '&'
					},
					{
						type: 'FIELD',
						name: 'type2',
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
			type: 'STRING',
			value: 'using'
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
		comment_arm2: {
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
						value: '[^*]*\\*+([^/*][^*]*\\*+)*'
					},
					{
						type: 'STRING',
						value: '/'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		number_arm1: {
			type: 'TOKEN',
			content: {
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
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		number_arm2: {
			type: 'TOKEN',
			content: {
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
					{
						type: 'STRING',
						value: '.'
					},
					{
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
												value: 'e'
											},
											{
												type: 'STRING',
												value: 'E'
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
											{
												type: 'PATTERN',
												value: '\\d(_?\\d)*'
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
		number_arm3: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '.'
					},
					{
						type: 'PATTERN',
						value: '\\d(_?\\d)*'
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
												value: 'e'
											},
											{
												type: 'STRING',
												value: 'E'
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
											{
												type: 'PATTERN',
												value: '\\d(_?\\d)*'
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
		number_arm4: {
			type: 'TOKEN',
			content: {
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
					{
						type: 'SEQ',
						members: [
							{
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
									{
										type: 'PATTERN',
										value: '\\d(_?\\d)*'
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
		number_arm5: {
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
		number_arm6: {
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
		number_arm7: {
			type: 'TOKEN',
			content: {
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
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		number_arm8: {
			type: 'TOKEN',
			content: {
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
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		number_arm9: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'number_arm9_arm1',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm1',
						variantOf: 'number_arm9'
					}
				},
				{
					type: 'SYMBOL',
					name: 'number_arm9_arm2',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm2',
						variantOf: 'number_arm9'
					}
				},
				{
					type: 'SYMBOL',
					name: 'number_arm9_arm3',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm3',
						variantOf: 'number_arm9'
					}
				},
				{
					type: 'SYMBOL',
					name: 'number_arm9_arm4',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm4',
						variantOf: 'number_arm9',
						default: true
					}
				}
			],
			annotations: {
				tokenForm: true
			}
		},
		number_arm9_arm1: {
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
		number_arm9_arm2: {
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
		number_arm9_arm3: {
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
		number_arm9_arm4: {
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
		export_statement_arm1: {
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
		export_statement_arm2: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'export'
				},
				{
					type: 'CHOICE',
					members: [
						{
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
								variantOf: 'export_statement_arm2',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'export_statement_arm1',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'export_statement_arm1',
								variantOf: 'export_statement_arm2',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SEQ',
							members: [
								{
									type: 'SYMBOL',
									name: 'export_clause'
								},
								{
									type: 'SYMBOL',
									name: '_from_clause'
								}
							],
							annotations: {
								variantOf: 'export_statement_arm2',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'export_clause',
							annotations: {
								variant: 'export_clause',
								variantOf: 'export_statement_arm2',
								definedBy: 'enrich'
							}
						}
					]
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
		export_statement_arm3: {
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
					type: 'SYMBOL',
					name: '_semicolon'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		export_statement_arm4: {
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
							type: 'FIELD',
							name: 'declaration',
							content: {
								type: 'SYMBOL',
								name: 'declaration'
							},
							annotations: {
								variantOf: 'export_statement_arm4',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'export_statement_arm3',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'export_statement_arm3',
								variantOf: 'export_statement_arm4',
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
		export_statement_arm5: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'export_statement_arm2',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'export_statement_arm2',
						variantOf: 'export_statement_arm5',
						definedBy: 'enrich'
					}
				},
				{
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
							value: 'export'
						},
						{
							type: 'CHOICE',
							members: [
								{
									type: 'FIELD',
									name: 'declaration',
									content: {
										type: 'SYMBOL',
										name: 'declaration'
									}
								},
								{
									type: 'SYMBOL',
									name: 'export_statement_arm4',
									annotations: {
										symbolSource: 'group-lift'
									}
								}
							]
						}
					],
					annotations: {
						variantOf: 'export_statement_arm5',
						definedBy: 'enrich'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		export_statement_arm6: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'export'
				},
				{
					type: 'STRING',
					value: 'type'
				},
				{
					type: 'FIELD',
					name: 'export_clause',
					content: {
						type: 'SYMBOL',
						name: 'export_clause'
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
							name: '_from_clause'
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'FIELD',
					name: 'semicolon',
					content: {
						type: 'SYMBOL',
						name: '_semicolon'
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
		export_statement_arm7: {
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
						fieldSource: 'enriched'
					}
				},
				{
					type: 'FIELD',
					name: 'semicolon',
					content: {
						type: 'SYMBOL',
						name: '_semicolon'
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
		export_statement_arm8: {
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
					name: 'identifier',
					content: {
						type: 'SYMBOL',
						name: 'identifier'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'FIELD',
					name: 'semicolon',
					content: {
						type: 'SYMBOL',
						name: '_semicolon'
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
		variable_declarator_arm2: {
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
		for_header_arm1: {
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
					type: 'FIELD',
					name: 'left',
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
									value: 'of'
								},
								named: true,
								value: 'identifier'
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
		for_header_arm2: {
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
					type: 'FIELD',
					name: 'left',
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
									value: 'of'
								},
								named: true,
								value: 'identifier'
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
							type: 'SYMBOL',
							name: '_automatic_semicolon'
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
		for_header_arm3: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'kind',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'STRING',
								value: 'using'
							},
							{
								type: 'SYMBOL',
								name: 'using_declaration_arm',
								annotations: {
									symbolSource: 'group-lift'
								}
							}
						]
					}
				},
				{
					type: 'FIELD',
					name: 'left',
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
									value: 'of'
								},
								named: true,
								value: 'identifier'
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
							type: 'SYMBOL',
							name: '_automatic_semicolon'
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
		_jsx_attribute_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '='
				},
				{
					type: 'SYMBOL',
					name: '_jsx_attribute_value'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		call_expression_arm1: {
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
		call_expression_arm2: {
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
		call_expression_arm3: {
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
		update_expression_arm1: {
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
		update_expression_arm2: {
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
		meta_property_arm1: {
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
		meta_property_arm2: {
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
		class_body_member_arm1: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: 'method_signature'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_function_signature_automatic_semicolon',
							annotations: {
								variant: 'function_signature_automatic_semicolon',
								variantOf: 'class_body_member_arm1',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: ',',
							annotations: {
								variantOf: 'class_body_member_arm1',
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
		class_body_member_arm2: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'abstract_method_signature',
							annotations: {
								variant: 'abstract_method_signature',
								variantOf: 'class_body_member_arm2',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'index_signature',
							annotations: {
								variant: 'index_signature',
								variantOf: 'class_body_member_arm2',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'method_signature',
							annotations: {
								variant: 'method_signature',
								variantOf: 'class_body_member_arm2',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'public_field_definition',
							annotations: {
								variant: 'public_field_definition',
								variantOf: 'class_body_member_arm2',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_semicolon',
							annotations: {
								variant: 'semicolon',
								variantOf: 'class_body_member_arm2',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: ',',
							annotations: {
								variantOf: 'class_body_member_arm2',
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
		_class_body_member: {
			type: 'CHOICE',
			members: [
				{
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
						}
					],
					annotations: {
						variantOf: '_class_body_member',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'class_body_member_arm1',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm1',
						variantOf: '_class_body_member',
						definedBy: 'enrich'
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
					name: 'class_body_member_arm2',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm2',
						variantOf: '_class_body_member',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: ';',
					annotations: {
						variantOf: '_class_body_member',
						definedBy: 'enrich'
					}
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
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'name',
							content: {
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: '_jsx_identifier'
									},
									{
										type: 'SYMBOL',
										name: 'jsx_namespace_name'
									}
								]
							},
							annotations: {
								variantOf: '_jsx_start_opening_element',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'jsx_start_opening_element_arm',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm',
								variantOf: '_jsx_start_opening_element',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'REPEAT',
					content: {
						type: 'FIELD',
						name: 'attribute',
						content: {
							type: 'SYMBOL',
							name: '_jsx_attribute'
						}
					}
				}
			],
			annotations: {
				hoisted: true
			}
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
										variantOf: 'object_type_elements',
										definedBy: 'enrich'
									}
								},
								{
									type: 'STRING',
									value: ';',
									annotations: {
										variantOf: 'object_type_elements',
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
						fieldSource: 'enriched'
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
											variantOf: 'object_type_elements',
											definedBy: 'enrich'
										}
									},
									{
										type: 'SYMBOL',
										name: '_semicolon',
										annotations: {
											variant: 'semicolon',
											variantOf: 'object_type_elements',
											definedBy: 'enrich'
										}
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
							type: 'CHOICE',
							members: [
								{
									type: 'STRING',
									value: ',',
									annotations: {
										variantOf: 'object_type_elements',
										definedBy: 'enrich'
									}
								},
								{
									type: 'SYMBOL',
									name: '_semicolon',
									annotations: {
										variant: 'semicolon',
										variantOf: 'object_type_elements',
										definedBy: 'enrich'
									}
								}
							]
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
					type: 'STRING',
					value: 'readonly'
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
								variantOf: 'import_clause_arm',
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
		import_specifier_arm: {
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
		},
		using_declaration_arm: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'await'
				},
				{
					type: 'STRING',
					value: 'using'
				}
			],
			annotations: {
				hoisted: true
			}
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
		class_heritage_arm: {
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
		binary_expression_arm: {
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
		jsx_start_opening_element_arm: {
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
								name: 'nested_identifier'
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
				}
			],
			annotations: {
				hoisted: true
			}
		},
		ambient_declaration_arm: {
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
					type: 'SYMBOL',
					name: 'identifier'
				},
				{
					type: 'STRING',
					value: ':'
				},
				{
					type: 'SYMBOL',
					name: 'type'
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
		index_signature_arm: {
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
		_layout: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: '_tight'
				},
				{
					type: 'SYMBOL',
					name: '_space'
				},
				{
					type: 'SYMBOL',
					name: '_tab'
				},
				{
					type: 'SYMBOL',
					name: '_newline'
				},
				{
					type: 'SYMBOL',
					name: '_blankline'
				},
				{
					type: 'SYMBOL',
					name: '_double_blankline'
				},
				{
					type: 'SYMBOL',
					name: '_indent'
				},
				{
					type: 'SYMBOL',
					name: '_dedent'
				}
			]
		}
	}
} as const;

export type TypescriptEnrichedShape = typeof typescriptEnrichedShape;
