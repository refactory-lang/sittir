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
					type: 'SYMBOL',
					name: 'expression_statement_with_semi',
					annotations: {
						variant: 'with_semi',
						variantOf: 'expression_statement'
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
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'macro_definition_paren',
					annotations: {
						variant: 'paren',
						variantOf: 'macro_definition',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'macro_definition_bracket',
					annotations: {
						variant: 'bracket',
						variantOf: 'macro_definition'
					}
				},
				{
					type: 'SYMBOL',
					name: 'macro_definition_brace',
					annotations: {
						variant: 'brace',
						variantOf: 'macro_definition'
					}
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
					type: 'SYMBOL',
					name: 'token_tree_pattern_paren',
					annotations: {
						variant: 'paren',
						variantOf: 'token_tree_pattern',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'token_tree_pattern_bracket',
					annotations: {
						variant: 'bracket',
						variantOf: 'token_tree_pattern'
					}
				},
				{
					type: 'SYMBOL',
					name: 'token_tree_pattern_brace',
					annotations: {
						variant: 'brace',
						variantOf: 'token_tree_pattern'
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
						name: 'fragment',
						content: {
							type: 'SYMBOL',
							name: 'fragment_specifier'
						},
						annotations: {
							fieldSource: 'override'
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
					type: 'FIELD',
					name: 'separator',
					content: {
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
					annotations: {
						fieldSource: 'override'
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
								value: '*'
							},
							{
								type: 'STRING',
								value: '?'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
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
					type: 'SYMBOL',
					name: 'token_tree_paren',
					annotations: {
						variant: 'paren',
						variantOf: 'token_tree',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'token_tree_bracket',
					annotations: {
						variant: 'bracket',
						variantOf: 'token_tree'
					}
				},
				{
					type: 'SYMBOL',
					name: 'token_tree_brace',
					annotations: {
						variant: 'brace',
						variantOf: 'token_tree'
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
					type: 'FIELD',
					name: 'separator',
					content: {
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
					annotations: {
						fieldSource: 'override'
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
								value: '*'
							},
							{
								type: 'STRING',
								value: '?'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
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
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_token_tree_punctuation',
							annotations: {
								variant: 'tree_punctuation',
								variantOf: '_non_special_token',
								definedBy: 'enrich'
							}
						},
						named: true,
						value: 'token_tree_punctuation'
					},
					value: 0
				},
				{
					type: 'SYMBOL',
					name: '_token_keywords',
					annotations: {
						variant: 'keywords',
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
					type: 'FIELD',
					name: 'path',
					content: {
						type: 'SYMBOL',
						name: '_path'
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'FIELD',
					name: 'input',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'attribute_input',
								annotations: {
									symbolSource: 'group-lift',
									variant: 'input',
									variantOf: 'attribute'
								}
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
		mod_item: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'mod_item_external',
					annotations: {
						variant: 'external',
						variantOf: 'mod_item'
					}
				},
				{
					type: 'SYMBOL',
					name: 'mod_item_inline',
					annotations: {
						variant: 'inline',
						variantOf: 'mod_item'
					}
				}
			]
		},
		foreign_mod_item: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'foreign_mod_item_semi',
					annotations: {
						variant: 'semi',
						variantOf: 'foreign_mod_item'
					}
				},
				{
					type: 'SYMBOL',
					name: 'foreign_mod_item_body',
					annotations: {
						variant: 'body',
						variantOf: 'foreign_mod_item'
					}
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
					name: 'declarations',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_declaration_statement'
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
		struct_item: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'struct_item_brace',
					annotations: {
						variant: 'brace',
						variantOf: 'struct_item'
					}
				},
				{
					type: 'SYMBOL',
					name: 'struct_item_tuple',
					annotations: {
						variant: 'tuple',
						variantOf: 'struct_item'
					}
				},
				{
					type: 'SYMBOL',
					name: 'struct_item_unit',
					annotations: {
						variant: 'unit',
						variantOf: 'struct_item'
					}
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
										name: 'field_declaration_list',
										annotations: {
											default: true
										}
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
							name: 'mutable',
							content: {
								type: 'SYMBOL',
								name: 'mutable_specifier'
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
							name: 'where_clause',
							content: {
								type: 'SYMBOL',
								name: 'where_clause'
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
							name: 'trailing_where_clause',
							content: {
								type: 'SYMBOL',
								name: 'where_clause'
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
							name: 'defaultness',
							content: {
								type: 'SYMBOL',
								name: '_kw_defaultness'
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
							name: 'const',
							content: {
								type: 'SYMBOL',
								name: '_kw_const'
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
							name: 'async',
							content: {
								type: 'SYMBOL',
								name: '_kw_async'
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
							name: 'unsafe',
							content: {
								type: 'SYMBOL',
								name: '_kw_unsafe'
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
							name: 'extern',
							content: {
								type: 'SYMBOL',
								name: 'extern_modifier'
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
							name: 'defaultness',
							content: {
								type: 'SYMBOL',
								name: '_kw_defaultness'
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
							name: 'const',
							content: {
								type: 'SYMBOL',
								name: '_kw_const'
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
							name: 'async',
							content: {
								type: 'SYMBOL',
								name: '_kw_async'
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
							name: 'unsafe',
							content: {
								type: 'SYMBOL',
								name: '_kw_unsafe'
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
							name: 'extern',
							content: {
								type: 'SYMBOL',
								name: 'extern_modifier'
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
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'impl_item_body',
					annotations: {
						variant: 'body',
						variantOf: 'impl_item'
					}
				},
				{
					type: 'SYMBOL',
					name: 'impl_item_semi',
					annotations: {
						variant: 'semi',
						variantOf: 'impl_item'
					}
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
							name: 'bounds',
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
										value: '+'
									},
									{
										type: 'FIELD',
										name: 'bounds',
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
							name: 'mutable',
							content: {
								type: 'SYMBOL',
								name: 'mutable_specifier'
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
					type: 'FIELD',
					name: 'reference',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_kw_reference'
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
							name: 'mutable',
							content: {
								type: 'SYMBOL',
								name: 'mutable_specifier'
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
							name: 'mutable',
							content: {
								type: 'SYMBOL',
								name: 'mutable_specifier'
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
							name: 'mutable',
							content: {
								type: 'SYMBOL',
								name: 'mutable_specifier'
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
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_pattern_no_top_alt'
							},
							{
								type: 'SYMBOL',
								name: 'self'
							}
						]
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
							name: 'abi',
							content: {
								type: 'SYMBOL',
								name: 'string_literal'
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
		visibility_modifier: {
			type: 'CHOICE',
			members: [
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: 'crate',
						annotations: {
							variant: 'crate',
							variantOf: 'visibility_modifier',
							definedBy: 'enrich'
						}
					},
					named: true,
					value: 'crate_visibility_modifier'
				},
				{
					type: 'SYMBOL',
					name: 'visibility_modifier_pub',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'pub',
						variantOf: 'visibility_modifier'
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
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_type'
							},
							{
								type: 'SYMBOL',
								name: 'qualified_type'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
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
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'function_type_trait_form',
					annotations: {
						variant: 'trait_form',
						variantOf: 'function_type'
					}
				},
				{
					type: 'SYMBOL',
					name: 'function_type_fn_form',
					annotations: {
						variant: 'fn_form',
						variantOf: 'function_type'
					}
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
									name: '_type'
								},
								{
									type: 'SYMBOL',
									name: 'use_bounds'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					},
					{
						type: 'STRING',
						value: '+'
					},
					{
						type: 'FIELD',
						name: 'right',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'lifetime'
								},
								{
									type: 'SYMBOL',
									name: '_type'
								},
								{
									type: 'SYMBOL',
									name: 'use_bounds'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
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
					type: 'FIELD',
					name: 'bounds',
					content: {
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
					annotations: {
						fieldSource: 'override'
					}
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
							name: 'mutable',
							content: {
								type: 'SYMBOL',
								name: 'mutable_specifier'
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
						type: 'SYMBOL',
						name: '_type'
					}
				}
			]
		},
		pointer_type: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'pointer_type_const',
					annotations: {
						variant: 'const',
						variantOf: 'pointer_type'
					}
				},
				{
					type: 'SYMBOL',
					name: 'pointer_type_mut',
					annotations: {
						variant: 'mut',
						variantOf: 'pointer_type'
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
					name: 'arguments',
					content: {
						type: 'SYMBOL',
						name: 'delim_token_tree'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		delim_token_tree: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'delim_token_tree_paren',
					annotations: {
						variant: 'paren',
						variantOf: 'delim_token_tree',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'delim_token_tree_bracket',
					annotations: {
						variant: 'bracket',
						variantOf: 'delim_token_tree'
					}
				},
				{
					type: 'SYMBOL',
					name: 'delim_token_tree_brace',
					annotations: {
						variant: 'brace',
						variantOf: 'delim_token_tree'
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
						type: 'SYMBOL',
						name: 'range_expression_bounded',
						annotations: {
							variant: 'bounded',
							variantOf: 'range_expression'
						}
					},
					{
						type: 'SYMBOL',
						name: 'range_expression_lower_bounded',
						annotations: {
							variant: 'lower_bounded',
							variantOf: 'range_expression'
						}
					},
					{
						type: 'SYMBOL',
						name: 'range_expression_upper_bounded',
						annotations: {
							variant: 'upper_bounded',
							variantOf: 'range_expression'
						}
					},
					{
						type: 'SYMBOL',
						name: 'range_expression_unbounded',
						annotations: {
							variant: 'unbounded',
							variantOf: 'range_expression'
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
									value: '*'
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
						type: 'FIELD',
						name: 'operand',
						content: {
							type: 'SYMBOL',
							name: '_expression'
						},
						annotations: {
							fieldSource: 'override'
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
						name: 'value',
						content: {
							type: 'SYMBOL',
							name: '_expression'
						},
						annotations: {
							fieldSource: 'override'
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
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'reference_expression_raw_const',
					annotations: {
						variant: 'raw_const',
						variantOf: 'reference_expression'
					}
				},
				{
					type: 'SYMBOL',
					name: 'reference_expression_raw_mut',
					annotations: {
						variant: 'raw_mut',
						variantOf: 'reference_expression'
					}
				},
				{
					type: 'SYMBOL',
					name: 'reference_expression_mut',
					annotations: {
						variant: 'mut',
						variantOf: 'reference_expression'
					}
				},
				{
					type: 'SYMBOL',
					name: 'reference_expression_bare',
					annotations: {
						variant: 'bare',
						variantOf: 'reference_expression'
					}
				}
			]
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
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'array_expression_semi',
					annotations: {
						variant: 'semi',
						variantOf: 'array_expression'
					}
				},
				{
					type: 'SYMBOL',
					name: 'array_expression_list',
					annotations: {
						variant: 'list',
						variantOf: 'array_expression',
						default: true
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
					type: 'FIELD',
					name: 'elements',
					content: {
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_tuple_expression_elements'
						},
						named: true,
						value: 'tuple_expression_elements'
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
					type: 'FIELD',
					name: 'initializers',
					content: {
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
		shorthand_field_initializer: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'attributes',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: 'attribute_item'
						}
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
						name: 'identifier'
					},
					annotations: {
						fieldSource: 'override'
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
					name: 'value',
					content: {
						type: 'SYMBOL',
						name: '_expression'
					},
					annotations: {
						fieldSource: 'override'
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
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: '_let_chain'
								},
								annotations: {
									fieldSource: 'override'
								}
							},
							{
								type: 'STRING',
								value: '&&'
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: 'let_condition'
								},
								annotations: {
									fieldSource: 'override'
								}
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
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: '_let_chain'
								},
								annotations: {
									fieldSource: 'override'
								}
							},
							{
								type: 'STRING',
								value: '&&'
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: '_expression'
								},
								annotations: {
									fieldSource: 'override'
								}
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
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: 'let_condition'
								},
								annotations: {
									fieldSource: 'override'
								}
							},
							{
								type: 'STRING',
								value: '&&'
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: '_expression'
								},
								annotations: {
									fieldSource: 'override'
								}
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
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: 'let_condition'
								},
								annotations: {
									fieldSource: 'override'
								}
							},
							{
								type: 'STRING',
								value: '&&'
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: 'let_condition'
								},
								annotations: {
									fieldSource: 'override'
								}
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
								type: 'FIELD',
								name: 'left',
								content: {
									type: 'SYMBOL',
									name: '_expression'
								},
								annotations: {
									fieldSource: 'override'
								}
							},
							{
								type: 'STRING',
								value: '&&'
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: 'let_condition'
								},
								annotations: {
									fieldSource: 'override'
								}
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
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'block'
							},
							{
								type: 'SYMBOL',
								name: 'if_expression'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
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
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'match_arm_with_comma',
					annotations: {
						variant: 'with_comma',
						variantOf: 'match_arm'
					}
				},
				{
					type: 'SYMBOL',
					name: 'match_arm_block_ending',
					annotations: {
						variant: 'block_ending',
						variantOf: 'match_arm'
					}
				}
			]
		},
		last_match_arm: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'attributes',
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
						fieldSource: 'override'
					}
				},
				{
					type: 'FIELD',
					name: 'match',
					content: {
						type: 'SYMBOL',
						name: 'match_pattern'
					},
					annotations: {
						fieldSource: 'override',
						flattened: true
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
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'closure_expression_block',
					annotations: {
						variant: 'block',
						variantOf: 'closure_expression'
					}
				},
				{
					type: 'SYMBOL',
					name: 'closure_expression_expr',
					annotations: {
						variant: 'expr',
						variantOf: 'closure_expression',
						default: true
					}
				}
			]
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
		break_expression: {
			type: 'PREC_RIGHT',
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
						name: 'object',
						content: {
							type: 'SYMBOL',
							name: '_expression'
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
						name: 'index',
						content: {
							type: 'SYMBOL',
							name: '_expression'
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
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'block'
					},
					annotations: {
						fieldSource: 'override'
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
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'block'
					},
					annotations: {
						fieldSource: 'override'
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
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'block'
					},
					annotations: {
						fieldSource: 'override'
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
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'block'
					},
					annotations: {
						fieldSource: 'override'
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
					type: 'FIELD',
					name: 'trailing_expression',
					content: {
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
		_pattern: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: '_pattern_no_top_alt',
					annotations: {
						variant: 'no_top_alt',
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
				}
			]
		},
		generic_pattern: {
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
								name: 'scoped_identifier'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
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
		tuple_pattern: {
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
								type: 'SYMBOL',
								name: 'tuple_pattern_elements',
								annotations: {
									symbolSource: 'group-lift'
								}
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
							},
							{
								type: 'SYMBOL',
								name: 'generic_type_with_turbofish'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'STRING',
					value: '{'
				},
				{
					type: 'FIELD',
					name: 'fields',
					content: {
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
		field_pattern: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'field_pattern_shorthand',
					annotations: {
						variant: 'shorthand',
						variantOf: 'field_pattern'
					}
				},
				{
					type: 'SYMBOL',
					name: 'field_pattern_named',
					annotations: {
						variant: 'named',
						variantOf: 'field_pattern'
					}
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
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'identifier'
								},
								{
									type: 'SYMBOL',
									name: 'captured_pattern'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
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
					name: 'range_pattern_bounded',
					annotations: {
						variant: 'bounded',
						variantOf: 'range_pattern'
					}
				},
				{
					type: 'SYMBOL',
					name: 'range_pattern_lower_bounded',
					annotations: {
						variant: 'lower_bounded',
						variantOf: 'range_pattern'
					}
				},
				{
					type: 'SYMBOL',
					name: 'range_pattern_upper_bounded',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'upper_bounded',
						variantOf: 'range_pattern'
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
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'identifier'
							},
							{
								type: 'SYMBOL',
								name: 'captured_pattern'
							},
							{
								type: 'SYMBOL',
								name: 'mut_pattern'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		captured_pattern: {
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
					value: '@'
				},
				{
					type: 'FIELD',
					name: 'pattern',
					content: {
						type: 'SYMBOL',
						name: '_pattern_no_top_alt'
					},
					annotations: {
						fieldSource: 'override'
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
							name: 'mutable',
							content: {
								type: 'SYMBOL',
								name: 'mutable_specifier'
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
					name: 'pattern',
					content: {
						type: 'SYMBOL',
						name: '_pattern_without_range'
					},
					annotations: {
						fieldSource: 'override'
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
						name: 'or_pattern_binary',
						annotations: {
							symbolSource: 'group-lift',
							variant: 'binary',
							variantOf: 'or_pattern'
						}
					},
					{
						type: 'SYMBOL',
						name: 'or_pattern_prefix',
						annotations: {
							variant: 'prefix',
							variantOf: 'or_pattern'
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
					type: 'FIELD',
					name: 'value',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'integer_literal'
							},
							{
								type: 'SYMBOL',
								name: 'float_literal'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		integer_literal: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'integer_literal_decimal',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'decimal',
						variantOf: 'integer_literal',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'integer_literal_hex',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'hex',
						variantOf: 'integer_literal'
					}
				},
				{
					type: 'SYMBOL',
					name: 'integer_literal_binary',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'binary',
						variantOf: 'integer_literal'
					}
				},
				{
					type: 'SYMBOL',
					name: 'integer_literal_octal',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'octal',
						variantOf: 'integer_literal'
					}
				}
			]
		},
		string_literal: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'string_open',
					content: {
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: 'string_literal_text'
						},
						named: true,
						value: 'string_open'
					},
					annotations: {
						fieldSource: 'override'
					}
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
					type: 'FIELD',
					name: 'raw_string_literal_start',
					content: {
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_raw_string_literal_start'
						},
						named: true,
						value: 'raw_string_literal_start'
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'FIELD',
					name: 'string_content',
					content: {
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: 'raw_string_literal_content'
						},
						named: true,
						value: 'string_content'
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'FIELD',
					name: 'raw_string_literal_end',
					content: {
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_raw_string_literal_end'
						},
						named: true,
						value: 'raw_string_literal_end'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		char_literal: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'char_literal_escaped',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'escaped',
						variantOf: 'char_literal'
					}
				},
				{
					type: 'SYMBOL',
					name: 'char_literal_plain',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'plain',
						variantOf: 'char_literal',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'char_literal_empty',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'empty',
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
					name: 'escape_sequence_simple',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'simple',
						variantOf: 'escape_sequence',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'escape_sequence_unicode_fixed',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'unicode_fixed',
						variantOf: 'escape_sequence'
					}
				},
				{
					type: 'SYMBOL',
					name: 'escape_sequence_unicode_braced',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'unicode_braced',
						variantOf: 'escape_sequence'
					}
				},
				{
					type: 'SYMBOL',
					name: 'escape_sequence_hex',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'hex',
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
						definedBy: 'enrich',
						default: true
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
							name: 'line_comment_extra_slashes',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'extra_slashes',
								variantOf: 'line_comment'
							}
						},
						{
							type: 'SYMBOL',
							name: 'line_comment_doc_outer',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'doc_outer',
								variantOf: 'line_comment'
							}
						},
						{
							type: 'SYMBOL',
							name: 'line_comment_doc_inner',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'doc_inner',
								variantOf: 'line_comment'
							}
						},
						{
							type: 'SYMBOL',
							name: 'line_comment_regular',
							annotations: {
								variant: 'regular',
								variantOf: 'line_comment',
								default: true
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
			type: 'BLANK'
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
									name: 'block_comment_doc_outer',
									annotations: {
										symbolSource: 'group-lift',
										variant: 'doc_outer',
										variantOf: 'block_comment'
									}
								},
								{
									type: 'SYMBOL',
									name: 'block_comment_doc_inner',
									annotations: {
										symbolSource: 'group-lift',
										variant: 'doc_inner',
										variantOf: 'block_comment'
									}
								},
								{
									type: 'SYMBOL',
									name: 'block_comment_regular',
									annotations: {
										variant: 'regular',
										variantOf: 'block_comment',
										default: true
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
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: 'self',
						annotations: {
							variant: 'self',
							variantOf: '_path',
							definedBy: 'enrich'
						}
					},
					named: true,
					value: 'self_module'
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
			value: '#!(?<content>[\\r\\f\\t\\v ]*(?:[^\\[\\n].*)?)\\n'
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
			value: '\\$(?<name>[a-zA-Z_]\\w*)'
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
			type: 'BLANK'
		},
		integer_literal_arm2: {
			type: 'BLANK'
		},
		integer_literal_arm3: {
			type: 'BLANK'
		},
		integer_literal_arm4: {
			type: 'BLANK'
		},
		char_literal_arm1: {
			type: 'BLANK'
		},
		char_literal_arm1_arm1: {
			type: 'BLANK'
		},
		char_literal_arm1_arm2: {
			type: 'BLANK'
		},
		char_literal_arm1_arm3: {
			type: 'BLANK'
		},
		char_literal_arm1_arm4: {
			type: 'BLANK'
		},
		char_literal_arm2: {
			type: 'BLANK'
		},
		char_literal_arm3: {
			type: 'BLANK'
		},
		escape_sequence_arm1: {
			type: 'BLANK'
		},
		escape_sequence_arm2: {
			type: 'BLANK'
		},
		escape_sequence_arm3: {
			type: 'BLANK'
		},
		escape_sequence_arm4: {
			type: 'BLANK'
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
			type: 'BLANK'
		},
		macro_definition_arm2: {
			type: 'BLANK'
		},
		macro_definition_arm3: {
			type: 'BLANK'
		},
		struct_item_arm1: {
			type: 'BLANK'
		},
		struct_item_arm2: {
			type: 'BLANK'
		},
		enum_variant_list_elements: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_attributed_enum_variant'
						},
						named: true,
						value: 'attributed_enum_variant'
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
									type: 'ALIAS',
									content: {
										type: 'SYMBOL',
										name: '_attributed_enum_variant'
									},
									named: true,
									value: 'attributed_enum_variant'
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
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_attributed_field_declaration'
						},
						named: true,
						value: 'attributed_field_declaration'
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
									type: 'ALIAS',
									content: {
										type: 'SYMBOL',
										name: '_attributed_field_declaration'
									},
									named: true,
									value: 'attributed_field_declaration'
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
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_attributed_ordered_field'
						},
						named: true,
						value: 'attributed_ordered_field'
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
									type: 'ALIAS',
									content: {
										type: 'SYMBOL',
										name: '_attributed_ordered_field'
									},
									named: true,
									value: 'attributed_ordered_field'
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
							type: 'ALIAS',
							content: {
								type: 'SYMBOL',
								name: '_attributed_type_parameter'
							},
							named: true,
							value: 'attributed_type_parameter'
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
										type: 'ALIAS',
										content: {
											type: 'SYMBOL',
											name: '_attributed_type_parameter'
										},
										named: true,
										value: 'attributed_type_parameter'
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
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_attributed_parameter'
						},
						named: true,
						value: 'attributed_parameter'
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
									type: 'ALIAS',
									content: {
										type: 'SYMBOL',
										name: '_attributed_parameter'
									},
									named: true,
									value: 'attributed_parameter'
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
						name: '_pattern_no_top_alt'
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
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_type_argument'
						},
						named: true,
						value: 'type_argument'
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
									type: 'ALIAS',
									content: {
										type: 'SYMBOL',
										name: '_type_argument'
									},
									named: true,
									value: 'type_argument'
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
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_argument'
						},
						named: true,
						value: 'argument'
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
									type: 'ALIAS',
									content: {
										type: 'SYMBOL',
										name: '_argument'
									},
									named: true,
									value: 'argument'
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
			type: 'BLANK'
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
			type: 'ALIAS',
			content: {
				type: 'SYMBOL',
				name: '_match_block_arms'
			},
			named: true,
			value: 'match_block_arms'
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
					name: 'parameters',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_pattern'
								},
								named: true,
								value: 'closure_parameter'
							},
							{
								type: 'SYMBOL',
								name: 'parameter'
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
								type: 'STRING',
								value: ','
							},
							{
								type: 'FIELD',
								name: 'parameters',
								content: {
									type: 'CHOICE',
									members: [
										{
											type: 'ALIAS',
											content: {
												type: 'SYMBOL',
												name: '_pattern'
											},
											named: true,
											value: 'closure_parameter'
										},
										{
											type: 'SYMBOL',
											name: 'parameter'
										}
									]
								},
								annotations: {
									fieldSource: 'override'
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
			type: 'BLANK'
		},
		range_pattern_arm2: {
			type: 'BLANK'
		},
		range_pattern_arm3: {
			type: 'BLANK'
		},
		line_comment_arm1: {
			type: 'BLANK'
		},
		line_comment_arm2: {
			type: 'BLANK'
		},
		line_comment_arm3: {
			type: 'BLANK'
		},
		block_comment_arm1: {
			type: 'BLANK'
		},
		block_comment_arm2: {
			type: 'BLANK'
		},
		attribute_arm: {
			type: 'BLANK'
		},
		impl_item_group: {
			type: 'BLANK'
		},
		use_wildcard_group: {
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
					},
					annotations: {
						fieldSource: 'override'
					}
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
			type: 'BLANK'
		},
		visibility_modifier_arm: {
			type: 'BLANK'
		},
		function_type_arm: {
			type: 'BLANK'
		},
		reference_expression_arm: {
			type: 'BLANK'
		},
		array_expression_arm: {
			type: 'BLANK'
		},
		closure_expression_arm: {
			type: 'BLANK'
		},
		field_pattern_arm: {
			type: 'BLANK'
		},
		or_pattern_arm: {
			type: 'BLANK'
		},
		_kw_default: {
			type: 'BLANK'
		},
		_kw_const: {
			type: 'STRING',
			value: 'const'
		},
		_pattern_no_top_alt: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: '_pattern_without_range',
					annotations: {
						variant: 'without_range',
						variantOf: '_pattern_no_top_alt',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'range_pattern',
					annotations: {
						variant: 'range',
						variantOf: '_pattern_no_top_alt',
						definedBy: 'enrich'
					}
				}
			]
		},
		_token_tree_punctuation: {
			type: 'CHOICE',
			members: [
				{
					type: 'STRING',
					value: '+',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '-',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '*',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '/',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '%',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '^',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '!',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '&',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '|',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '&&',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '||',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '<<',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '>>',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '+=',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '-=',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '*=',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '/=',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '%=',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '^=',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '&=',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '|=',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '<<=',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '>>=',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '=',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '==',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '!=',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '>',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '<',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '>=',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '<=',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '@',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '_',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '.',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '..',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '...',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '..=',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: ',',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: ';',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: ':',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '::',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '->',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '=>',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '#',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '?',
					annotations: {
						variantOf: '_token_tree_punctuation',
						definedBy: 'enrich'
					}
				}
			]
		},
		_token_keywords: {
			type: 'CHOICE',
			members: [
				{
					type: 'STRING',
					value: "'",
					annotations: {
						variantOf: '_token_keywords',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'as',
					annotations: {
						variantOf: '_token_keywords',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'async',
					annotations: {
						variantOf: '_token_keywords',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'await',
					annotations: {
						variantOf: '_token_keywords',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'break',
					annotations: {
						variantOf: '_token_keywords',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'const',
					annotations: {
						variantOf: '_token_keywords',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'continue',
					annotations: {
						variantOf: '_token_keywords',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'default',
					annotations: {
						variantOf: '_token_keywords',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'enum',
					annotations: {
						variantOf: '_token_keywords',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'fn',
					annotations: {
						variantOf: '_token_keywords',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'for',
					annotations: {
						variantOf: '_token_keywords',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'gen',
					annotations: {
						variantOf: '_token_keywords',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'if',
					annotations: {
						variantOf: '_token_keywords',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'impl',
					annotations: {
						variantOf: '_token_keywords',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'let',
					annotations: {
						variantOf: '_token_keywords',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'loop',
					annotations: {
						variantOf: '_token_keywords',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'match',
					annotations: {
						variantOf: '_token_keywords',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'mod',
					annotations: {
						variantOf: '_token_keywords',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'pub',
					annotations: {
						variantOf: '_token_keywords',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'return',
					annotations: {
						variantOf: '_token_keywords',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'static',
					annotations: {
						variantOf: '_token_keywords',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'struct',
					annotations: {
						variantOf: '_token_keywords',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'trait',
					annotations: {
						variantOf: '_token_keywords',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'type',
					annotations: {
						variantOf: '_token_keywords',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'union',
					annotations: {
						variantOf: '_token_keywords',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'unsafe',
					annotations: {
						variantOf: '_token_keywords',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'use',
					annotations: {
						variantOf: '_token_keywords',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'where',
					annotations: {
						variantOf: '_token_keywords',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'while',
					annotations: {
						variantOf: '_token_keywords',
						definedBy: 'enrich'
					}
				}
			]
		},
		_range_expression_unbounded: {
			type: 'STRING',
			value: '..'
		},
		attributed_element: {
			type: 'SEQ',
			members: [
				{
					type: 'REPEAT1',
					content: {
						type: 'SYMBOL',
						name: 'attribute_item'
					}
				},
				{
					type: 'FIELD',
					name: 'expression',
					content: {
						type: 'SYMBOL',
						name: '_expression'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		_array_expression_list_elements: {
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
								name: 'attributed_element'
							},
							{
								type: 'SYMBOL',
								name: '_expression'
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
											name: 'attributed_element'
										},
										{
											type: 'SYMBOL',
											name: '_expression'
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
		_tuple_expression_elements: {
			type: 'SEQ',
			members: [
				{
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
										name: 'attributed_element'
									},
									{
										type: 'SYMBOL',
										name: '_expression'
									}
								]
							},
							annotations: {
								fieldSource: 'override'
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
									type: 'CHOICE',
									members: [
										{
											type: 'SYMBOL',
											name: 'attributed_element'
										},
										{
											type: 'SYMBOL',
											name: '_expression'
										}
									]
								},
								annotations: {
									fieldSource: 'override'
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
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: 'attributed_element'
									},
									{
										type: 'SYMBOL',
										name: '_expression'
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
				}
			]
		},
		_impl_item_unsafe_marker: {
			type: 'STRING',
			value: 'unsafe'
		},
		_kw_type: {
			type: 'BLANK'
		},
		_kw_body: {
			type: 'BLANK'
		},
		_kw_name: {
			type: 'BLANK'
		},
		integer_literal_decimal: {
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
		integer_literal_hex: {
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
		integer_literal_binary: {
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
		integer_literal_octal: {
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
		char_literal_escaped: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'char_literal_escaped_simple',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'simple',
						variantOf: 'char_literal_escaped',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'char_literal_escaped_unicode_fixed',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'unicode_fixed',
						variantOf: 'char_literal_escaped'
					}
				},
				{
					type: 'SYMBOL',
					name: 'char_literal_escaped_unicode_braced',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'unicode_braced',
						variantOf: 'char_literal_escaped'
					}
				},
				{
					type: 'SYMBOL',
					name: 'char_literal_escaped_hex',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'hex',
						variantOf: 'char_literal_escaped'
					}
				}
			],
			annotations: {
				tokenForm: true
			}
		},
		char_literal_plain: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'byte',
						content: {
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
						annotations: {
							fieldSource: 'override'
						}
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
		char_literal_empty: {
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
		char_literal_escaped_simple: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'byte',
						content: {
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
						annotations: {
							fieldSource: 'override'
						}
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
								type: 'FIELD',
								name: 'content',
								content: {
									type: 'PATTERN',
									value: '[^xu]'
								},
								annotations: {
									fieldSource: 'override'
								}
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
		char_literal_escaped_unicode_fixed: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'byte',
						content: {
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
						annotations: {
							fieldSource: 'override'
						}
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
								type: 'FIELD',
								name: 'content',
								content: {
									type: 'PATTERN',
									value: 'u[0-9a-fA-F]{4}'
								},
								annotations: {
									fieldSource: 'override'
								}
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
		char_literal_escaped_unicode_braced: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'byte',
						content: {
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
						annotations: {
							fieldSource: 'override'
						}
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
								type: 'FIELD',
								name: 'content',
								content: {
									type: 'PATTERN',
									value: 'u\\{[0-9a-fA-F]+\\}'
								},
								annotations: {
									fieldSource: 'override'
								}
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
		char_literal_escaped_hex: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'byte',
						content: {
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
						annotations: {
							fieldSource: 'override'
						}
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
								type: 'FIELD',
								name: 'content',
								content: {
									type: 'PATTERN',
									value: 'x[0-9a-fA-F]{2}'
								},
								annotations: {
									fieldSource: 'override'
								}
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
		_kw_byte: {
			type: 'BLANK'
		},
		_kw_content: {
			type: 'BLANK'
		},
		escape_sequence_simple: {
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
		escape_sequence_unicode_fixed: {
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
		escape_sequence_unicode_braced: {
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
		escape_sequence_hex: {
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
		_kw_path: {
			type: 'BLANK'
		},
		_kw_mutable: {
			type: 'BLANK'
		},
		_kw_separator: {
			type: 'BLANK'
		},
		_kw_operator: {
			type: 'STRING',
			value: '..'
		},
		_kw_initializers: {
			type: 'BLANK'
		},
		_kw_elements: {
			type: 'BLANK'
		},
		_closure_parameter: {
			type: 'BLANK'
		},
		_kw_parameters: {
			type: 'BLANK'
		},
		_kw_fields: {
			type: 'BLANK'
		},
		_kw_bounds: {
			type: 'BLANK'
		},
		_kw_attributes: {
			type: 'BLANK'
		},
		_kw_trailing_comma: {
			type: 'STRING',
			value: ','
		},
		_kw_match: {
			type: 'BLANK'
		},
		_kw_arms: {
			type: 'BLANK'
		},
		attribute_input: {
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
						variantOf: 'attribute_input',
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
						variantOf: 'attribute_input',
						definedBy: 'enrich'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_kw_input: {
			type: 'BLANK'
		},
		_kw_trailing_expression: {
			type: 'BLANK'
		},
		_kw_left: {
			type: 'BLANK'
		},
		_kw_right: {
			type: 'BLANK'
		},
		closure_expression_block: {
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
					}
				],
				annotations: {
					hoisted: true
				}
			},
			value: -1
		},
		closure_expression_expr: {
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
				],
				annotations: {
					hoisted: true
				}
			},
			value: -1
		},
		reference_expression_raw_const: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '&'
					},
					{
						type: 'SEQ',
						members: [
							{
								type: 'STRING',
								value: 'raw'
							},
							{
								type: 'STRING',
								value: 'const'
							}
						]
					},
					{
						type: 'FIELD',
						name: 'value',
						content: {
							type: 'SYMBOL',
							name: '_expression'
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
			value: 12
		},
		reference_expression_raw_mut: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '&'
					},
					{
						type: 'SEQ',
						members: [
							{
								type: 'STRING',
								value: 'raw'
							},
							{
								type: 'SYMBOL',
								name: 'mutable_specifier'
							}
						]
					},
					{
						type: 'FIELD',
						name: 'value',
						content: {
							type: 'SYMBOL',
							name: '_expression'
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
			value: 12
		},
		reference_expression_mut: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '&'
					},
					{
						type: 'SYMBOL',
						name: 'mutable_specifier'
					},
					{
						type: 'FIELD',
						name: 'value',
						content: {
							type: 'SYMBOL',
							name: '_expression'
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
			value: 12
		},
		reference_expression_bare: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '&'
					},
					{
						type: 'FIELD',
						name: 'value',
						content: {
							type: 'SYMBOL',
							name: '_expression'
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
			value: 12
		},
		impl_item_positive_clause: {
			type: 'SEQ',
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
							},
							{
								type: 'SYMBOL',
								name: 'generic_type'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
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
		impl_item_negative_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '!'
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
					},
					annotations: {
						fieldSource: 'override'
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
		impl_item_body: {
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
								name: '_impl_item_unsafe_marker'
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
					value: 'impl'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'type_parameters',
							content: {
								type: 'SYMBOL',
								name: 'type_parameters'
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
							name: 'trait_clause',
							content: {
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: 'impl_item_positive_clause',
										annotations: {
											variant: 'positive_clause',
											variantOf: 'impl_item',
											default: true
										}
									},
									{
										type: 'SYMBOL',
										name: 'impl_item_negative_clause',
										annotations: {
											variant: 'negative_clause',
											variantOf: 'impl_item'
										}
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
						type: 'SYMBOL',
						name: '_type'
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
							name: 'where_clause',
							content: {
								type: 'SYMBOL',
								name: 'where_clause'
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
						name: 'declaration_list'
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
		impl_item_semi: {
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
								name: '_impl_item_unsafe_marker'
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
					value: 'impl'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'type_parameters',
							content: {
								type: 'SYMBOL',
								name: 'type_parameters'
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
							name: 'trait_clause',
							content: {
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: 'impl_item_positive_clause',
										annotations: {
											variant: 'positive_clause',
											variantOf: 'impl_item',
											default: true
										}
									},
									{
										type: 'SYMBOL',
										name: 'impl_item_negative_clause',
										annotations: {
											variant: 'negative_clause',
											variantOf: 'impl_item'
										}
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
						type: 'SYMBOL',
						name: '_type'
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
							name: 'where_clause',
							content: {
								type: 'SYMBOL',
								name: 'where_clause'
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
					value: ';'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_kw_in: {
			type: 'STRING',
			value: 'in'
		},
		_self_module: {
			type: 'BLANK'
		},
		visibility_modifier_pub_scope_in_path: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'in',
					content: {
						type: 'SYMBOL',
						name: '_kw_in'
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'SYMBOL',
					name: '_path'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		visibility_modifier_pub_scope: {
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
							type: 'ALIAS',
							content: {
								type: 'SYMBOL',
								name: 'self',
								annotations: {
									variant: 'self',
									variantOf: 'visibility_modifier_pub_scope',
									definedBy: 'enrich'
								}
							},
							named: true,
							value: 'self_module'
						},
						{
							type: 'SYMBOL',
							name: 'super',
							annotations: {
								variant: 'super',
								variantOf: 'visibility_modifier_pub_scope',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'crate',
							annotations: {
								variant: 'crate',
								variantOf: 'visibility_modifier_pub_scope',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'visibility_modifier_pub_scope_in_path',
							annotations: {
								variant: 'in_path',
								variantOf: 'visibility_modifier_pub_scope'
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
		visibility_modifier_pub: {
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
							name: 'visibility_modifier_pub_scope',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'scope',
								variantOf: 'visibility_modifier_pub'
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
		_crate_visibility_modifier: {
			type: 'BLANK'
		},
		function_type_trait_form: {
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
			],
			annotations: {
				hoisted: true
			}
		},
		function_type_fn_form: {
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
								type: 'PREC',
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
															type: 'FIELD',
															name: 'unsafe',
															content: {
																type: 'SYMBOL',
																name: '_kw_unsafe'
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
															name: 'extern',
															content: {
																type: 'SYMBOL',
																name: 'extern_modifier'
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
											value: 'fn'
										}
									]
								},
								value: 15,
								annotations: {
									hoisted: true
								}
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
			],
			annotations: {
				hoisted: true
			}
		},
		function_type_bare: {
			type: 'BLANK'
		},
		_kw_object: {
			type: 'BLANK'
		},
		_kw_index: {
			type: 'BLANK'
		},
		_kw_arguments: {
			type: 'BLANK'
		},
		mod_item_external: {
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
					type: 'STRING',
					value: ';',
					annotations: {
						variantOf: 'mod_item',
						definedBy: 'enrich'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		mod_item_inline: {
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
			],
			annotations: {
				hoisted: true
			}
		},
		_kw_value: {
			type: 'BLANK'
		},
		_kw_fragment: {
			type: 'BLANK'
		},
		or_pattern_binary: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'left',
						content: {
							type: 'SYMBOL',
							name: '_pattern'
						},
						annotations: {
							fieldSource: 'override'
						}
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
							name: '_pattern'
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				]
			},
			value: -2,
			annotations: {
				hoisted: true
			}
		},
		or_pattern_prefix: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '|'
					},
					{
						type: 'FIELD',
						name: 'right',
						content: {
							type: 'SYMBOL',
							name: '_pattern'
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				],
				annotations: {
					variantOf: 'or_pattern',
					definedBy: 'enrich',
					hoisted: true
				}
			},
			value: -2
		},
		pointer_type_const: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '*'
				},
				{
					type: 'STRING',
					value: 'const',
					annotations: {
						variantOf: 'pointer_type',
						definedBy: 'enrich'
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
			],
			annotations: {
				hoisted: true
			}
		},
		pointer_type_mut: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '*'
				},
				{
					type: 'SYMBOL',
					name: 'mutable_specifier',
					annotations: {
						variant: 'mutable_specifier',
						variantOf: 'pointer_type',
						definedBy: 'enrich'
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
			],
			annotations: {
				hoisted: true
			}
		},
		_string_open: {
			type: 'BLANK'
		},
		_kw_string_open: {
			type: 'BLANK'
		},
		_kw_raw_string_literal_start: {
			type: 'BLANK'
		},
		_kw_string_content: {
			type: 'BLANK'
		},
		_kw_raw_string_literal_end: {
			type: 'BLANK'
		},
		_kw_start: {
			type: 'BLANK'
		},
		_kw_end: {
			type: 'BLANK'
		},
		range_expression_bounded: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'start',
						content: {
							type: 'SYMBOL',
							name: '_expression'
						},
						annotations: {
							fieldSource: 'override'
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
						annotations: {
							fieldSource: 'override'
						}
					},
					{
						type: 'FIELD',
						name: 'end',
						content: {
							type: 'SYMBOL',
							name: '_expression'
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				],
				annotations: {
					variantOf: 'range_expression',
					definedBy: 'enrich',
					hoisted: true
				}
			},
			value: 1
		},
		range_expression_lower_bounded: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'start',
						content: {
							type: 'SYMBOL',
							name: '_expression'
						},
						annotations: {
							fieldSource: 'override'
						}
					},
					{
						type: 'FIELD',
						name: 'operator',
						content: {
							type: 'SYMBOL',
							name: '_kw_operator'
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				],
				annotations: {
					variantOf: 'range_expression',
					definedBy: 'enrich',
					hoisted: true
				}
			},
			value: 1
		},
		range_expression_upper_bounded: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'operator',
						content: {
							type: 'SYMBOL',
							name: '_kw_operator'
						},
						annotations: {
							fieldSource: 'override'
						}
					},
					{
						type: 'FIELD',
						name: 'end',
						content: {
							type: 'SYMBOL',
							name: '_expression'
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				],
				annotations: {
					variantOf: 'range_expression',
					definedBy: 'enrich',
					hoisted: true
				}
			},
			value: 1
		},
		range_expression_unbounded: {
			type: 'SYMBOL',
			name: '_range_expression_unbounded',
			annotations: {
				hoisted: true
			}
		},
		_kw_reference: {
			type: 'STRING',
			value: '&'
		},
		_kw_where_clause: {
			type: 'BLANK'
		},
		_kw_trailing_where_clause: {
			type: 'BLANK'
		},
		_kw_operand: {
			type: 'BLANK'
		},
		_kw_abi: {
			type: 'BLANK'
		},
		_kw_declarations: {
			type: 'BLANK'
		},
		expression_statement_with_semi: {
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
				hoisted: true
			}
		},
		foreign_mod_item_semi: {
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
					type: 'STRING',
					value: ';',
					annotations: {
						variantOf: 'foreign_mod_item',
						definedBy: 'enrich'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		foreign_mod_item_body: {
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
			],
			annotations: {
				hoisted: true
			}
		},
		match_arm_with_comma: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'attributes',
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
							fieldSource: 'override'
						}
					},
					{
						type: 'FIELD',
						name: 'match',
						content: {
							type: 'SYMBOL',
							name: 'match_pattern'
						},
						annotations: {
							fieldSource: 'override',
							flattened: true
						}
					},
					{
						type: 'STRING',
						value: '=>'
					},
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
					}
				],
				annotations: {
					hoisted: true
				}
			},
			value: 0
		},
		match_arm_block_ending: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'attributes',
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
							fieldSource: 'override'
						}
					},
					{
						type: 'FIELD',
						name: 'match',
						content: {
							type: 'SYMBOL',
							name: 'match_pattern'
						},
						annotations: {
							fieldSource: 'override',
							flattened: true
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
				],
				annotations: {
					hoisted: true
				}
			},
			value: 0
		},
		line_comment_extra_slashes: {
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
		line_comment_doc_outer: {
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
		line_comment_doc_inner: {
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
		line_comment_regular: {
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
		block_comment_doc_outer: {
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
		block_comment_doc_inner: {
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
		block_comment_regular: {
			type: 'SYMBOL',
			name: '_block_comment_content',
			annotations: {
				hoisted: true
			}
		},
		block_comment_bare: {
			type: 'BLANK'
		},
		token_tree_pattern_paren: {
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
				hoisted: true
			}
		},
		token_tree_pattern_bracket: {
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
				hoisted: true
			}
		},
		token_tree_pattern_brace: {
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
				hoisted: true
			}
		},
		token_tree_paren: {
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
				hoisted: true
			}
		},
		token_tree_bracket: {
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
				hoisted: true
			}
		},
		token_tree_brace: {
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
				hoisted: true
			}
		},
		delim_token_tree_paren: {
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
				hoisted: true
			}
		},
		delim_token_tree_bracket: {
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
				hoisted: true
			}
		},
		delim_token_tree_brace: {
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
				hoisted: true
			}
		},
		field_pattern_shorthand: {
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
							name: 'mutable',
							content: {
								type: 'SYMBOL',
								name: 'mutable_specifier'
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
						name: 'identifier'
					},
					annotations: {
						variantOf: 'field_pattern',
						definedBy: 'enrich'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		field_pattern_named: {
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
							name: 'mutable',
							content: {
								type: 'SYMBOL',
								name: 'mutable_specifier'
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
				}
			],
			annotations: {
				hoisted: true
			}
		},
		macro_definition_paren: {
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
				}
			],
			annotations: {
				hoisted: true
			}
		},
		macro_definition_bracket: {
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
				}
			],
			annotations: {
				hoisted: true
			}
		},
		macro_definition_brace: {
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
				}
			],
			annotations: {
				hoisted: true
			}
		},
		range_pattern_upper_bounded: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: '..=',
							annotations: {
								variantOf: 'range_pattern_upper_bounded',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: '..',
							annotations: {
								variantOf: 'range_pattern_upper_bounded',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'FIELD',
					name: 'end',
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
		range_pattern_bounded: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'start',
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
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: '...',
							annotations: {
								variantOf: 'range_pattern_bounded',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: '..=',
							annotations: {
								variantOf: 'range_pattern_bounded',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: '..',
							annotations: {
								variantOf: 'range_pattern_bounded',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'FIELD',
					name: 'end',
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
		range_pattern_lower_bounded: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'start',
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
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'STRING',
					value: '..',
					annotations: {
						definedBy: 'enrich'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		struct_item_brace: {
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
				}
			],
			annotations: {
				hoisted: true
			}
		},
		struct_item_tuple: {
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
				}
			],
			annotations: {
				hoisted: true
			}
		},
		struct_item_unit: {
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
					type: 'STRING',
					value: ';',
					annotations: {
						variantOf: 'struct_item',
						definedBy: 'enrich'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_attributed_field_declaration: {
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
			],
			annotations: {
				hoisted: true
			}
		},
		_attributed_enum_variant: {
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
			],
			annotations: {
				hoisted: true
			}
		},
		_attributed_parameter: {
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
							name: 'parameter',
							annotations: {
								variant: 'parameter',
								variantOf: 'parameters_elements',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'self_parameter',
							annotations: {
								variant: 'self_parameter',
								variantOf: 'parameters_elements',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'variadic_parameter',
							annotations: {
								variant: 'variadic_parameter',
								variantOf: 'parameters_elements',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: '_',
							annotations: {
								variantOf: 'parameters_elements',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: '_type',
							annotations: {
								variant: 'type',
								variantOf: 'parameters_elements',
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
		_attributed_type_parameter: {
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
							name: 'metavariable',
							annotations: {
								variant: 'metavariable',
								variantOf: 'type_parameters_elements',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'type_parameter',
							annotations: {
								variant: 'type_parameter',
								variantOf: 'type_parameters_elements',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'lifetime_parameter',
							annotations: {
								variant: 'lifetime_parameter',
								variantOf: 'type_parameters_elements',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'const_parameter',
							annotations: {
								variant: 'const_parameter',
								variantOf: 'type_parameters_elements',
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
		_argument: {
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
			],
			annotations: {
				hoisted: true
			}
		},
		_attributed_ordered_field: {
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
		_type_argument: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_type',
							annotations: {
								variant: 'type',
								variantOf: 'type_arguments_elements',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'type_binding',
							annotations: {
								variant: 'type_binding',
								variantOf: 'type_arguments_elements',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'lifetime',
							annotations: {
								variant: 'lifetime',
								variantOf: 'type_arguments_elements',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: '_literal',
							annotations: {
								variant: 'literal',
								variantOf: 'type_arguments_elements',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'block',
							annotations: {
								variant: 'block',
								variantOf: 'type_arguments_elements',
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
							name: 'trait_bounds'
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
		_match_block_arms: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'arms',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: 'match_arm'
						}
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'FIELD',
					name: 'arms',
					content: {
						type: 'SYMBOL',
						name: 'last_match_arm'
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
		_pattern_without_range: {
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
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_wildcard_pattern',
						annotations: {
							variant: 'wildcard',
							variantOf: '_pattern',
							definedBy: 'enrich'
						}
					},
					named: true,
					value: 'wildcard_pattern'
				}
			]
		},
		_wildcard_pattern: {
			type: 'STRING',
			value: '_'
		},
		_kw_defaultness: {
			type: 'STRING',
			value: 'default'
		},
		array_expression_semi: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '['
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'element',
							content: {
								type: 'SYMBOL',
								name: '_expression'
							},
							annotations: {
								fieldSource: 'override'
							}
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
							},
							annotations: {
								fieldSource: 'override'
							}
						}
					]
				},
				{
					type: 'STRING',
					value: ']'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		array_expression_list: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '['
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
										type: 'ALIAS',
										content: {
											type: 'SYMBOL',
											name: '_array_expression_list_elements'
										},
										named: true,
										value: 'array_expression_list_elements'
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
					value: ']'
				}
			],
			annotations: {
				hoisted: true
			}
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

export type RustEnrichedShape = typeof rustEnrichedShape;
