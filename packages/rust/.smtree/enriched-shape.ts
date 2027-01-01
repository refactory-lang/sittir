export const rustEnrichedShape = {
	name: 'rust',
	rules: {
		source_file: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'shebang',
							content: {
								type: 'SYMBOL',
								name: 'shebang'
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
							name: '_statement'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		_statement: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'expression_statement',
					annotations: {
						variant: 'expression',
						variantOf: '_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: '_declaration_statement',
					annotations: {
						variant: 'declaration',
						variantOf: '_statement',
						definedBy: 'enrich'
					}
				}
			]
		},
		empty_statement: {
			type: 'STRING',
			value: ';'
		},
		expression_statement: {
			type: 'CHOICE',
			members: [
				{
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'expression',
							content: {
								type: 'SYMBOL',
								name: '_expression'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'STRING',
							value: ';'
						}
					],
					annotations: {
						variantOf: 'expression_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'PREC',
					content: {
						type: 'SYMBOL',
						name: '_expression_ending_with_block',
						annotations: {
							variant: 'expression_ending_with_block',
							variantOf: 'expression_statement',
							definedBy: 'enrich'
						}
					},
					value: 1
				}
			]
		},
		_declaration_statement: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'const_item',
					annotations: {
						variant: 'const',
						variantOf: '_declaration_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'macro_invocation',
					annotations: {
						variant: 'macro_invocation',
						variantOf: '_declaration_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'macro_definition',
					annotations: {
						variant: 'macro',
						variantOf: '_declaration_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'empty_statement',
					annotations: {
						variant: 'empty',
						variantOf: '_declaration_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'attribute_item',
					annotations: {
						variant: 'attribute',
						variantOf: '_declaration_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'inner_attribute_item',
					annotations: {
						variant: 'inner_attribute',
						variantOf: '_declaration_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'mod_item',
					annotations: {
						variant: 'mod',
						variantOf: '_declaration_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'foreign_mod_item',
					annotations: {
						variant: 'foreign_mod',
						variantOf: '_declaration_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'struct_item',
					annotations: {
						variant: 'struct',
						variantOf: '_declaration_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'union_item',
					annotations: {
						variant: 'union',
						variantOf: '_declaration_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'enum_item',
					annotations: {
						variant: 'enum',
						variantOf: '_declaration_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'type_item',
					annotations: {
						variant: 'type',
						variantOf: '_declaration_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'function_item',
					annotations: {
						variant: 'function',
						variantOf: '_declaration_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'function_signature_item',
					annotations: {
						variant: 'function_signature',
						variantOf: '_declaration_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'impl_item',
					annotations: {
						variant: 'impl',
						variantOf: '_declaration_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'trait_item',
					annotations: {
						variant: 'trait',
						variantOf: '_declaration_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'associated_type',
					annotations: {
						variant: 'associated',
						variantOf: '_declaration_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'let_declaration',
					annotations: {
						variant: 'let',
						variantOf: '_declaration_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'use_declaration',
					annotations: {
						variant: 'use',
						variantOf: '_declaration_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'extern_crate_declaration',
					annotations: {
						variant: 'extern_crate',
						variantOf: '_declaration_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'static_item',
					annotations: {
						variant: 'static',
						variantOf: '_declaration_statement',
						definedBy: 'enrich'
					}
				}
			]
		},
		macro_definition: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'macro_rules!'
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
									value: 'union'
								},
								named: true,
								value: 'identifier'
							},
							{
								type: 'ALIAS',
								content: {
									type: 'STRING',
									value: 'gen'
								},
								named: true,
								value: 'identifier'
							},
							{
								type: 'ALIAS',
								content: {
									type: 'STRING',
									value: 'raw'
								},
								named: true,
								value: 'identifier'
							}
						]
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'macro_definition_arm1',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm1',
								variantOf: 'macro_definition',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'macro_definition_arm2',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm2',
								variantOf: 'macro_definition',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'macro_definition_arm3',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm3',
								variantOf: 'macro_definition',
								definedBy: 'enrich'
							}
						}
					]
				}
			]
		},
		macro_rule: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'left',
					content: {
						type: 'SYMBOL',
						name: 'token_tree_pattern'
					}
				},
				{
					type: 'STRING',
					value: '=>'
				},
				{
					type: 'FIELD',
					name: 'right',
					content: {
						type: 'SYMBOL',
						name: 'token_tree'
					}
				}
			]
		},
		_token_pattern: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'token_tree_pattern',
					annotations: {
						variant: 'tree',
						variantOf: '_token_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'token_repetition_pattern',
					annotations: {
						variant: 'repetition',
						variantOf: '_token_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'token_binding_pattern',
					annotations: {
						variant: 'binding',
						variantOf: '_token_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'metavariable',
					annotations: {
						variant: 'metavariable',
						variantOf: '_token_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_non_special_token',
						annotations: {
							variant: 'non_special',
							variantOf: '_token_pattern',
							definedBy: 'enrich'
						}
					},
					named: true,
					value: 'non_special_token',
					annotations: {
						aliasSource: 'visible-group'
					}
				}
			]
		},
		token_tree_pattern: {
			type: 'CHOICE',
			members: [
				{
					type: 'SEQ',
					members: [
						{
							type: 'STRING',
							value: '('
						},
						{
							type: 'FIELD',
							name: 'token_patterns',
							content: {
								type: 'REPEAT',
								content: {
									type: 'SYMBOL',
									name: '_token_pattern'
								}
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'STRING',
							value: ')'
						}
					],
					annotations: {
						variantOf: 'token_tree_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'STRING',
							value: '['
						},
						{
							type: 'FIELD',
							name: 'token_patterns',
							content: {
								type: 'REPEAT',
								content: {
									type: 'SYMBOL',
									name: '_token_pattern'
								}
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'STRING',
							value: ']'
						}
					],
					annotations: {
						variantOf: 'token_tree_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'STRING',
							value: '{'
						},
						{
							type: 'FIELD',
							name: 'token_patterns',
							content: {
								type: 'REPEAT',
								content: {
									type: 'SYMBOL',
									name: '_token_pattern'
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
					],
					annotations: {
						variantOf: 'token_tree_pattern',
						definedBy: 'enrich'
					}
				}
			]
		},
		token_binding_pattern: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'name',
						content: {
							type: 'SYMBOL',
							name: 'metavariable'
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
							name: 'fragment_specifier'
						}
					}
				]
			},
			value: 1
		},
		token_repetition_pattern: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '$'
				},
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'FIELD',
					name: 'token_patterns',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_token_pattern'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'STRING',
					value: ')'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'token_repetition_pattern_text'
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
							value: '+',
							annotations: {
								variantOf: 'token_repetition_pattern',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: '*',
							annotations: {
								variantOf: 'token_repetition_pattern',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: '?',
							annotations: {
								variantOf: 'token_repetition_pattern',
								definedBy: 'enrich'
							}
						}
					]
				}
			]
		},
		token_repetition_pattern_text: {
			type: 'PATTERN',
			value: '[^+*?]+'
		},
		fragment_specifier: {
			type: 'CHOICE',
			members: [
				{
					type: 'STRING',
					value: 'block',
					annotations: {
						variantOf: 'fragment_specifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'expr',
					annotations: {
						variantOf: 'fragment_specifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'expr_2021',
					annotations: {
						variantOf: 'fragment_specifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'ident',
					annotations: {
						variantOf: 'fragment_specifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'item',
					annotations: {
						variantOf: 'fragment_specifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'lifetime',
					annotations: {
						variantOf: 'fragment_specifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'literal',
					annotations: {
						variantOf: 'fragment_specifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'meta',
					annotations: {
						variantOf: 'fragment_specifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'pat',
					annotations: {
						variantOf: 'fragment_specifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'pat_param',
					annotations: {
						variantOf: 'fragment_specifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'path',
					annotations: {
						variantOf: 'fragment_specifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'stmt',
					annotations: {
						variantOf: 'fragment_specifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'tt',
					annotations: {
						variantOf: 'fragment_specifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'ty',
					annotations: {
						variantOf: 'fragment_specifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'vis',
					annotations: {
						variantOf: 'fragment_specifier',
						definedBy: 'enrich'
					}
				}
			]
		},
		_tokens: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'token_tree',
					annotations: {
						variant: 'token_tree',
						variantOf: '_tokens',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'token_repetition',
					annotations: {
						variant: 'token_repetition',
						variantOf: '_tokens',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'metavariable',
					annotations: {
						variant: 'metavariable',
						variantOf: '_tokens',
						definedBy: 'enrich'
					}
				},
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_non_special_token',
						annotations: {
							variant: 'non_special_token',
							variantOf: '_tokens',
							definedBy: 'enrich'
						}
					},
					named: true,
					value: 'non_special_token',
					annotations: {
						aliasSource: 'visible-group'
					}
				}
			]
		},
		token_tree: {
			type: 'CHOICE',
			members: [
				{
					type: 'SEQ',
					members: [
						{
							type: 'STRING',
							value: '('
						},
						{
							type: 'FIELD',
							name: 'tokens',
							content: {
								type: 'REPEAT',
								content: {
									type: 'SYMBOL',
									name: '_tokens'
								}
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'STRING',
							value: ')'
						}
					],
					annotations: {
						variantOf: 'token_tree',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'STRING',
							value: '['
						},
						{
							type: 'FIELD',
							name: 'tokens',
							content: {
								type: 'REPEAT',
								content: {
									type: 'SYMBOL',
									name: '_tokens'
								}
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'STRING',
							value: ']'
						}
					],
					annotations: {
						variantOf: 'token_tree',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'STRING',
							value: '{'
						},
						{
							type: 'FIELD',
							name: 'tokens',
							content: {
								type: 'REPEAT',
								content: {
									type: 'SYMBOL',
									name: '_tokens'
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
					],
					annotations: {
						variantOf: 'token_tree',
						definedBy: 'enrich'
					}
				}
			]
		},
		token_repetition: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '$'
				},
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'FIELD',
					name: 'tokens',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_tokens'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'STRING',
					value: ')'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'token_repetition_pattern_text'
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
							value: '+',
							annotations: {
								variantOf: 'token_repetition',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: '*',
							annotations: {
								variantOf: 'token_repetition',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: '?',
							annotations: {
								variantOf: 'token_repetition',
								definedBy: 'enrich'
							}
						}
					]
				}
			]
		},
		_non_special_token: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: '_literal',
					annotations: {
						variant: 'literal',
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'identifier',
					annotations: {
						variant: 'identifier',
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'mutable_specifier',
					annotations: {
						variant: 'mutable_specifier',
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'self',
					annotations: {
						variant: 'self',
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'super',
					annotations: {
						variant: 'super',
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'crate',
					annotations: {
						variant: 'crate',
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'ALIAS',
					named: true,
					value: 'primitive_type',
					content: {
						type: 'SYMBOL',
						name: '_primitive_type',
						annotations: {
							variant: 'primitive_type',
							variantOf: '_non_special_token',
							definedBy: 'enrich'
						}
					}
				},
				{
					type: 'PREC_RIGHT',
					content: {
						type: 'REPEAT1',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'STRING',
									value: '+'
								},
								{
									type: 'STRING',
									value: '-'
								},
								{
									type: 'STRING',
									value: '*'
								},
								{
									type: 'STRING',
									value: '/'
								},
								{
									type: 'STRING',
									value: '%'
								},
								{
									type: 'STRING',
									value: '^'
								},
								{
									type: 'STRING',
									value: '!'
								},
								{
									type: 'STRING',
									value: '&'
								},
								{
									type: 'STRING',
									value: '|'
								},
								{
									type: 'STRING',
									value: '&&'
								},
								{
									type: 'STRING',
									value: '||'
								},
								{
									type: 'STRING',
									value: '<<'
								},
								{
									type: 'STRING',
									value: '>>'
								},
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
									value: '<<='
								},
								{
									type: 'STRING',
									value: '>>='
								},
								{
									type: 'STRING',
									value: '='
								},
								{
									type: 'STRING',
									value: '=='
								},
								{
									type: 'STRING',
									value: '!='
								},
								{
									type: 'STRING',
									value: '>'
								},
								{
									type: 'STRING',
									value: '<'
								},
								{
									type: 'STRING',
									value: '>='
								},
								{
									type: 'STRING',
									value: '<='
								},
								{
									type: 'STRING',
									value: '@'
								},
								{
									type: 'STRING',
									value: '_'
								},
								{
									type: 'STRING',
									value: '.'
								},
								{
									type: 'STRING',
									value: '..'
								},
								{
									type: 'STRING',
									value: '...'
								},
								{
									type: 'STRING',
									value: '..='
								},
								{
									type: 'STRING',
									value: ','
								},
								{
									type: 'STRING',
									value: ';'
								},
								{
									type: 'STRING',
									value: ':'
								},
								{
									type: 'STRING',
									value: '::'
								},
								{
									type: 'STRING',
									value: '->'
								},
								{
									type: 'STRING',
									value: '=>'
								},
								{
									type: 'STRING',
									value: '#'
								},
								{
									type: 'STRING',
									value: '?'
								}
							]
						},
						annotations: {
							variantOf: '_non_special_token',
							definedBy: 'enrich'
						}
					},
					value: 0
				},
				{
					type: 'STRING',
					value: "'",
					annotations: {
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'as',
					annotations: {
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'async',
					annotations: {
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'await',
					annotations: {
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'break',
					annotations: {
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'const',
					annotations: {
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'continue',
					annotations: {
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'default',
					annotations: {
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'enum',
					annotations: {
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'fn',
					annotations: {
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'for',
					annotations: {
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'gen',
					annotations: {
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'if',
					annotations: {
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'impl',
					annotations: {
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'let',
					annotations: {
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'loop',
					annotations: {
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'match',
					annotations: {
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'mod',
					annotations: {
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'pub',
					annotations: {
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'return',
					annotations: {
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'static',
					annotations: {
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'struct',
					annotations: {
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'trait',
					annotations: {
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'type',
					annotations: {
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'union',
					annotations: {
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'unsafe',
					annotations: {
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'use',
					annotations: {
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'where',
					annotations: {
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'while',
					annotations: {
						variantOf: '_non_special_token',
						definedBy: 'enrich'
					}
				}
			]
		},
		attribute_item: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '#'
				},
				{
					type: 'STRING',
					value: '['
				},
				{
					type: 'FIELD',
					name: 'attribute',
					content: {
						type: 'SYMBOL',
						name: 'attribute'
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
		inner_attribute_item: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '#'
				},
				{
					type: 'STRING',
					value: '!'
				},
				{
					type: 'STRING',
					value: '['
				},
				{
					type: 'FIELD',
					name: 'attribute',
					content: {
						type: 'SYMBOL',
						name: 'attribute'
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
		attribute: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: '_path'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'attribute_arm',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm',
								variantOf: 'attribute',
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
		mod_item: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'visibility_modifier',
							content: {
								type: 'SYMBOL',
								name: 'visibility_modifier'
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
					value: 'mod'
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
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: ';',
							annotations: {
								variantOf: 'mod_item',
								definedBy: 'enrich'
							}
						},
						{
							type: 'FIELD',
							name: 'body',
							content: {
								type: 'SYMBOL',
								name: 'declaration_list'
							},
							annotations: {
								variantOf: 'mod_item',
								definedBy: 'enrich'
							}
						}
					]
				}
			]
		},
		foreign_mod_item: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'unsafe',
							content: {
								type: 'SYMBOL',
								name: '_kw_unsafe'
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
					name: 'extern_modifier',
					content: {
						type: 'SYMBOL',
						name: 'extern_modifier'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: ';',
							annotations: {
								variantOf: 'foreign_mod_item',
								definedBy: 'enrich'
							}
						},
						{
							type: 'FIELD',
							name: 'body',
							content: {
								type: 'SYMBOL',
								name: 'declaration_list'
							},
							annotations: {
								variantOf: 'foreign_mod_item',
								definedBy: 'enrich'
							}
						}
					]
				}
			]
		},
		declaration_list: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '{'
				},
				{
					type: 'FIELD',
					name: 'declaration_statements',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_declaration_statement'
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
		struct_item: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'visibility_modifier',
							content: {
								type: 'SYMBOL',
								name: 'visibility_modifier'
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
					value: 'struct'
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
							type: 'SYMBOL',
							name: 'struct_item_arm1',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm1',
								variantOf: 'struct_item',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'struct_item_arm2',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm2',
								variantOf: 'struct_item',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: ';',
							annotations: {
								variantOf: 'struct_item',
								definedBy: 'enrich'
							}
						}
					]
				}
			]
		},
		union_item: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'visibility_modifier',
							content: {
								type: 'SYMBOL',
								name: 'visibility_modifier'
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
					value: 'union'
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
							name: 'where_clause',
							content: {
								type: 'SYMBOL',
								name: 'where_clause'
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
						name: 'field_declaration_list'
					}
				}
			]
		},
		enum_item: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'visibility_modifier',
							content: {
								type: 'SYMBOL',
								name: 'visibility_modifier'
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
							name: 'where_clause',
							content: {
								type: 'SYMBOL',
								name: 'where_clause'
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
						name: 'enum_variant_list'
					}
				}
			]
		},
		enum_variant_list: {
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
								name: 'enum_variant_list_elements',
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
		enum_variant: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'visibility_modifier',
							content: {
								type: 'SYMBOL',
								name: 'visibility_modifier'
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
						name: 'identifier'
					}
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: 'field_declaration_list'
									},
									{
										type: 'SYMBOL',
										name: 'ordered_field_declaration_list'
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
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_enum_variant_optional1',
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
		field_declaration_list: {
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
								name: 'field_declaration_list_elements',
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
		field_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'visibility_modifier',
							content: {
								type: 'SYMBOL',
								name: 'visibility_modifier'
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
						name: '_field_identifier'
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
						name: '_type'
					}
				}
			]
		},
		ordered_field_declaration_list: {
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
								name: 'ordered_field_declaration_list_elements',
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
		extern_crate_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'visibility_modifier',
							content: {
								type: 'SYMBOL',
								name: 'visibility_modifier'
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
					value: 'extern'
				},
				{
					type: 'FIELD',
					name: 'crate',
					content: {
						type: 'SYMBOL',
						name: 'crate'
					},
					annotations: {
						fieldSource: 'enriched'
					}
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
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_extern_crate_declaration_optional1',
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
					value: ';'
				}
			]
		},
		const_item: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'visibility_modifier',
							content: {
								type: 'SYMBOL',
								name: 'visibility_modifier'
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
					value: 'const'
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
					type: 'STRING',
					value: ':'
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: '_type'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_enum_variant_optional1',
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
					value: ';'
				}
			]
		},
		static_item: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'visibility_modifier',
							content: {
								type: 'SYMBOL',
								name: 'visibility_modifier'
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
					value: 'static'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'ref',
							content: {
								type: 'SYMBOL',
								name: '_kw_ref'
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
							name: 'mutable_specifier',
							content: {
								type: 'SYMBOL',
								name: 'mutable_specifier'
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
						name: 'identifier'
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
						name: '_type'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_enum_variant_optional1',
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
					value: ';'
				}
			]
		},
		type_item: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'visibility_modifier',
							content: {
								type: 'SYMBOL',
								name: 'visibility_modifier'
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
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'where_clause1',
							content: {
								type: 'SYMBOL',
								name: 'where_clause'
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
					value: '='
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: '_type'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'where_clause2',
							content: {
								type: 'SYMBOL',
								name: 'where_clause'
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
					value: ';'
				}
			]
		},
		function_item: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'visibility_modifier',
							content: {
								type: 'SYMBOL',
								name: 'visibility_modifier'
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
							name: 'function_modifiers',
							content: {
								type: 'SYMBOL',
								name: 'function_modifiers'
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
					value: 'fn'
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
								type: 'SYMBOL',
								name: 'metavariable'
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
					type: 'FIELD',
					name: 'parameters',
					content: {
						type: 'SYMBOL',
						name: 'parameters'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_function_item_optional1',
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
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'where_clause',
							content: {
								type: 'SYMBOL',
								name: 'where_clause'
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
						name: 'block'
					}
				}
			]
		},
		function_signature_item: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'visibility_modifier',
							content: {
								type: 'SYMBOL',
								name: 'visibility_modifier'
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
							name: 'function_modifiers',
							content: {
								type: 'SYMBOL',
								name: 'function_modifiers'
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
					value: 'fn'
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
								type: 'SYMBOL',
								name: 'metavariable'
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
					type: 'FIELD',
					name: 'parameters',
					content: {
						type: 'SYMBOL',
						name: 'parameters'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_function_item_optional1',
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
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'where_clause',
							content: {
								type: 'SYMBOL',
								name: 'where_clause'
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
					value: ';'
				}
			]
		},
		function_modifiers: {
			type: 'FIELD',
			name: 'elements',
			content: {
				type: 'REPEAT1',
				content: {
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_kw_async'
						},
						{
							type: 'SYMBOL',
							name: '_kw_default'
						},
						{
							type: 'SYMBOL',
							name: '_kw_const'
						},
						{
							type: 'SYMBOL',
							name: '_kw_unsafe'
						},
						{
							type: 'SYMBOL',
							name: 'extern_modifier'
						}
					]
				}
			},
			annotations: {
				fieldSource: 'enriched'
			}
		},
		where_clause: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: 'where'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'where_predicates',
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
		where_predicate: {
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
								name: 'lifetime'
							},
							{
								type: 'SYMBOL',
								name: '_type_identifier'
							},
							{
								type: 'SYMBOL',
								name: 'scoped_type_identifier'
							},
							{
								type: 'SYMBOL',
								name: 'generic_type'
							},
							{
								type: 'SYMBOL',
								name: 'reference_type'
							},
							{
								type: 'SYMBOL',
								name: 'pointer_type'
							},
							{
								type: 'SYMBOL',
								name: 'tuple_type'
							},
							{
								type: 'SYMBOL',
								name: 'array_type'
							},
							{
								type: 'SYMBOL',
								name: 'higher_ranked_trait_bound'
							},
							{
								type: 'ALIAS',
								named: true,
								value: 'primitive_type',
								content: {
									type: 'SYMBOL',
									name: '_primitive_type'
								}
							}
						]
					}
				},
				{
					type: 'FIELD',
					name: 'bounds',
					content: {
						type: 'SYMBOL',
						name: 'trait_bounds'
					}
				}
			]
		},
		impl_item: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'unsafe',
							content: {
								type: 'SYMBOL',
								name: '_kw_unsafe'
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
					value: 'impl'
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
							type: 'SYMBOL',
							name: 'impl_item_group',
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
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: '_type'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'where_clause',
							content: {
								type: 'SYMBOL',
								name: 'where_clause'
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
							name: 'body',
							content: {
								type: 'SYMBOL',
								name: 'declaration_list'
							},
							annotations: {
								variantOf: 'impl_item',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: ';',
							annotations: {
								variantOf: 'impl_item',
								definedBy: 'enrich'
							}
						}
					]
				}
			]
		},
		trait_item: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'visibility_modifier',
							content: {
								type: 'SYMBOL',
								name: 'visibility_modifier'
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
							name: 'unsafe',
							content: {
								type: 'SYMBOL',
								name: '_kw_unsafe'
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
					value: 'trait'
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
					type: 'FIELD',
					name: 'bounds',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'trait_bounds'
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
							name: 'where_clause',
							content: {
								type: 'SYMBOL',
								name: 'where_clause'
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
						name: 'declaration_list'
					}
				}
			]
		},
		associated_type: {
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
					type: 'FIELD',
					name: 'bounds',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'trait_bounds'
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
							name: 'where_clause',
							content: {
								type: 'SYMBOL',
								name: 'where_clause'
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
					value: ';'
				}
			]
		},
		trait_bounds: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: ':'
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'element',
							content: {
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: '_type'
									},
									{
										type: 'SYMBOL',
										name: 'lifetime'
									},
									{
										type: 'SYMBOL',
										name: 'higher_ranked_trait_bound'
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
										type: 'STRING',
										value: '+'
									},
									{
										type: 'FIELD',
										name: 'element',
										content: {
											type: 'CHOICE',
											members: [
												{
													type: 'SYMBOL',
													name: '_type'
												},
												{
													type: 'SYMBOL',
													name: 'lifetime'
												},
												{
													type: 'SYMBOL',
													name: 'higher_ranked_trait_bound'
												}
											]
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
		higher_ranked_trait_bound: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'for'
				},
				{
					type: 'FIELD',
					name: 'type_parameters',
					content: {
						type: 'SYMBOL',
						name: 'type_parameters'
					}
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: '_type'
					}
				}
			]
		},
		removed_trait_bound: {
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
						name: '_type'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		type_parameters: {
			type: 'PREC',
			content: {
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
			value: 1
		},
		const_parameter: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'const'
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
					type: 'STRING',
					value: ':'
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: '_type'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_const_parameter_optional1',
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
		type_parameter: {
			type: 'PREC',
			content: {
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
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'bounds',
								content: {
									type: 'SYMBOL',
									name: 'trait_bounds'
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
								name: '_type_parameter_optional1',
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
			value: 1
		},
		lifetime_parameter: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'name',
						content: {
							type: 'SYMBOL',
							name: 'lifetime'
						}
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'bounds',
								content: {
									type: 'SYMBOL',
									name: 'trait_bounds'
								}
							},
							{
								type: 'BLANK'
							}
						]
					}
				]
			},
			value: 1
		},
		let_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'let'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'mutable_specifier',
							content: {
								type: 'SYMBOL',
								name: 'mutable_specifier'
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
						type: 'SYMBOL',
						name: '_pattern'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_let_declaration_optional1',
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
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_enum_variant_optional1',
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
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_let_declaration_optional2',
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
					value: ';'
				}
			]
		},
		use_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'visibility_modifier',
							content: {
								type: 'SYMBOL',
								name: 'visibility_modifier'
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
					value: 'use'
				},
				{
					type: 'FIELD',
					name: 'argument',
					content: {
						type: 'SYMBOL',
						name: '_use_clause'
					}
				},
				{
					type: 'STRING',
					value: ';'
				}
			]
		},
		_use_clause: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: '_path',
					annotations: {
						variant: 'path',
						variantOf: '_use_clause',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'use_as_clause',
					annotations: {
						variant: 'as',
						variantOf: '_use_clause',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'use_list',
					annotations: {
						variant: 'list',
						variantOf: '_use_clause',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'scoped_use_list',
					annotations: {
						variant: 'scoped_list',
						variantOf: '_use_clause',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'use_wildcard',
					annotations: {
						variant: 'wildcard',
						variantOf: '_use_clause',
						definedBy: 'enrich'
					}
				}
			]
		},
		scoped_use_list: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'path',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_path'
							},
							{
								type: 'BLANK'
							}
						]
					}
				},
				{
					type: 'STRING',
					value: '::'
				},
				{
					type: 'FIELD',
					name: 'list',
					content: {
						type: 'SYMBOL',
						name: 'use_list'
					}
				}
			]
		},
		use_list: {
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
							name: 'use_clauses',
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
		use_as_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'path',
					content: {
						type: 'SYMBOL',
						name: '_path'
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
						name: 'identifier'
					}
				}
			]
		},
		use_wildcard: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'use_wildcard_group',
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
					value: '*'
				}
			]
		},
		parameters: {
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
								name: 'parameters_elements',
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
		self_parameter: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: '&'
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
							name: 'lifetime',
							content: {
								type: 'SYMBOL',
								name: 'lifetime'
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
							name: 'mutable_specifier',
							content: {
								type: 'SYMBOL',
								name: 'mutable_specifier'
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
					name: 'self',
					content: {
						type: 'SYMBOL',
						name: 'self'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		variadic_parameter: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'mutable_specifier',
							content: {
								type: 'SYMBOL',
								name: 'mutable_specifier'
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
							name: '_variadic_parameter_optional1',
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
					value: '...'
				}
			]
		},
		parameter: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'mutable_specifier',
							content: {
								type: 'SYMBOL',
								name: 'mutable_specifier'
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
								name: '_pattern'
							},
							{
								type: 'SYMBOL',
								name: 'self'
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
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: '_type'
					}
				}
			]
		},
		extern_modifier: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'extern'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'string_literal',
							content: {
								type: 'SYMBOL',
								name: 'string_literal'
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
			]
		},
		visibility_modifier: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'crate',
					annotations: {
						variant: 'crate',
						variantOf: 'visibility_modifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'visibility_modifier_arm',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm',
						variantOf: 'visibility_modifier',
						definedBy: 'enrich'
					}
				}
			]
		},
		_type: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'abstract_type',
					annotations: {
						variant: 'abstract',
						variantOf: '_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'reference_type',
					annotations: {
						variant: 'reference',
						variantOf: '_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'metavariable',
					annotations: {
						variant: 'metavariable',
						variantOf: '_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'pointer_type',
					annotations: {
						variant: 'pointer',
						variantOf: '_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'generic_type',
					annotations: {
						variant: 'generic',
						variantOf: '_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'scoped_type_identifier',
					annotations: {
						variant: 'scoped_identifier',
						variantOf: '_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'tuple_type',
					annotations: {
						variant: 'tuple',
						variantOf: '_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'unit_type',
					annotations: {
						variant: 'unit',
						variantOf: '_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'array_type',
					annotations: {
						variant: 'array',
						variantOf: '_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'function_type',
					annotations: {
						variant: 'function',
						variantOf: '_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: '_type_identifier',
					annotations: {
						variant: 'identifier',
						variantOf: '_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'macro_invocation',
					annotations: {
						variant: 'macro_invocation',
						variantOf: '_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'never_type',
					annotations: {
						variant: 'never',
						variantOf: '_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'dynamic_type',
					annotations: {
						variant: 'dynamic',
						variantOf: '_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'bounded_type',
					annotations: {
						variant: 'bounded',
						variantOf: '_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'removed_trait_bound',
					annotations: {
						variant: 'removed_trait_bound',
						variantOf: '_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'ALIAS',
					named: true,
					value: 'primitive_type',
					content: {
						type: 'SYMBOL',
						name: '_primitive_type',
						annotations: {
							variant: 'primitive',
							variantOf: '_type',
							definedBy: 'enrich'
						}
					}
				}
			]
		},
		bracketed_type: {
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
							name: '_type',
							annotations: {
								variant: 'type',
								variantOf: 'bracketed_type',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'qualified_type',
							annotations: {
								variant: 'qualified_type',
								variantOf: 'bracketed_type',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'STRING',
					value: '>'
				}
			]
		},
		qualified_type: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: '_type'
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
						name: '_type'
					}
				}
			]
		},
		lifetime: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: "'"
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
			value: 1
		},
		array_type: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '['
				},
				{
					type: 'FIELD',
					name: 'element',
					content: {
						type: 'SYMBOL',
						name: '_type'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_array_type_optional1',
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
		for_lifetimes: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'for'
				},
				{
					type: 'STRING',
					value: '<'
				},
				{
					type: 'SYMBOL',
					name: 'lifetimes',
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
		function_type: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'for_lifetimes',
							content: {
								type: 'SYMBOL',
								name: 'for_lifetimes'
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
					type: 'PREC',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'CHOICE',
								members: [
									{
										type: 'FIELD',
										name: 'trait',
										content: {
											type: 'CHOICE',
											members: [
												{
													type: 'SYMBOL',
													name: '_type_identifier'
												},
												{
													type: 'SYMBOL',
													name: 'scoped_type_identifier'
												}
											]
										},
										annotations: {
											variantOf: 'function_type',
											definedBy: 'enrich'
										}
									},
									{
										type: 'SYMBOL',
										name: 'function_type_arm',
										annotations: {
											symbolSource: 'group-lift',
											variant: 'arm',
											variantOf: 'function_type',
											definedBy: 'enrich'
										}
									}
								]
							},
							{
								type: 'FIELD',
								name: 'parameters',
								content: {
									type: 'SYMBOL',
									name: 'parameters'
								}
							}
						]
					},
					value: 15
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_function_item_optional1',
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
		tuple_type: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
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
					value: ')'
				}
			]
		},
		unit_type: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'STRING',
					value: ')'
				}
			]
		},
		generic_function: {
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
									name: 'scoped_identifier'
								},
								{
									type: 'SYMBOL',
									name: 'field_expression'
								}
							]
						}
					},
					{
						type: 'STRING',
						value: '::'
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
			value: 1
		},
		generic_type: {
			type: 'PREC',
			content: {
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
										value: 'union'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'gen'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'STRING',
										value: 'raw'
									},
									named: true,
									value: 'identifier'
								},
								{
									type: 'SYMBOL',
									name: 'scoped_type_identifier'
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
			value: 1
		},
		generic_type_with_turbofish: {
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
								name: 'scoped_identifier'
							}
						]
					}
				},
				{
					type: 'STRING',
					value: '::'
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
		bounded_type: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'lifetime',
								annotations: {
									variant: 'lifetime',
									variantOf: 'bounded_type',
									definedBy: 'enrich'
								}
							},
							{
								type: 'SYMBOL',
								name: '_type',
								annotations: {
									variant: 'type',
									variantOf: 'bounded_type',
									definedBy: 'enrich'
								}
							},
							{
								type: 'SYMBOL',
								name: 'use_bounds',
								annotations: {
									variant: 'use_bounds',
									variantOf: 'bounded_type',
									definedBy: 'enrich'
								}
							}
						]
					},
					{
						type: 'STRING',
						value: '+'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'lifetime',
								annotations: {
									variant: 'lifetime',
									variantOf: 'bounded_type',
									definedBy: 'enrich'
								}
							},
							{
								type: 'SYMBOL',
								name: '_type',
								annotations: {
									variant: 'type',
									variantOf: 'bounded_type',
									definedBy: 'enrich'
								}
							},
							{
								type: 'SYMBOL',
								name: 'use_bounds',
								annotations: {
									variant: 'use_bounds',
									variantOf: 'bounded_type',
									definedBy: 'enrich'
								}
							}
						]
					}
				]
			},
			value: -1
		},
		use_bounds: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'use'
				},
				{
					type: 'TOKEN',
					content: {
						type: 'PREC',
						content: {
							type: 'STRING',
							value: '<'
						},
						value: 1
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'use_bounds_elements',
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
					value: '>'
				}
			]
		},
		type_arguments: {
			type: 'SEQ',
			members: [
				{
					type: 'TOKEN',
					content: {
						type: 'PREC',
						content: {
							type: 'STRING',
							value: '<'
						},
						value: 1
					}
				},
				{
					type: 'FIELD',
					name: 'elements',
					content: {
						type: 'SYMBOL',
						name: 'type_arguments_elements',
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
		type_binding: {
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
					type: 'STRING',
					value: '='
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: '_type'
					}
				}
			]
		},
		reference_type: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '&'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'lifetime',
							content: {
								type: 'SYMBOL',
								name: 'lifetime'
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
							name: 'mutable_specifier',
							content: {
								type: 'SYMBOL',
								name: 'mutable_specifier'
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
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: '_type'
					}
				}
			]
		},
		pointer_type: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '*'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: 'const',
							annotations: {
								variantOf: 'pointer_type',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'mutable_specifier',
							annotations: {
								variant: 'mutable_specifier',
								variantOf: 'pointer_type',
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
						name: '_type'
					}
				}
			]
		},
		never_type: {
			type: 'STRING',
			value: '!'
		},
		abstract_type: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'impl'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_abstract_type_optional1',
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
					name: 'trait',
					content: {
						type: 'PREC',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: '_type_identifier'
								},
								{
									type: 'SYMBOL',
									name: 'scoped_type_identifier'
								},
								{
									type: 'SYMBOL',
									name: 'removed_trait_bound'
								},
								{
									type: 'SYMBOL',
									name: 'generic_type'
								},
								{
									type: 'SYMBOL',
									name: 'function_type'
								},
								{
									type: 'SYMBOL',
									name: 'tuple_type'
								},
								{
									type: 'SYMBOL',
									name: 'bounded_type'
								}
							]
						},
						value: 1
					}
				}
			]
		},
		dynamic_type: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'dyn'
				},
				{
					type: 'FIELD',
					name: 'trait',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'higher_ranked_trait_bound'
							},
							{
								type: 'SYMBOL',
								name: '_type_identifier'
							},
							{
								type: 'SYMBOL',
								name: 'scoped_type_identifier'
							},
							{
								type: 'SYMBOL',
								name: 'generic_type'
							},
							{
								type: 'SYMBOL',
								name: 'function_type'
							},
							{
								type: 'SYMBOL',
								name: 'tuple_type'
							}
						]
					}
				}
			]
		},
		mutable_specifier: {
			type: 'STRING',
			value: 'mut'
		},
		_expression_except_range: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'unary_expression',
					annotations: {
						variant: 'unary',
						variantOf: '_expression_except_range',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'reference_expression',
					annotations: {
						variant: 'reference',
						variantOf: '_expression_except_range',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'try_expression',
					annotations: {
						variant: 'try',
						variantOf: '_expression_except_range',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'binary_expression',
					annotations: {
						variant: 'binary',
						variantOf: '_expression_except_range',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'assignment_expression',
					annotations: {
						variant: 'assignment',
						variantOf: '_expression_except_range',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'compound_assignment_expr',
					annotations: {
						variant: 'compound_assignment',
						variantOf: '_expression_except_range',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'type_cast_expression',
					annotations: {
						variant: 'type_cast',
						variantOf: '_expression_except_range',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'call_expression',
					annotations: {
						variant: 'call',
						variantOf: '_expression_except_range',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'return_expression',
					annotations: {
						variant: 'return',
						variantOf: '_expression_except_range',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'yield_expression',
					annotations: {
						variant: 'yield',
						variantOf: '_expression_except_range',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: '_literal',
					annotations: {
						variant: 'literal',
						variantOf: '_expression_except_range',
						definedBy: 'enrich'
					}
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SYMBOL',
						name: 'identifier',
						annotations: {
							variant: 'identifier',
							variantOf: '_expression_except_range',
							definedBy: 'enrich'
						}
					},
					value: 0
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'u8'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'i8'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'u16'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'i16'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'u32'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'i32'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'u64'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'i64'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'u128'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'i128'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'isize'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'usize'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'f32'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'f64'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'bool'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'str'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'char'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'CHOICE',
						members: [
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
									value: 'union'
								},
								named: true,
								value: 'identifier'
							},
							{
								type: 'ALIAS',
								content: {
									type: 'STRING',
									value: 'gen'
								},
								named: true,
								value: 'identifier'
							},
							{
								type: 'ALIAS',
								content: {
									type: 'STRING',
									value: 'raw'
								},
								named: true,
								value: 'identifier'
							}
						]
					},
					value: 0
				},
				{
					type: 'SYMBOL',
					name: 'self',
					annotations: {
						variant: 'self',
						variantOf: '_expression_except_range',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'scoped_identifier',
					annotations: {
						variant: 'scoped_identifier',
						variantOf: '_expression_except_range',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'generic_function',
					annotations: {
						variant: 'generic_function',
						variantOf: '_expression_except_range',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'await_expression',
					annotations: {
						variant: 'await',
						variantOf: '_expression_except_range',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'field_expression',
					annotations: {
						variant: 'field',
						variantOf: '_expression_except_range',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'array_expression',
					annotations: {
						variant: 'array',
						variantOf: '_expression_except_range',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'tuple_expression',
					annotations: {
						variant: 'tuple',
						variantOf: '_expression_except_range',
						definedBy: 'enrich'
					}
				},
				{
					type: 'PREC',
					content: {
						type: 'SYMBOL',
						name: 'macro_invocation',
						annotations: {
							variant: 'macro_invocation',
							variantOf: '_expression_except_range',
							definedBy: 'enrich'
						}
					},
					value: 1
				},
				{
					type: 'SYMBOL',
					name: 'unit_expression',
					annotations: {
						variant: 'unit',
						variantOf: '_expression_except_range',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'break_expression',
					annotations: {
						variant: 'break',
						variantOf: '_expression_except_range',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'continue_expression',
					annotations: {
						variant: 'continue',
						variantOf: '_expression_except_range',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'index_expression',
					annotations: {
						variant: 'index',
						variantOf: '_expression_except_range',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'metavariable',
					annotations: {
						variant: 'metavariable',
						variantOf: '_expression_except_range',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'closure_expression',
					annotations: {
						variant: 'closure',
						variantOf: '_expression_except_range',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'parenthesized_expression',
					annotations: {
						variant: 'parenthesized',
						variantOf: '_expression_except_range',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'struct_expression',
					annotations: {
						variant: 'struct',
						variantOf: '_expression_except_range',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: '_expression_ending_with_block',
					annotations: {
						variant: 'ending_with_block',
						variantOf: '_expression_except_range',
						definedBy: 'enrich'
					}
				}
			]
		},
		_expression: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: '_expression_except_range',
					annotations: {
						variant: 'except_range',
						variantOf: '_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'range_expression',
					annotations: {
						variant: 'range',
						variantOf: '_expression',
						definedBy: 'enrich'
					}
				}
			]
		},
		_expression_ending_with_block: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'unsafe_block',
					annotations: {
						variant: 'unsafe_block',
						variantOf: '_expression_ending_with_block',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'async_block',
					annotations: {
						variant: 'async_block',
						variantOf: '_expression_ending_with_block',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'gen_block',
					annotations: {
						variant: 'gen_block',
						variantOf: '_expression_ending_with_block',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'try_block',
					annotations: {
						variant: 'try_block',
						variantOf: '_expression_ending_with_block',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'block',
					annotations: {
						variant: 'block',
						variantOf: '_expression_ending_with_block',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'if_expression',
					annotations: {
						variant: 'if_expression',
						variantOf: '_expression_ending_with_block',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'match_expression',
					annotations: {
						variant: 'match_expression',
						variantOf: '_expression_ending_with_block',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'while_expression',
					annotations: {
						variant: 'while_expression',
						variantOf: '_expression_ending_with_block',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'loop_expression',
					annotations: {
						variant: 'loop_expression',
						variantOf: '_expression_ending_with_block',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'for_expression',
					annotations: {
						variant: 'for_expression',
						variantOf: '_expression_ending_with_block',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'const_block',
					annotations: {
						variant: 'const_block',
						variantOf: '_expression_ending_with_block',
						definedBy: 'enrich'
					}
				}
			]
		},
		macro_invocation: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'macro',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'scoped_identifier'
							},
							{
								type: 'SYMBOL',
								name: 'identifier'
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
									value: 'union'
								},
								named: true,
								value: 'identifier'
							},
							{
								type: 'ALIAS',
								content: {
									type: 'STRING',
									value: 'gen'
								},
								named: true,
								value: 'identifier'
							},
							{
								type: 'ALIAS',
								content: {
									type: 'STRING',
									value: 'raw'
								},
								named: true,
								value: 'identifier'
							}
						]
					}
				},
				{
					type: 'STRING',
					value: '!'
				},
				{
					type: 'FIELD',
					name: 'delim_token_tree',
					content: {
						type: 'SYMBOL',
						name: 'delim_token_tree'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		delim_token_tree: {
			type: 'CHOICE',
			members: [
				{
					type: 'SEQ',
					members: [
						{
							type: 'STRING',
							value: '('
						},
						{
							type: 'FIELD',
							name: 'delim_tokens',
							content: {
								type: 'REPEAT',
								content: {
									type: 'SYMBOL',
									name: '_delim_tokens'
								}
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'STRING',
							value: ')'
						}
					],
					annotations: {
						variantOf: 'delim_token_tree',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'STRING',
							value: '['
						},
						{
							type: 'FIELD',
							name: 'delim_tokens',
							content: {
								type: 'REPEAT',
								content: {
									type: 'SYMBOL',
									name: '_delim_tokens'
								}
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'STRING',
							value: ']'
						}
					],
					annotations: {
						variantOf: 'delim_token_tree',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'STRING',
							value: '{'
						},
						{
							type: 'FIELD',
							name: 'delim_tokens',
							content: {
								type: 'REPEAT',
								content: {
									type: 'SYMBOL',
									name: '_delim_tokens'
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
					],
					annotations: {
						variantOf: 'delim_token_tree',
						definedBy: 'enrich'
					}
				}
			]
		},
		_delim_tokens: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: '_non_delim_token',
					annotations: {
						variant: 'non_token',
						variantOf: '_delim_tokens',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'delim_token_tree',
					annotations: {
						variant: 'token_tree',
						variantOf: '_delim_tokens',
						definedBy: 'enrich'
					}
				}
			]
		},
		_non_delim_token: {
			type: 'CHOICE',
			members: [
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_non_special_token',
						annotations: {
							variant: 'special',
							variantOf: '_non_delim_token',
							definedBy: 'enrich'
						}
					},
					named: true,
					value: 'non_special_token',
					annotations: {
						aliasSource: 'visible-group'
					}
				},
				{
					type: 'STRING',
					value: '$',
					annotations: {
						variantOf: '_non_delim_token',
						definedBy: 'enrich'
					}
				}
			]
		},
		scoped_identifier: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'path',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: '_path'
									},
									{
										type: 'SYMBOL',
										name: 'bracketed_type'
									},
									{
										type: 'SYMBOL',
										name: 'generic_type_with_turbofish'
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
					value: '::'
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
								type: 'SYMBOL',
								name: 'super'
							}
						]
					}
				}
			]
		},
		scoped_type_identifier_in_expression_position: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'path',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'CHOICE',
									members: [
										{
											type: 'SYMBOL',
											name: '_path'
										},
										{
											type: 'SYMBOL',
											name: 'generic_type_with_turbofish'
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
						value: '::'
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
			value: -2
		},
		scoped_type_identifier: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'path',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: '_path'
									},
									{
										type: 'SYMBOL',
										name: 'generic_type_with_turbofish'
									},
									{
										type: 'SYMBOL',
										name: 'bracketed_type'
									},
									{
										type: 'SYMBOL',
										name: 'generic_type'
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
					value: '::'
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
		range_expression: {
			type: 'PREC_LEFT',
			content: {
				type: 'CHOICE',
				members: [
					{
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'expression',
								content: {
									type: 'SYMBOL',
									name: '_expression'
								},
								annotations: {
									fieldSource: 'enriched'
								}
							},
							{
								type: 'CHOICE',
								members: [
									{
										type: 'STRING',
										value: '..'
									},
									{
										type: 'STRING',
										value: '...'
									},
									{
										type: 'STRING',
										value: '..='
									}
								]
							},
							{
								type: 'SYMBOL',
								name: '_expression'
							}
						],
						annotations: {
							variantOf: 'range_expression',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'expression',
								content: {
									type: 'SYMBOL',
									name: '_expression'
								},
								annotations: {
									fieldSource: 'enriched'
								}
							},
							{
								type: 'STRING',
								value: '..'
							}
						],
						annotations: {
							variantOf: 'range_expression',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SEQ',
						members: [
							{
								type: 'STRING',
								value: '..'
							},
							{
								type: 'FIELD',
								name: 'expression',
								content: {
									type: 'SYMBOL',
									name: '_expression'
								},
								annotations: {
									fieldSource: 'enriched'
								}
							}
						],
						annotations: {
							variantOf: 'range_expression',
							definedBy: 'enrich'
						}
					},
					{
						type: 'STRING',
						value: '..',
						annotations: {
							variantOf: 'range_expression',
							definedBy: 'enrich'
						}
					}
				]
			},
			value: 1
		},
		unary_expression: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'STRING',
								value: '-',
								annotations: {
									variantOf: 'unary_expression',
									definedBy: 'enrich'
								}
							},
							{
								type: 'STRING',
								value: '*',
								annotations: {
									variantOf: 'unary_expression',
									definedBy: 'enrich'
								}
							},
							{
								type: 'STRING',
								value: '!',
								annotations: {
									variantOf: 'unary_expression',
									definedBy: 'enrich'
								}
							}
						]
					},
					{
						type: 'FIELD',
						name: 'expression',
						content: {
							type: 'SYMBOL',
							name: '_expression'
						},
						annotations: {
							fieldSource: 'enriched'
						}
					}
				]
			},
			value: 12
		},
		try_expression: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'expression',
						content: {
							type: 'SYMBOL',
							name: '_expression'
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
			value: 13
		},
		reference_expression: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '&'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'reference_expression_arm',
								annotations: {
									symbolSource: 'group-lift',
									variant: 'arm',
									variantOf: 'reference_expression',
									definedBy: 'enrich'
								}
							},
							{
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: 'mutable_specifier'
									},
									{
										type: 'BLANK'
									}
								],
								annotations: {
									variantOf: 'reference_expression',
									definedBy: 'enrich'
								}
							}
						]
					},
					{
						type: 'FIELD',
						name: 'value',
						content: {
							type: 'SYMBOL',
							name: '_expression'
						}
					}
				]
			},
			value: 12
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
									name: '_expression'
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
									name: '_expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 3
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
									name: '_expression'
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
									name: '_expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 2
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
									name: '_expression'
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
									name: '_expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 7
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
									name: '_expression'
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
									name: '_expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 5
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
									name: '_expression'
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
									name: '_expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 6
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
									name: '_expression'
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
											value: '=='
										},
										{
											type: 'STRING',
											value: '!='
										},
										{
											type: 'STRING',
											value: '<'
										},
										{
											type: 'STRING',
											value: '<='
										},
										{
											type: 'STRING',
											value: '>'
										},
										{
											type: 'STRING',
											value: '>='
										}
									]
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: '_expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 4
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
									name: '_expression'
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
											value: '<<'
										},
										{
											type: 'STRING',
											value: '>>'
										}
									]
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: '_expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 8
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
									name: '_expression'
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
											value: '+'
										},
										{
											type: 'STRING',
											value: '-'
										}
									]
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: '_expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 9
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
									name: '_expression'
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
											value: '*'
										},
										{
											type: 'STRING',
											value: '/'
										},
										{
											type: 'STRING',
											value: '%'
										}
									]
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: '_expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 10
				}
			]
		},
		assignment_expression: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'left',
						content: {
							type: 'SYMBOL',
							name: '_expression'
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
							name: '_expression'
						}
					}
				]
			},
			value: 0
		},
		compound_assignment_expr: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'left',
						content: {
							type: 'SYMBOL',
							name: '_expression'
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
									value: '&='
								},
								{
									type: 'STRING',
									value: '|='
								},
								{
									type: 'STRING',
									value: '^='
								},
								{
									type: 'STRING',
									value: '<<='
								},
								{
									type: 'STRING',
									value: '>>='
								}
							]
						}
					},
					{
						type: 'FIELD',
						name: 'right',
						content: {
							type: 'SYMBOL',
							name: '_expression'
						}
					}
				]
			},
			value: 0
		},
		type_cast_expression: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'value',
						content: {
							type: 'SYMBOL',
							name: '_expression'
						}
					},
					{
						type: 'STRING',
						value: 'as'
					},
					{
						type: 'FIELD',
						name: 'type',
						content: {
							type: 'SYMBOL',
							name: '_type'
						}
					}
				]
			},
			value: 11
		},
		return_expression: {
			type: 'CHOICE',
			members: [
				{
					type: 'PREC_LEFT',
					content: {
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
									type: 'SYMBOL',
									name: '_expression'
								},
								annotations: {
									fieldSource: 'enriched'
								}
							}
						],
						annotations: {
							variantOf: 'return_expression',
							definedBy: 'enrich'
						}
					},
					value: 0
				},
				{
					type: 'PREC',
					content: {
						type: 'STRING',
						value: 'return',
						annotations: {
							variantOf: 'return_expression',
							definedBy: 'enrich'
						}
					},
					value: -1
				}
			]
		},
		yield_expression: {
			type: 'CHOICE',
			members: [
				{
					type: 'PREC_LEFT',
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
									type: 'SYMBOL',
									name: '_expression'
								},
								annotations: {
									fieldSource: 'enriched'
								}
							}
						],
						annotations: {
							variantOf: 'yield_expression',
							definedBy: 'enrich'
						}
					},
					value: 0
				},
				{
					type: 'PREC',
					content: {
						type: 'STRING',
						value: 'yield',
						annotations: {
							variantOf: 'yield_expression',
							definedBy: 'enrich'
						}
					},
					value: -1
				}
			]
		},
		call_expression: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'function',
						content: {
							type: 'SYMBOL',
							name: '_expression_except_range'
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
			value: 15
		},
		arguments: {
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
								name: 'arguments_elements',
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
		array_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '['
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'attribute_item'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'array_expression_arm',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm',
								variantOf: 'array_expression',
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
											name: 'elements',
											content: {
												type: 'SYMBOL',
												name: 'arguments_elements',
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
								}
							],
							annotations: {
								variantOf: 'array_expression',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'STRING',
					value: ']'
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
					type: 'FIELD',
					name: 'expression',
					content: {
						type: 'SYMBOL',
						name: '_expression'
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
		tuple_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'attribute_item'
					}
				},
				{
					type: 'SYMBOL',
					name: 'expressions',
					annotations: {
						symbolSource: 'group-lift'
					}
				},
				{
					type: 'STRING',
					value: ')'
				}
			]
		},
		unit_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'STRING',
					value: ')'
				}
			]
		},
		struct_expression: {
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
								name: 'scoped_type_identifier_in_expression_position'
							},
							{
								type: 'SYMBOL',
								name: 'generic_type_with_turbofish'
							}
						]
					}
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'field_initializer_list'
					}
				}
			]
		},
		field_initializer_list: {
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
							name: 'field_initializer_list_elements',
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
		shorthand_field_initializer: {
			type: 'SEQ',
			members: [
				{
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'attribute_item'
					}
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
		field_initializer: {
			type: 'SEQ',
			members: [
				{
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'attribute_item'
					}
				},
				{
					type: 'FIELD',
					name: 'field',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_field_identifier'
							},
							{
								type: 'SYMBOL',
								name: 'integer_literal'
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
					name: 'value',
					content: {
						type: 'SYMBOL',
						name: '_expression'
					}
				}
			]
		},
		base_field_initializer: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '..'
				},
				{
					type: 'FIELD',
					name: 'expression',
					content: {
						type: 'SYMBOL',
						name: '_expression'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		if_expression: {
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
							name: '_condition'
						}
					},
					{
						type: 'FIELD',
						name: 'consequence',
						content: {
							type: 'SYMBOL',
							name: 'block'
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
		let_condition: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'let'
				},
				{
					type: 'FIELD',
					name: 'pattern',
					content: {
						type: 'SYMBOL',
						name: '_pattern'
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
						type: 'PREC_LEFT',
						content: {
							type: 'SYMBOL',
							name: '_expression'
						},
						value: 3
					}
				}
			]
		},
		_let_chain: {
			type: 'PREC_LEFT',
			content: {
				type: 'CHOICE',
				members: [
					{
						type: 'SEQ',
						members: [
							{
								type: 'SYMBOL',
								name: '_let_chain'
							},
							{
								type: 'STRING',
								value: '&&'
							},
							{
								type: 'SYMBOL',
								name: 'let_condition'
							}
						],
						annotations: {
							variantOf: '_let_chain',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SEQ',
						members: [
							{
								type: 'SYMBOL',
								name: '_let_chain'
							},
							{
								type: 'STRING',
								value: '&&'
							},
							{
								type: 'SYMBOL',
								name: '_expression'
							}
						],
						annotations: {
							variantOf: '_let_chain',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SEQ',
						members: [
							{
								type: 'SYMBOL',
								name: 'let_condition'
							},
							{
								type: 'STRING',
								value: '&&'
							},
							{
								type: 'SYMBOL',
								name: '_expression'
							}
						],
						annotations: {
							variantOf: '_let_chain',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SEQ',
						members: [
							{
								type: 'SYMBOL',
								name: 'let_condition'
							},
							{
								type: 'STRING',
								value: '&&'
							},
							{
								type: 'SYMBOL',
								name: 'let_condition'
							}
						],
						annotations: {
							variantOf: '_let_chain',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SEQ',
						members: [
							{
								type: 'SYMBOL',
								name: '_expression'
							},
							{
								type: 'STRING',
								value: '&&'
							},
							{
								type: 'SYMBOL',
								name: 'let_condition'
							}
						],
						annotations: {
							variantOf: '_let_chain',
							definedBy: 'enrich'
						}
					}
				]
			},
			value: 3
		},
		_condition: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: '_expression',
					annotations: {
						variant: 'expression',
						variantOf: '_condition',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'let_condition',
					annotations: {
						variant: 'let',
						variantOf: '_condition',
						definedBy: 'enrich'
					}
				},
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_let_chain',
						annotations: {
							variant: 'let_chain',
							variantOf: '_condition',
							definedBy: 'enrich'
						}
					},
					named: true,
					value: 'let_chain'
				}
			]
		},
		else_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'else'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'block',
							annotations: {
								variant: 'block',
								variantOf: 'else_clause',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'if_expression',
							annotations: {
								variant: 'if_expression',
								variantOf: 'else_clause',
								definedBy: 'enrich'
							}
						}
					]
				}
			]
		},
		match_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'match'
				},
				{
					type: 'FIELD',
					name: 'value',
					content: {
						type: 'SYMBOL',
						name: '_expression'
					}
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'match_block'
					}
				}
			]
		},
		match_block: {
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
							name: '_match_block_optional1',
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
		match_arm: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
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
										name: 'attribute_item'
									},
									{
										type: 'SYMBOL',
										name: 'inner_attribute_item'
									}
								]
							}
						},
						annotations: {
							fieldSource: 'enriched'
						}
					},
					{
						type: 'FIELD',
						name: 'pattern',
						content: {
							type: 'SYMBOL',
							name: 'match_pattern'
						}
					},
					{
						type: 'STRING',
						value: '=>'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'SEQ',
								members: [
									{
										type: 'FIELD',
										name: 'value',
										content: {
											type: 'SYMBOL',
											name: '_expression'
										}
									},
									{
										type: 'STRING',
										value: ','
									}
								],
								annotations: {
									variantOf: 'match_arm',
									definedBy: 'enrich'
								}
							},
							{
								type: 'FIELD',
								name: 'value',
								content: {
									type: 'PREC',
									content: {
										type: 'SYMBOL',
										name: '_expression_ending_with_block'
									},
									value: 1
								},
								annotations: {
									variantOf: 'match_arm',
									definedBy: 'enrich'
								}
							}
						]
					}
				]
			},
			value: 0
		},
		last_match_arm: {
			type: 'SEQ',
			members: [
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
									name: 'attribute_item'
								},
								{
									type: 'SYMBOL',
									name: 'inner_attribute_item'
								}
							]
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'FIELD',
					name: 'pattern',
					content: {
						type: 'SYMBOL',
						name: 'match_pattern'
					}
				},
				{
					type: 'STRING',
					value: '=>'
				},
				{
					type: 'FIELD',
					name: 'value',
					content: {
						type: 'SYMBOL',
						name: '_expression'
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
			]
		},
		match_pattern: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'pattern',
					content: {
						type: 'SYMBOL',
						name: '_pattern'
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
							name: '_match_pattern_optional1',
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
		while_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_while_expression_optional1',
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
					value: 'while'
				},
				{
					type: 'FIELD',
					name: 'condition',
					content: {
						type: 'SYMBOL',
						name: '_condition'
					}
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'block'
					}
				}
			]
		},
		loop_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_while_expression_optional1',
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
					value: 'loop'
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'block'
					}
				}
			]
		},
		for_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_while_expression_optional1',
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
					value: 'for'
				},
				{
					type: 'FIELD',
					name: 'pattern',
					content: {
						type: 'SYMBOL',
						name: '_pattern'
					}
				},
				{
					type: 'STRING',
					value: 'in'
				},
				{
					type: 'FIELD',
					name: 'value',
					content: {
						type: 'SYMBOL',
						name: '_expression'
					}
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'block'
					}
				}
			]
		},
		const_block: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'const'
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'block'
					}
				}
			]
		},
		closure_expression: {
			type: 'PREC',
			content: {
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
								name: 'move',
								content: {
									type: 'SYMBOL',
									name: '_kw_move'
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
						name: 'parameters',
						content: {
							type: 'SYMBOL',
							name: 'closure_parameters'
						}
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'closure_expression_arm',
								annotations: {
									symbolSource: 'group-lift',
									variant: 'arm',
									variantOf: 'closure_expression',
									definedBy: 'enrich'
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
											name: '_expression'
										},
										{
											type: 'STRING',
											value: '_'
										}
									]
								},
								annotations: {
									variantOf: 'closure_expression',
									definedBy: 'enrich'
								}
							}
						]
					}
				]
			},
			value: -1
		},
		closure_parameters: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '|'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_closure_parameters_optional1',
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
					value: '|'
				}
			]
		},
		label: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: "'"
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
		break_expression: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: 'break'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'label',
								content: {
									type: 'SYMBOL',
									name: 'label'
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
								name: '_expression'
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
		continue_expression: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: 'continue'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'label',
								content: {
									type: 'SYMBOL',
									name: 'label'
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
				]
			},
			value: 0
		},
		index_expression: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'expression1',
						content: {
							type: 'SYMBOL',
							name: '_expression'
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
						name: 'expression2',
						content: {
							type: 'SYMBOL',
							name: '_expression'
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
			value: 15
		},
		await_expression: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'expression',
						content: {
							type: 'SYMBOL',
							name: '_expression'
						},
						annotations: {
							fieldSource: 'enriched'
						}
					},
					{
						type: 'STRING',
						value: '.'
					},
					{
						type: 'STRING',
						value: 'await'
					}
				]
			},
			value: 14
		},
		field_expression: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'value',
						content: {
							type: 'SYMBOL',
							name: '_expression'
						}
					},
					{
						type: 'STRING',
						value: '.'
					},
					{
						type: 'FIELD',
						name: 'field',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: '_field_identifier'
								},
								{
									type: 'SYMBOL',
									name: 'integer_literal'
								}
							]
						}
					}
				]
			},
			value: 14
		},
		unsafe_block: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'unsafe'
				},
				{
					type: 'FIELD',
					name: 'block',
					content: {
						type: 'SYMBOL',
						name: 'block'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		async_block: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'async'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'move',
							content: {
								type: 'SYMBOL',
								name: '_kw_move'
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
					name: 'block',
					content: {
						type: 'SYMBOL',
						name: 'block'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		gen_block: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'gen'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'move',
							content: {
								type: 'SYMBOL',
								name: '_kw_move'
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
					name: 'block',
					content: {
						type: 'SYMBOL',
						name: 'block'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		try_block: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'try'
				},
				{
					type: 'FIELD',
					name: 'block',
					content: {
						type: 'SYMBOL',
						name: 'block'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		block: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_while_expression_optional1',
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
					value: '{'
				},
				{
					type: 'FIELD',
					name: 'statements',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_statement'
						}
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
							name: '_expression'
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
		_pattern: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: '_literal_pattern',
					annotations: {
						variant: 'literal',
						variantOf: '_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'u8'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'i8'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'u16'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'i16'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'u32'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'i32'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'u64'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'i64'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'u128'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'i128'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'isize'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'usize'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'f32'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'f64'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'bool'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'str'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'char'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'SYMBOL',
					name: 'identifier',
					annotations: {
						variant: 'identifier',
						variantOf: '_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'scoped_identifier',
					annotations: {
						variant: 'scoped_identifier',
						variantOf: '_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'generic_pattern',
					annotations: {
						variant: 'generic',
						variantOf: '_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'tuple_pattern',
					annotations: {
						variant: 'tuple',
						variantOf: '_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'tuple_struct_pattern',
					annotations: {
						variant: 'tuple_struct',
						variantOf: '_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'struct_pattern',
					annotations: {
						variant: 'struct',
						variantOf: '_pattern',
						definedBy: 'enrich'
					}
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
						value: 'union'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'gen'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'raw'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'SYMBOL',
					name: 'ref_pattern',
					annotations: {
						variant: 'ref',
						variantOf: '_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'slice_pattern',
					annotations: {
						variant: 'slice',
						variantOf: '_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'captured_pattern',
					annotations: {
						variant: 'captured',
						variantOf: '_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'reference_pattern',
					annotations: {
						variant: 'reference',
						variantOf: '_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'remaining_field_pattern',
					annotations: {
						variant: 'remaining_field',
						variantOf: '_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'mut_pattern',
					annotations: {
						variant: 'mut',
						variantOf: '_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'range_pattern',
					annotations: {
						variant: 'range',
						variantOf: '_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'or_pattern',
					annotations: {
						variant: 'or',
						variantOf: '_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'const_block',
					annotations: {
						variant: 'const_block',
						variantOf: '_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'macro_invocation',
					annotations: {
						variant: 'macro_invocation',
						variantOf: '_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '_',
					annotations: {
						variantOf: '_pattern',
						definedBy: 'enrich'
					}
				}
			]
		},
		generic_pattern: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'identifier',
							annotations: {
								variant: 'identifier',
								variantOf: 'generic_pattern',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'scoped_identifier',
							annotations: {
								variant: 'scoped_identifier',
								variantOf: 'generic_pattern',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'STRING',
					value: '::'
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
		tuple_pattern: {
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
								name: 'tuple_pattern_elements',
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
		slice_pattern: {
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
							name: 'patterns',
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
		tuple_struct_pattern: {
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
								name: 'identifier'
							},
							{
								type: 'SYMBOL',
								name: 'scoped_identifier'
							},
							{
								type: 'SYMBOL',
								name: 'generic_type_with_turbofish'
							}
						]
					}
				},
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'patterns',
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
					value: ')'
				}
			]
		},
		struct_pattern: {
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
								name: 'scoped_type_identifier'
							}
						]
					}
				},
				{
					type: 'STRING',
					value: '{'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'struct_pattern_elements',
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
		field_pattern: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'ref',
							content: {
								type: 'SYMBOL',
								name: '_kw_ref'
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
							name: 'mutable_specifier',
							content: {
								type: 'SYMBOL',
								name: 'mutable_specifier'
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
							name: 'name',
							content: {
								type: 'SYMBOL',
								name: 'identifier'
							},
							annotations: {
								variantOf: 'field_pattern',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'field_pattern_arm',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm',
								variantOf: 'field_pattern',
								definedBy: 'enrich'
							}
						}
					]
				}
			]
		},
		remaining_field_pattern: {
			type: 'STRING',
			value: '..'
		},
		mut_pattern: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'mutable_specifier',
						content: {
							type: 'SYMBOL',
							name: 'mutable_specifier'
						},
						annotations: {
							fieldSource: 'enriched'
						}
					},
					{
						type: 'FIELD',
						name: 'pattern',
						content: {
							type: 'SYMBOL',
							name: '_pattern'
						},
						annotations: {
							fieldSource: 'enriched'
						}
					}
				]
			},
			value: -1
		},
		range_pattern: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'range_pattern_arm2',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm2',
						variantOf: 'range_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'range_pattern_arm3',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm3',
						variantOf: 'range_pattern',
						definedBy: 'enrich'
					}
				}
			]
		},
		ref_pattern: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'ref'
				},
				{
					type: 'FIELD',
					name: 'pattern',
					content: {
						type: 'SYMBOL',
						name: '_pattern'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		captured_pattern: {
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
					value: '@'
				},
				{
					type: 'FIELD',
					name: 'pattern',
					content: {
						type: 'SYMBOL',
						name: '_pattern'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		reference_pattern: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '&'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'mutable_specifier',
							content: {
								type: 'SYMBOL',
								name: 'mutable_specifier'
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
						type: 'SYMBOL',
						name: '_pattern'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		or_pattern: {
			type: 'PREC_LEFT',
			content: {
				type: 'CHOICE',
				members: [
					{
						type: 'SYMBOL',
						name: 'or_pattern_arm',
						annotations: {
							symbolSource: 'group-lift',
							variant: 'arm',
							variantOf: 'or_pattern',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SEQ',
						members: [
							{
								type: 'STRING',
								value: '|'
							},
							{
								type: 'FIELD',
								name: 'pattern',
								content: {
									type: 'SYMBOL',
									name: '_pattern'
								},
								annotations: {
									fieldSource: 'enriched'
								}
							}
						],
						annotations: {
							variantOf: 'or_pattern',
							definedBy: 'enrich'
						}
					}
				]
			},
			value: -2
		},
		_literal: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'string_literal',
					annotations: {
						variant: 'string',
						variantOf: '_literal',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'raw_string_literal',
					annotations: {
						variant: 'raw_string',
						variantOf: '_literal',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'char_literal',
					annotations: {
						variant: 'char',
						variantOf: '_literal',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'boolean_literal',
					annotations: {
						variant: 'boolean',
						variantOf: '_literal',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'integer_literal',
					annotations: {
						variant: 'integer',
						variantOf: '_literal',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'float_literal',
					annotations: {
						variant: 'float',
						variantOf: '_literal',
						definedBy: 'enrich'
					}
				}
			]
		},
		_literal_pattern: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'string_literal',
					annotations: {
						variant: 'string',
						variantOf: '_literal_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'raw_string_literal',
					annotations: {
						variant: 'raw_string',
						variantOf: '_literal_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'char_literal',
					annotations: {
						variant: 'char',
						variantOf: '_literal_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'boolean_literal',
					annotations: {
						variant: 'boolean',
						variantOf: '_literal_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'integer_literal',
					annotations: {
						variant: 'integer',
						variantOf: '_literal_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'float_literal',
					annotations: {
						variant: 'float',
						variantOf: '_literal_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'negative_literal',
					annotations: {
						variant: 'negative',
						variantOf: '_literal_pattern',
						definedBy: 'enrich'
					}
				}
			]
		},
		negative_literal: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '-'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'integer_literal',
							annotations: {
								variant: 'integer_literal',
								variantOf: 'negative_literal',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'float_literal',
							annotations: {
								variant: 'float_literal',
								variantOf: 'negative_literal',
								definedBy: 'enrich'
							}
						}
					]
				}
			]
		},
		integer_literal: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'integer_literal_arm1',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm1',
						variantOf: 'integer_literal',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'integer_literal_arm2',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm2',
						variantOf: 'integer_literal'
					}
				},
				{
					type: 'SYMBOL',
					name: 'integer_literal_arm3',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm3',
						variantOf: 'integer_literal'
					}
				},
				{
					type: 'SYMBOL',
					name: 'integer_literal_arm4',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm4',
						variantOf: 'integer_literal'
					}
				}
			]
		},
		string_literal: {
			type: 'SEQ',
			members: [
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: 'string_literal_text'
					},
					named: false,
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
									name: 'escape_sequence'
								},
								{
									type: 'SYMBOL',
									name: 'string_content'
								}
							]
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: 'string_close'
					},
					named: false,
					value: '"'
				}
			]
		},
		string_literal_text: {
			type: 'PATTERN',
			value: '[bc]?"'
		},
		raw_string_literal: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: '_raw_string_literal_start'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: 'raw_string_literal_content'
					},
					named: true,
					value: 'string_content'
				},
				{
					type: 'SYMBOL',
					name: '_raw_string_literal_end'
				}
			]
		},
		char_literal: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'char_literal_arm1',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm1',
						variantOf: 'char_literal'
					}
				},
				{
					type: 'SYMBOL',
					name: 'char_literal_arm2',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm2',
						variantOf: 'char_literal',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'char_literal_arm3',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm3',
						variantOf: 'char_literal'
					}
				}
			]
		},
		escape_sequence: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'escape_sequence_arm1',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm1',
						variantOf: 'escape_sequence',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'escape_sequence_arm2',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm2',
						variantOf: 'escape_sequence'
					}
				},
				{
					type: 'SYMBOL',
					name: 'escape_sequence_arm3',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm3',
						variantOf: 'escape_sequence'
					}
				},
				{
					type: 'SYMBOL',
					name: 'escape_sequence_arm4',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm4',
						variantOf: 'escape_sequence'
					}
				}
			]
		},
		boolean_literal: {
			type: 'CHOICE',
			members: [
				{
					type: 'STRING',
					value: 'true',
					annotations: {
						variantOf: 'boolean_literal',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'false',
					annotations: {
						variantOf: 'boolean_literal',
						definedBy: 'enrich'
					}
				}
			]
		},
		comment: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'line_comment',
					annotations: {
						variant: 'line_comment',
						variantOf: 'comment',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'block_comment',
					annotations: {
						variant: 'block_comment',
						variantOf: 'comment',
						definedBy: 'enrich'
					}
				}
			]
		},
		line_comment: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '//'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'line_comment_arm1',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm1',
								variantOf: 'line_comment',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'line_comment_arm2',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm2',
								variantOf: 'line_comment',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'line_comment_arm3',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm3',
								variantOf: 'line_comment',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'line_comment_text3',
							annotations: {
								variantOf: 'line_comment',
								definedBy: 'enrich'
							}
						}
					]
				}
			]
		},
		line_comment_text1: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'PREC',
				content: {
					type: 'PATTERN',
					value: '\\/\\/'
				},
				value: 2
			}
		},
		line_comment_text2: {
			type: 'PATTERN',
			value: '.*'
		},
		line_comment_text3: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'PREC',
				content: {
					type: 'PATTERN',
					value: '.*'
				},
				value: 1
			}
		},
		_line_doc_comment_marker: {
			type: 'CHOICE',
			members: [
				{
					type: 'FIELD',
					name: 'outer',
					content: {
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_outer_line_doc_comment_marker'
						},
						named: true,
						value: 'outer_line_doc_comment_marker'
					},
					annotations: {
						variantOf: '_line_doc_comment_marker',
						definedBy: 'enrich'
					}
				},
				{
					type: 'FIELD',
					name: 'inner',
					content: {
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_inner_line_doc_comment_marker'
						},
						named: true,
						value: 'inner_line_doc_comment_marker'
					},
					annotations: {
						variantOf: '_line_doc_comment_marker',
						definedBy: 'enrich'
					}
				}
			]
		},
		_inner_line_doc_comment_marker: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'PREC',
				content: {
					type: 'STRING',
					value: '!'
				},
				value: 2
			}
		},
		_outer_line_doc_comment_marker: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'PREC',
				content: {
					type: 'STRING',
					value: '/'
				},
				value: 2
			}
		},
		block_comment: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '/*'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'block_comment_arm1',
									annotations: {
										symbolSource: 'group-lift',
										variant: 'arm1',
										variantOf: 'block_comment',
										definedBy: 'enrich'
									}
								},
								{
									type: 'SYMBOL',
									name: 'block_comment_arm2',
									annotations: {
										symbolSource: 'group-lift',
										variant: 'arm2',
										variantOf: 'block_comment',
										definedBy: 'enrich'
									}
								},
								{
									type: 'SYMBOL',
									name: '_block_comment_content',
									annotations: {
										variant: 'content',
										variantOf: 'block_comment',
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
					value: '*/'
				}
			]
		},
		_block_doc_comment_marker: {
			type: 'CHOICE',
			members: [
				{
					type: 'FIELD',
					name: 'outer',
					content: {
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_outer_block_doc_comment_marker'
						},
						named: true,
						value: 'outer_doc_comment_marker'
					},
					annotations: {
						variantOf: '_block_doc_comment_marker',
						definedBy: 'enrich'
					}
				},
				{
					type: 'FIELD',
					name: 'inner',
					content: {
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_inner_block_doc_comment_marker'
						},
						named: true,
						value: 'inner_doc_comment_marker'
					},
					annotations: {
						variantOf: '_block_doc_comment_marker',
						definedBy: 'enrich'
					}
				}
			]
		},
		_path: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'self',
					annotations: {
						variant: 'self',
						variantOf: '_path',
						definedBy: 'enrich'
					}
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'u8'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'i8'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'u16'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'i16'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'u32'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'i32'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'u64'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'i64'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'u128'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'i128'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'isize'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'usize'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'f32'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'f64'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'bool'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'str'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'char'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'SYMBOL',
					name: 'metavariable',
					annotations: {
						variant: 'metavariable',
						variantOf: '_path',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'super',
					annotations: {
						variant: 'super',
						variantOf: '_path',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'crate',
					annotations: {
						variant: 'crate',
						variantOf: '_path',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'identifier',
					annotations: {
						variant: 'identifier',
						variantOf: '_path',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'scoped_identifier',
					annotations: {
						variant: 'scoped_identifier',
						variantOf: '_path',
						definedBy: 'enrich'
					}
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
						value: 'union'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'gen'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: 'raw'
					},
					named: true,
					value: 'identifier'
				}
			]
		},
		identifier: {
			type: 'PATTERN',
			value: '(r#)?[_\\p{XID_Start}][_\\p{XID_Continue}]*'
		},
		shebang: {
			type: 'PATTERN',
			value: '#![\\r\\f\\t\\v ]*([^\\[\\n].*)?\\n'
		},
		_reserved_identifier: {
			type: 'CHOICE',
			members: [
				{
					type: 'STRING',
					value: 'default',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'union',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'gen',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'raw',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				}
			]
		},
		_type_identifier: {
			type: 'SYMBOL',
			name: 'identifier'
		},
		_field_identifier: {
			type: 'SYMBOL',
			name: 'identifier'
		},
		self: {
			type: 'STRING',
			value: 'self'
		},
		super: {
			type: 'STRING',
			value: 'super'
		},
		crate: {
			type: 'STRING',
			value: 'crate'
		},
		metavariable: {
			type: 'PATTERN',
			value: '\\$[a-zA-Z_]\\w*'
		},
		_primitive_type: {
			type: 'CHOICE',
			members: [
				{
					type: 'STRING',
					value: 'u8',
					annotations: {
						variantOf: '_primitive_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'i8',
					annotations: {
						variantOf: '_primitive_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'u16',
					annotations: {
						variantOf: '_primitive_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'i16',
					annotations: {
						variantOf: '_primitive_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'u32',
					annotations: {
						variantOf: '_primitive_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'i32',
					annotations: {
						variantOf: '_primitive_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'u64',
					annotations: {
						variantOf: '_primitive_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'i64',
					annotations: {
						variantOf: '_primitive_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'u128',
					annotations: {
						variantOf: '_primitive_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'i128',
					annotations: {
						variantOf: '_primitive_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'isize',
					annotations: {
						variantOf: '_primitive_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'usize',
					annotations: {
						variantOf: '_primitive_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'f32',
					annotations: {
						variantOf: '_primitive_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'f64',
					annotations: {
						variantOf: '_primitive_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'bool',
					annotations: {
						variantOf: '_primitive_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'str',
					annotations: {
						variantOf: '_primitive_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'char',
					annotations: {
						variantOf: '_primitive_type',
						definedBy: 'enrich'
					}
				}
			]
		},
		_kw_unsafe: {
			type: 'STRING',
			value: 'unsafe'
		},
		_kw_ref: {
			type: 'STRING',
			value: 'ref'
		},
		_kw_static: {
			type: 'STRING',
			value: 'static'
		},
		_kw_async: {
			type: 'STRING',
			value: 'async'
		},
		_kw_move: {
			type: 'STRING',
			value: 'move'
		},
		integer_literal_arm1: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'PATTERN',
						value: '[0-9][0-9_]*'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'CHOICE',
								members: [
									{
										type: 'STRING',
										value: 'u8'
									},
									{
										type: 'STRING',
										value: 'i8'
									},
									{
										type: 'STRING',
										value: 'u16'
									},
									{
										type: 'STRING',
										value: 'i16'
									},
									{
										type: 'STRING',
										value: 'u32'
									},
									{
										type: 'STRING',
										value: 'i32'
									},
									{
										type: 'STRING',
										value: 'u64'
									},
									{
										type: 'STRING',
										value: 'i64'
									},
									{
										type: 'STRING',
										value: 'u128'
									},
									{
										type: 'STRING',
										value: 'i128'
									},
									{
										type: 'STRING',
										value: 'isize'
									},
									{
										type: 'STRING',
										value: 'usize'
									},
									{
										type: 'STRING',
										value: 'f32'
									},
									{
										type: 'STRING',
										value: 'f64'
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
		integer_literal_arm2: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'PATTERN',
						value: '0x[0-9a-fA-F_]+'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'CHOICE',
								members: [
									{
										type: 'STRING',
										value: 'u8'
									},
									{
										type: 'STRING',
										value: 'i8'
									},
									{
										type: 'STRING',
										value: 'u16'
									},
									{
										type: 'STRING',
										value: 'i16'
									},
									{
										type: 'STRING',
										value: 'u32'
									},
									{
										type: 'STRING',
										value: 'i32'
									},
									{
										type: 'STRING',
										value: 'u64'
									},
									{
										type: 'STRING',
										value: 'i64'
									},
									{
										type: 'STRING',
										value: 'u128'
									},
									{
										type: 'STRING',
										value: 'i128'
									},
									{
										type: 'STRING',
										value: 'isize'
									},
									{
										type: 'STRING',
										value: 'usize'
									},
									{
										type: 'STRING',
										value: 'f32'
									},
									{
										type: 'STRING',
										value: 'f64'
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
		integer_literal_arm3: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'PATTERN',
						value: '0b[01_]+'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'CHOICE',
								members: [
									{
										type: 'STRING',
										value: 'u8'
									},
									{
										type: 'STRING',
										value: 'i8'
									},
									{
										type: 'STRING',
										value: 'u16'
									},
									{
										type: 'STRING',
										value: 'i16'
									},
									{
										type: 'STRING',
										value: 'u32'
									},
									{
										type: 'STRING',
										value: 'i32'
									},
									{
										type: 'STRING',
										value: 'u64'
									},
									{
										type: 'STRING',
										value: 'i64'
									},
									{
										type: 'STRING',
										value: 'u128'
									},
									{
										type: 'STRING',
										value: 'i128'
									},
									{
										type: 'STRING',
										value: 'isize'
									},
									{
										type: 'STRING',
										value: 'usize'
									},
									{
										type: 'STRING',
										value: 'f32'
									},
									{
										type: 'STRING',
										value: 'f64'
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
		integer_literal_arm4: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'PATTERN',
						value: '0o[0-7_]+'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'CHOICE',
								members: [
									{
										type: 'STRING',
										value: 'u8'
									},
									{
										type: 'STRING',
										value: 'i8'
									},
									{
										type: 'STRING',
										value: 'u16'
									},
									{
										type: 'STRING',
										value: 'i16'
									},
									{
										type: 'STRING',
										value: 'u32'
									},
									{
										type: 'STRING',
										value: 'i32'
									},
									{
										type: 'STRING',
										value: 'u64'
									},
									{
										type: 'STRING',
										value: 'i64'
									},
									{
										type: 'STRING',
										value: 'u128'
									},
									{
										type: 'STRING',
										value: 'i128'
									},
									{
										type: 'STRING',
										value: 'isize'
									},
									{
										type: 'STRING',
										value: 'usize'
									},
									{
										type: 'STRING',
										value: 'f32'
									},
									{
										type: 'STRING',
										value: 'f64'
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
		char_literal_arm1: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'char_literal_arm1_arm1',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'char_literal_arm1_arm1',
						variantOf: 'char_literal_arm1',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'char_literal_arm1_arm2',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm2',
						variantOf: 'char_literal_arm1'
					}
				},
				{
					type: 'SYMBOL',
					name: 'char_literal_arm1_arm3',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm3',
						variantOf: 'char_literal_arm1'
					}
				},
				{
					type: 'SYMBOL',
					name: 'char_literal_arm1_arm4',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm4',
						variantOf: 'char_literal_arm1'
					}
				}
			],
			annotations: {
				tokenForm: true
			}
		},
		char_literal_arm1_arm1: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'STRING',
								value: 'b'
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'STRING',
						value: "'"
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
								value: '[^xu]'
							}
						]
					},
					{
						type: 'STRING',
						value: "'"
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		char_literal_arm1_arm2: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'STRING',
								value: 'b'
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'STRING',
						value: "'"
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
								value: 'u[0-9a-fA-F]{4}'
							}
						]
					},
					{
						type: 'STRING',
						value: "'"
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		char_literal_arm1_arm3: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'STRING',
								value: 'b'
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'STRING',
						value: "'"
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
								value: 'u\\{[0-9a-fA-F]+\\}'
							}
						]
					},
					{
						type: 'STRING',
						value: "'"
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		char_literal_arm1_arm4: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'STRING',
								value: 'b'
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'STRING',
						value: "'"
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
								value: 'x[0-9a-fA-F]{2}'
							}
						]
					},
					{
						type: 'STRING',
						value: "'"
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		char_literal_arm2: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'STRING',
								value: 'b'
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'STRING',
						value: "'"
					},
					{
						type: 'PATTERN',
						value: "[^\\\\']"
					},
					{
						type: 'STRING',
						value: "'"
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		char_literal_arm3: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'STRING',
								value: 'b'
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'STRING',
						value: "'"
					},
					{
						type: 'STRING',
						value: "'"
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		escape_sequence_arm1: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '\\'
					},
					{
						type: 'PATTERN',
						value: '[^xu]'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		escape_sequence_arm2: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '\\'
					},
					{
						type: 'PATTERN',
						value: 'u[0-9a-fA-F]{4}'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		escape_sequence_arm3: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '\\'
					},
					{
						type: 'PATTERN',
						value: 'u\\{[0-9a-fA-F]+\\}'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		escape_sequence_arm4: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '\\'
					},
					{
						type: 'PATTERN',
						value: 'x[0-9a-fA-F]{2}'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		macro_rules: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: 'macro_rule'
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
								value: ';'
							},
							{
								type: 'FIELD',
								name: 'item',
								content: {
									type: 'SYMBOL',
									name: 'macro_rule'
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
							value: ';'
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
		macro_definition_arm1: {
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
							name: 'macro_rules',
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
					value: ')'
				},
				{
					type: 'STRING',
					value: ';'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		macro_definition_arm2: {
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
							name: 'macro_rules',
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
				},
				{
					type: 'STRING',
					value: ';'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		macro_definition_arm3: {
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
							name: 'macro_rules',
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
			],
			annotations: {
				hoisted: true
			}
		},
		struct_item_arm1: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'where_clause'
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
						name: 'field_declaration_list'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		struct_item_arm2: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'ordered_field_declaration_list'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'where_clause'
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'STRING',
					value: ';'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		enum_variant_list_elements: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'REPEAT',
								content: {
									type: 'SYMBOL',
									name: 'attribute_item'
								}
							},
							{
								type: 'SYMBOL',
								name: 'enum_variant'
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
								type: 'STRING',
								value: ','
							},
							{
								type: 'FIELD',
								name: 'item',
								content: {
									type: 'SEQ',
									members: [
										{
											type: 'REPEAT',
											content: {
												type: 'SYMBOL',
												name: 'attribute_item'
											}
										},
										{
											type: 'SYMBOL',
											name: 'enum_variant'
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
		_enum_variant_optional1: {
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
						name: '_expression'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		field_declaration_list_elements: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'REPEAT',
								content: {
									type: 'SYMBOL',
									name: 'attribute_item'
								}
							},
							{
								type: 'SYMBOL',
								name: 'field_declaration'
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
								type: 'STRING',
								value: ','
							},
							{
								type: 'FIELD',
								name: 'item',
								content: {
									type: 'SEQ',
									members: [
										{
											type: 'REPEAT',
											content: {
												type: 'SYMBOL',
												name: 'attribute_item'
											}
										},
										{
											type: 'SYMBOL',
											name: 'field_declaration'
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
		ordered_field_declaration_list_elements: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'REPEAT',
								content: {
									type: 'SYMBOL',
									name: 'attribute_item'
								}
							},
							{
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: 'visibility_modifier'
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
									type: 'SYMBOL',
									name: '_type'
								}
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
								type: 'STRING',
								value: ','
							},
							{
								type: 'FIELD',
								name: 'item',
								content: {
									type: 'SEQ',
									members: [
										{
											type: 'REPEAT',
											content: {
												type: 'SYMBOL',
												name: 'attribute_item'
											}
										},
										{
											type: 'CHOICE',
											members: [
												{
													type: 'SYMBOL',
													name: 'visibility_modifier'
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
												type: 'SYMBOL',
												name: '_type'
											}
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
		_extern_crate_declaration_optional1: {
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
						name: 'identifier'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_function_item_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '->'
				},
				{
					type: 'FIELD',
					name: 'return_type',
					content: {
						type: 'SYMBOL',
						name: '_type'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		where_predicates: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'item',
						content: {
							type: 'SYMBOL',
							name: 'where_predicate'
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
										name: 'where_predicate'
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
				]
			},
			value: 0,
			annotations: {
				hoisted: true
			}
		},
		type_parameters_elements: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'item',
						content: {
							type: 'SEQ',
							members: [
								{
									type: 'REPEAT',
									content: {
										type: 'SYMBOL',
										name: 'attribute_item'
									}
								},
								{
									type: 'CHOICE',
									members: [
										{
											type: 'SYMBOL',
											name: 'metavariable'
										},
										{
											type: 'SYMBOL',
											name: 'type_parameter'
										},
										{
											type: 'SYMBOL',
											name: 'lifetime_parameter'
										},
										{
											type: 'SYMBOL',
											name: 'const_parameter'
										}
									]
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
									type: 'STRING',
									value: ','
								},
								{
									type: 'FIELD',
									name: 'item',
									content: {
										type: 'SEQ',
										members: [
											{
												type: 'REPEAT',
												content: {
													type: 'SYMBOL',
													name: 'attribute_item'
												}
											},
											{
												type: 'CHOICE',
												members: [
													{
														type: 'SYMBOL',
														name: 'metavariable'
													},
													{
														type: 'SYMBOL',
														name: 'type_parameter'
													},
													{
														type: 'SYMBOL',
														name: 'lifetime_parameter'
													},
													{
														type: 'SYMBOL',
														name: 'const_parameter'
													}
												]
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
								type: 'STRING',
								value: ','
							},
							{
								type: 'BLANK'
							}
						]
					}
				]
			},
			value: 1,
			annotations: {
				hoisted: true
			}
		},
		_const_parameter_optional1: {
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
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'block'
							},
							{
								type: 'SYMBOL',
								name: 'identifier'
							},
							{
								type: 'SYMBOL',
								name: '_literal'
							},
							{
								type: 'SYMBOL',
								name: 'negative_literal'
							}
						]
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_type_parameter_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '='
				},
				{
					type: 'FIELD',
					name: 'default_type',
					content: {
						type: 'SYMBOL',
						name: '_type'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_let_declaration_optional1: {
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
						name: '_type'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_let_declaration_optional2: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'else'
				},
				{
					type: 'FIELD',
					name: 'alternative',
					content: {
						type: 'SYMBOL',
						name: 'block'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		use_clauses: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_use_clause'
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
								type: 'STRING',
								value: ','
							},
							{
								type: 'FIELD',
								name: 'item',
								content: {
									type: 'CHOICE',
									members: [
										{
											type: 'SYMBOL',
											name: '_use_clause'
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
		parameters_elements: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: 'attribute_item'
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
										name: 'parameter'
									},
									{
										type: 'SYMBOL',
										name: 'self_parameter'
									},
									{
										type: 'SYMBOL',
										name: 'variadic_parameter'
									},
									{
										type: 'STRING',
										value: '_'
									},
									{
										type: 'SYMBOL',
										name: '_type'
									}
								]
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
								type: 'STRING',
								value: ','
							},
							{
								type: 'FIELD',
								name: 'item',
								content: {
									type: 'SEQ',
									members: [
										{
											type: 'CHOICE',
											members: [
												{
													type: 'SYMBOL',
													name: 'attribute_item'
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
													name: 'parameter'
												},
												{
													type: 'SYMBOL',
													name: 'self_parameter'
												},
												{
													type: 'SYMBOL',
													name: 'variadic_parameter'
												},
												{
													type: 'STRING',
													value: '_'
												},
												{
													type: 'SYMBOL',
													name: '_type'
												}
											]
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
		_variadic_parameter_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'pattern',
					content: {
						type: 'SYMBOL',
						name: '_pattern'
					}
				},
				{
					type: 'STRING',
					value: ':'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_array_type_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: ';'
				},
				{
					type: 'FIELD',
					name: 'length',
					content: {
						type: 'SYMBOL',
						name: '_expression'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		lifetimes: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: 'lifetime'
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
									name: 'lifetime'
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
		types: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: '_type'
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
									name: '_type'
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
		use_bounds_elements: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'lifetime'
							},
							{
								type: 'SYMBOL',
								name: '_type_identifier'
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
								type: 'STRING',
								value: ','
							},
							{
								type: 'FIELD',
								name: 'item',
								content: {
									type: 'CHOICE',
									members: [
										{
											type: 'SYMBOL',
											name: 'lifetime'
										},
										{
											type: 'SYMBOL',
											name: '_type_identifier'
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
		type_arguments_elements: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: '_type'
									},
									{
										type: 'SYMBOL',
										name: 'type_binding'
									},
									{
										type: 'SYMBOL',
										name: 'lifetime'
									},
									{
										type: 'SYMBOL',
										name: '_literal'
									},
									{
										type: 'SYMBOL',
										name: 'block'
									}
								]
							},
							{
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: 'trait_bounds'
									},
									{
										type: 'BLANK'
									}
								]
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
								type: 'STRING',
								value: ','
							},
							{
								type: 'FIELD',
								name: 'item',
								content: {
									type: 'SEQ',
									members: [
										{
											type: 'CHOICE',
											members: [
												{
													type: 'SYMBOL',
													name: '_type'
												},
												{
													type: 'SYMBOL',
													name: 'type_binding'
												},
												{
													type: 'SYMBOL',
													name: 'lifetime'
												},
												{
													type: 'SYMBOL',
													name: '_literal'
												},
												{
													type: 'SYMBOL',
													name: 'block'
												}
											]
										},
										{
											type: 'CHOICE',
											members: [
												{
													type: 'SYMBOL',
													name: 'trait_bounds'
												},
												{
													type: 'BLANK'
												}
											]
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
		_abstract_type_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'for'
				},
				{
					type: 'FIELD',
					name: 'type_parameters',
					content: {
						type: 'SYMBOL',
						name: 'type_parameters'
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
		arguments_elements: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'REPEAT',
								content: {
									type: 'SYMBOL',
									name: 'attribute_item'
								}
							},
							{
								type: 'SYMBOL',
								name: '_expression'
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
								type: 'STRING',
								value: ','
							},
							{
								type: 'FIELD',
								name: 'item',
								content: {
									type: 'SEQ',
									members: [
										{
											type: 'REPEAT',
											content: {
												type: 'SYMBOL',
												name: 'attribute_item'
											}
										},
										{
											type: 'SYMBOL',
											name: '_expression'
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
		expressions: {
			type: 'SEQ',
			members: [
				{
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'item',
							content: {
								type: 'SYMBOL',
								name: '_expression'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
						{
							type: 'STRING',
							value: ','
						}
					]
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'item',
								content: {
									type: 'SYMBOL',
									name: '_expression'
								},
								annotations: {
									fieldSource: 'enriched'
								}
							},
							{
								type: 'STRING',
								value: ','
							}
						]
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'item',
							content: {
								type: 'SYMBOL',
								name: '_expression'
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
				hoisted: true
			}
		},
		field_initializer_list_elements: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'shorthand_field_initializer'
							},
							{
								type: 'SYMBOL',
								name: 'field_initializer'
							},
							{
								type: 'SYMBOL',
								name: 'base_field_initializer'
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
								type: 'STRING',
								value: ','
							},
							{
								type: 'FIELD',
								name: 'item',
								content: {
									type: 'CHOICE',
									members: [
										{
											type: 'SYMBOL',
											name: 'shorthand_field_initializer'
										},
										{
											type: 'SYMBOL',
											name: 'field_initializer'
										},
										{
											type: 'SYMBOL',
											name: 'base_field_initializer'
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
		_match_block_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'match_arm'
					}
				},
				{
					type: 'SYMBOL',
					name: 'last_match_arm'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_match_pattern_optional1: {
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
						name: '_condition'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_while_expression_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'label',
					content: {
						type: 'SYMBOL',
						name: 'label'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'STRING',
					value: ':'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_closure_parameters_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'element',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_pattern'
							},
							{
								type: 'SYMBOL',
								name: 'parameter'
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
								type: 'STRING',
								value: ','
							},
							{
								type: 'FIELD',
								name: 'element',
								content: {
									type: 'CHOICE',
									members: [
										{
											type: 'SYMBOL',
											name: '_pattern'
										},
										{
											type: 'SYMBOL',
											name: 'parameter'
										}
									]
								},
								annotations: {
									fieldSource: 'enriched'
								}
							}
						]
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		tuple_pattern_elements: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_pattern'
							},
							{
								type: 'SYMBOL',
								name: 'closure_expression'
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
								type: 'STRING',
								value: ','
							},
							{
								type: 'FIELD',
								name: 'item',
								content: {
									type: 'CHOICE',
									members: [
										{
											type: 'SYMBOL',
											name: '_pattern'
										},
										{
											type: 'SYMBOL',
											name: 'closure_expression'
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
		patterns: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: '_pattern'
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
									name: '_pattern'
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
		struct_pattern_elements: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'field_pattern'
							},
							{
								type: 'SYMBOL',
								name: 'remaining_field_pattern'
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
								type: 'STRING',
								value: ','
							},
							{
								type: 'FIELD',
								name: 'item',
								content: {
									type: 'CHOICE',
									members: [
										{
											type: 'SYMBOL',
											name: 'field_pattern'
										},
										{
											type: 'SYMBOL',
											name: 'remaining_field_pattern'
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
		range_pattern_arm1: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: '...',
							annotations: {
								variantOf: 'range_pattern_arm1',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: '..=',
							annotations: {
								variantOf: 'range_pattern_arm1',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: '..',
							annotations: {
								variantOf: 'range_pattern_arm1',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'FIELD',
					name: 'right',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_literal_pattern'
							},
							{
								type: 'SYMBOL',
								name: '_path'
							}
						]
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		range_pattern_arm2: {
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
								name: '_literal_pattern'
							},
							{
								type: 'SYMBOL',
								name: '_path'
							}
						]
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'range_pattern_arm1',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'range_pattern_arm1',
								variantOf: 'range_pattern_arm2',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: '..',
							annotations: {
								variantOf: 'range_pattern_arm2',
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
		range_pattern_arm3: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: '..=',
							annotations: {
								variantOf: 'range_pattern_arm3',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: '..',
							annotations: {
								variantOf: 'range_pattern_arm3',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'FIELD',
					name: 'right',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_literal_pattern'
							},
							{
								type: 'SYMBOL',
								name: '_path'
							}
						]
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		line_comment_arm1: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: 'line_comment_text1'
				},
				{
					type: 'SYMBOL',
					name: 'line_comment_text2'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		line_comment_arm2: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'outer',
					content: {
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_outer_line_doc_comment_marker'
						},
						named: true,
						value: 'outer_line_doc_comment_marker'
					}
				},
				{
					type: 'FIELD',
					name: 'doc',
					content: {
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_line_doc_content'
						},
						named: true,
						value: 'doc_comment'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		line_comment_arm3: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'inner',
					content: {
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_inner_line_doc_comment_marker'
						},
						named: true,
						value: 'inner_line_doc_comment_marker'
					}
				},
				{
					type: 'FIELD',
					name: 'doc',
					content: {
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_line_doc_content'
						},
						named: true,
						value: 'doc_comment'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		block_comment_arm1: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'outer',
					content: {
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_outer_block_doc_comment_marker'
						},
						named: true,
						value: 'outer_doc_comment_marker'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'doc',
							content: {
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_block_comment_content'
								},
								named: true,
								value: 'doc_comment'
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
		block_comment_arm2: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'inner',
					content: {
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_inner_block_doc_comment_marker'
						},
						named: true,
						value: 'inner_doc_comment_marker'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'doc',
							content: {
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_block_comment_content'
								},
								named: true,
								value: 'doc_comment'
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
		attribute_arm: {
			type: 'CHOICE',
			members: [
				{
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
								name: '_expression'
							}
						}
					],
					annotations: {
						variantOf: 'attribute_arm',
						definedBy: 'enrich'
					}
				},
				{
					type: 'FIELD',
					name: 'arguments',
					content: {
						type: 'SYMBOL',
						name: 'delim_token_tree'
					},
					annotations: {
						variantOf: 'attribute_arm',
						definedBy: 'enrich'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		impl_item_group: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: '!'
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'FIELD',
					name: 'trait',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_type_identifier'
							},
							{
								type: 'SYMBOL',
								name: 'scoped_type_identifier'
							},
							{
								type: 'SYMBOL',
								name: 'generic_type'
							}
						]
					}
				},
				{
					type: 'STRING',
					value: 'for'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		use_wildcard_group: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_path'
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'STRING',
					value: '::'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		visibility_modifier_group: {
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
							name: 'self',
							annotations: {
								variant: 'self',
								variantOf: 'visibility_modifier_group',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'super',
							annotations: {
								variant: 'super',
								variantOf: 'visibility_modifier_group',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'crate',
							annotations: {
								variant: 'crate',
								variantOf: 'visibility_modifier_group',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SEQ',
							members: [
								{
									type: 'STRING',
									value: 'in'
								},
								{
									type: 'SYMBOL',
									name: '_path'
								}
							],
							annotations: {
								variantOf: 'visibility_modifier_group',
								definedBy: 'enrich'
							}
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
		visibility_modifier_arm: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'pub'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'visibility_modifier_group',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'visibility_modifier_group',
								variantOf: 'visibility_modifier_arm',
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
		function_type_arm: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'function_modifiers'
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'STRING',
						value: 'fn'
					}
				]
			},
			value: 15,
			annotations: {
				hoisted: true
			}
		},
		reference_expression_arm: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: 'raw'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'STRING',
								value: 'const',
								annotations: {
									variantOf: 'reference_expression_arm',
									definedBy: 'enrich'
								}
							},
							{
								type: 'SYMBOL',
								name: 'mutable_specifier',
								annotations: {
									variant: 'mutable_specifier',
									variantOf: 'reference_expression_arm',
									definedBy: 'enrich'
								}
							}
						]
					}
				]
			},
			value: 12,
			annotations: {
				hoisted: true
			}
		},
		array_expression_arm: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: '_expression'
				},
				{
					type: 'STRING',
					value: ';'
				},
				{
					type: 'FIELD',
					name: 'length',
					content: {
						type: 'SYMBOL',
						name: '_expression'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		closure_expression_arm: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_function_item_optional1',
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
							name: 'block'
						}
					}
				]
			},
			value: -1,
			annotations: {
				hoisted: true
			}
		},
		field_pattern_arm: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: '_field_identifier'
					}
				},
				{
					type: 'STRING',
					value: ':'
				},
				{
					type: 'FIELD',
					name: 'pattern',
					content: {
						type: 'SYMBOL',
						name: '_pattern'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		or_pattern_arm: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'pattern',
						content: {
							type: 'SYMBOL',
							name: '_pattern'
						},
						annotations: {
							fieldSource: 'enriched'
						}
					},
					{
						type: 'STRING',
						value: '|'
					},
					{
						type: 'SYMBOL',
						name: '_pattern'
					}
				]
			},
			value: -2,
			annotations: {
				hoisted: true
			}
		},
		_kw_default: {
			type: 'STRING',
			value: 'default'
		},
		_kw_const: {
			type: 'STRING',
			value: 'const'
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

export type RustEnrichedShape = typeof rustEnrichedShape;
