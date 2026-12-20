export const pythonEnrichedShape = {
	name: 'python',
	rules: {
		module: {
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
		_statement: {
			type: 'CHOICE',
			members: [
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_simple_statements',
						annotations: {
							variant: 'simple_statements',
							variantOf: '_statement',
							definedBy: 'enrich'
						}
					},
					named: true,
					value: 'simple_statements',
					annotations: {
						aliasSource: 'visible-group'
					}
				},
				{
					type: 'SYMBOL',
					name: '_compound_statement',
					annotations: {
						variant: 'compound',
						variantOf: '_statement',
						definedBy: 'enrich'
					}
				}
			]
		},
		_simple_statements: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'elements',
					content: {
						type: 'SYMBOL',
						name: 'simple_statements_elements',
						annotations: {
							symbolSource: 'group-lift'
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
						name: '_newline'
					},
					named: true,
					value: 'newline'
				}
			]
		},
		_simple_statement: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'future_import_statement',
					annotations: {
						variant: 'future_import',
						variantOf: '_simple_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'import_statement',
					annotations: {
						variant: 'import',
						variantOf: '_simple_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'import_from_statement',
					annotations: {
						variant: 'import_from',
						variantOf: '_simple_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'print_statement',
					annotations: {
						variant: 'print',
						variantOf: '_simple_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'assert_statement',
					annotations: {
						variant: 'assert',
						variantOf: '_simple_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'expression_statement',
					annotations: {
						variant: 'expression',
						variantOf: '_simple_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'return_statement',
					annotations: {
						variant: 'return',
						variantOf: '_simple_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'delete_statement',
					annotations: {
						variant: 'delete',
						variantOf: '_simple_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'raise_statement',
					annotations: {
						variant: 'raise',
						variantOf: '_simple_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'pass_statement',
					annotations: {
						variant: 'pass',
						variantOf: '_simple_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'break_statement',
					annotations: {
						variant: 'break',
						variantOf: '_simple_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'continue_statement',
					annotations: {
						variant: 'continue',
						variantOf: '_simple_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'global_statement',
					annotations: {
						variant: 'global',
						variantOf: '_simple_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'nonlocal_statement',
					annotations: {
						variant: 'nonlocal',
						variantOf: '_simple_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'exec_statement',
					annotations: {
						variant: 'exec',
						variantOf: '_simple_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'type_alias_statement',
					annotations: {
						variant: 'type_alias',
						variantOf: '_simple_statement',
						definedBy: 'enrich'
					}
				}
			]
		},
		import_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'import'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_import_list'
					},
					named: true,
					value: 'names',
					annotations: {
						aliasSource: 'visible-group'
					}
				}
			]
		},
		import_prefix: {
			type: 'REPEAT1',
			content: {
				type: 'STRING',
				value: '.'
			}
		},
		relative_import: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'level',
					content: {
						type: 'SYMBOL',
						name: 'import_prefix'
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
							name: 'name',
							content: {
								type: 'SYMBOL',
								name: 'dotted_name'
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
		future_import_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'from'
				},
				{
					type: 'STRING',
					value: '__future__'
				},
				{
					type: 'STRING',
					value: 'import'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'ALIAS',
							content: {
								type: 'SYMBOL',
								name: '_import_list',
								annotations: {
									variant: 'import_list',
									variantOf: 'future_import_statement',
									definedBy: 'enrich'
								}
							},
							named: true,
							value: 'import_list',
							annotations: {
								aliasSource: 'visible-group'
							}
						},
						{
							type: 'ALIAS',
							content: {
								type: 'SYMBOL',
								name: '_parenthesized_import_list',
								annotations: {
									variant: 'parenthesized_import_list',
									variantOf: 'future_import_statement',
									definedBy: 'enrich'
								}
							},
							named: true,
							value: 'parenthesized_import_list'
						}
					]
				}
			]
		},
		import_from_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'from'
				},
				{
					type: 'FIELD',
					name: 'module_name',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'relative_import'
							},
							{
								type: 'SYMBOL',
								name: 'dotted_name'
							}
						]
					}
				},
				{
					type: 'STRING',
					value: 'import'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'wildcard_import',
							annotations: {
								variant: 'wildcard_import',
								variantOf: 'import_from_statement',
								definedBy: 'enrich'
							}
						},
						{
							type: 'ALIAS',
							content: {
								type: 'SYMBOL',
								name: '_import_list',
								annotations: {
									variant: 'import_list',
									variantOf: 'import_from_statement',
									definedBy: 'enrich'
								}
							},
							named: true,
							value: 'import_list',
							annotations: {
								aliasSource: 'visible-group'
							}
						},
						{
							type: 'ALIAS',
							content: {
								type: 'SYMBOL',
								name: '_parenthesized_import_list',
								annotations: {
									variant: 'parenthesized_import_list',
									variantOf: 'import_from_statement',
									definedBy: 'enrich'
								}
							},
							named: true,
							value: 'parenthesized_import_list'
						}
					]
				}
			]
		},
		_import_list: {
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
								name: 'dotted_name'
							},
							{
								type: 'SYMBOL',
								name: 'aliased_import'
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
								name: 'name',
								content: {
									type: 'CHOICE',
									members: [
										{
											type: 'SYMBOL',
											name: 'dotted_name'
										},
										{
											type: 'SYMBOL',
											name: 'aliased_import'
										}
									]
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
		aliased_import: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: 'dotted_name'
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
		wildcard_import: {
			type: 'STRING',
			value: '*'
		},
		print_statement: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'print_statement_chevron',
					annotations: {
						variant: 'chevron',
						variantOf: 'print_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'print_statement_plain',
					annotations: {
						variant: 'plain',
						variantOf: 'print_statement',
						definedBy: 'enrich'
					}
				}
			]
		},
		chevron: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '>>'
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
		assert_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'assert'
				},
				{
					type: 'FIELD',
					name: 'condition',
					content: {
						type: 'SYMBOL',
						name: 'expression'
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
							name: '_assert_statement_optional1'
						},
						{
							type: 'BLANK'
						}
					]
				}
			]
		},
		expression_statement: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'expression',
					annotations: {
						variant: 'expression',
						variantOf: 'expression_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'expression_statement_tuple',
					annotations: {
						variant: 'tuple',
						variantOf: 'expression_statement'
					}
				},
				{
					type: 'SYMBOL',
					name: 'assignment',
					annotations: {
						variant: 'assignment',
						variantOf: 'expression_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'augmented_assignment',
					annotations: {
						variant: 'augmented_assignment',
						variantOf: 'expression_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'yield',
					annotations: {
						variant: 'yield',
						variantOf: 'expression_statement',
						definedBy: 'enrich'
					}
				}
			]
		},
		named_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: '_named_expression_lhs'
					}
				},
				{
					type: 'STRING',
					value: ':='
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
		_named_expression_lhs: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'identifier',
					annotations: {
						variant: 'identifier',
						variantOf: '_named_expression_lhs',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'keyword_identifier',
					annotations: {
						variant: 'keyword_identifier',
						variantOf: '_named_expression_lhs',
						definedBy: 'enrich'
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
			]
		},
		delete_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'del'
				},
				{
					type: 'SYMBOL',
					name: '_expressions'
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
					name: 'expression_list',
					annotations: {
						variant: 'expression_list',
						variantOf: '_expressions',
						definedBy: 'enrich'
					}
				}
			]
		},
		raise_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'raise'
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
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_raise_statement_optional1',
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
		pass_statement: {
			type: 'PREC_LEFT',
			content: {
				type: 'STRING',
				value: 'pass'
			},
			value: 0
		},
		break_statement: {
			type: 'PREC_LEFT',
			content: {
				type: 'STRING',
				value: 'break'
			},
			value: 0
		},
		continue_statement: {
			type: 'PREC_LEFT',
			content: {
				type: 'STRING',
				value: 'continue'
			},
			value: 0
		},
		_compound_statement: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'if_statement',
					annotations: {
						variant: 'if',
						variantOf: '_compound_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'for_statement',
					annotations: {
						variant: 'for',
						variantOf: '_compound_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'while_statement',
					annotations: {
						variant: 'while',
						variantOf: '_compound_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'try_statement',
					annotations: {
						variant: 'try',
						variantOf: '_compound_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'with_statement',
					annotations: {
						variant: 'with',
						variantOf: '_compound_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'function_definition',
					annotations: {
						variant: 'function',
						variantOf: '_compound_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'class_definition',
					annotations: {
						variant: 'class',
						variantOf: '_compound_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'decorated_definition',
					annotations: {
						variant: 'decorated',
						variantOf: '_compound_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'match_statement',
					annotations: {
						variant: 'match',
						variantOf: '_compound_statement',
						definedBy: 'enrich'
					}
				}
			]
		},
		if_statement: {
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
						name: 'expression'
					}
				},
				{
					type: 'STRING',
					value: ':'
				},
				{
					type: 'FIELD',
					name: 'consequence',
					content: {
						type: 'SYMBOL',
						name: '_suite'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'alternative',
							content: {
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: 'elif_clause',
										annotations: {
											default: true
										}
									},
									{
										type: 'SYMBOL',
										name: 'else_clause'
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
					type: 'BLANK'
				}
			]
		},
		elif_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'elif'
				},
				{
					type: 'FIELD',
					name: 'condition',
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
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'consequence',
							content: {
								type: 'SYMBOL',
								name: '_suite'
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
									name: 'alternative',
									content: {
										type: 'CHOICE',
										members: [
											{
												type: 'SYMBOL',
												name: 'elif_clause',
												annotations: {
													default: true
												}
											},
											{
												type: 'SYMBOL',
												name: 'else_clause'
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
					type: 'STRING',
					value: ':'
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: '_suite'
					}
				}
			]
		},
		match_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'match'
				},
				{
					type: 'SYMBOL',
					name: 'subjects',
					annotations: {
						symbolSource: 'group-lift'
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
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_match_block'
						},
						named: true,
						value: 'match_block'
					}
				}
			]
		},
		_match_block: {
			type: 'SEQ',
			members: [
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
					type: 'REPEAT',
					content: {
						type: 'FIELD',
						name: 'alternative',
						content: {
							type: 'SYMBOL',
							name: 'case_clause'
						}
					}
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
			],
			annotations: {
				variantOf: '_match_block',
				definedBy: 'enrich'
			}
		},
		case_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'case'
				},
				{
					type: 'FIELD',
					name: 'pattern',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'case_pattern'
							},
							{
								type: 'SYMBOL',
								name: 'case_pattern_list'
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
							name: 'guard',
							content: {
								type: 'SYMBOL',
								name: 'if_clause'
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
					value: ':'
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: '_suite'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		for_statement: {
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
					value: 'for'
				},
				{
					type: 'FIELD',
					name: 'left',
					content: {
						type: 'SYMBOL',
						name: '_left_hand_side'
					}
				},
				{
					type: 'STRING',
					value: 'in'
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
					value: ':'
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: '_suite'
					}
				},
				{
					type: 'FIELD',
					name: 'alternative',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'else_clause'
							},
							{
								type: 'BLANK'
							}
						]
					}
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
						name: 'expression'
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
						name: '_suite'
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
		try_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'try'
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
						name: '_suite'
					}
				},
				{
					type: 'FIELD',
					name: 'except_clauses',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: 'except_clause'
						}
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
							name: 'else_clause',
							content: {
								type: 'SYMBOL',
								name: 'else_clause'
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
							name: 'finally_clause',
							content: {
								type: 'SYMBOL',
								name: 'finally_clause'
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
		except_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'except'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'group',
							content: {
								type: 'TOKEN',
								content: {
									type: 'PREC',
									content: {
										type: 'STRING',
										value: '*'
									},
									value: 1
								}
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
					name: 'exception',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'except_clause_exception',
								annotations: {
									symbolSource: 'group-lift',
									variant: 'exception',
									variantOf: 'except_clause'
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
					value: ':'
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: '_suite'
					},
					annotations: {
						fieldSource: 'override'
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
					type: 'STRING',
					value: ':'
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: '_suite'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		with_statement: {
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
					value: 'with'
				},
				{
					type: 'FIELD',
					name: 'with_clause',
					content: {
						type: 'SYMBOL',
						name: 'with_clause'
					},
					annotations: {
						fieldSource: 'enriched'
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
						name: '_suite'
					}
				}
			]
		},
		with_clause: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'with_clause_bare',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'bare',
						variantOf: 'with_clause',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'with_clause_paren',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'paren',
						variantOf: 'with_clause'
					}
				}
			]
		},
		with_item: {
			type: 'PREC_DYNAMIC',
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
					}
				]
			},
			value: 1
		},
		function_definition: {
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
					value: 'def'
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
					name: 'type_parameters',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'type_params'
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
							name: '_function_definition_optional1',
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
					value: ':'
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: '_suite'
					}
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
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_parameters'
								},
								named: true,
								value: 'parameters_elements',
								annotations: {
									aliasSource: 'visible-group'
								}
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
					value: ')'
				}
			]
		},
		lambda_parameters: {
			type: 'ALIAS',
			content: {
				type: 'SYMBOL',
				name: '_parameters'
			},
			named: true,
			value: 'parameters_elements'
		},
		list_splat: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '*'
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
		dictionary_splat: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '**'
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
		global_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'global'
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'names',
							content: {
								type: 'SYMBOL',
								name: 'identifier'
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
										name: 'names',
										content: {
											type: 'SYMBOL',
											name: 'identifier'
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
		nonlocal_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'nonlocal'
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'names',
							content: {
								type: 'SYMBOL',
								name: 'identifier'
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
										name: 'names',
										content: {
											type: 'SYMBOL',
											name: 'identifier'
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
		exec_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'exec'
				},
				{
					type: 'FIELD',
					name: 'code',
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
							}
						]
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_exec_statement_optional1',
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
		type_alias_statement: {
			type: 'PREC_DYNAMIC',
			content: {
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
							name: 'identifier'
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
								name: 'type_parameters',
								content: {
									type: 'SYMBOL',
									name: 'type_params'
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
						name: 'value',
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
			value: 1
		},
		class_definition: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'class'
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
					name: 'type_parameters',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'type_params'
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
					name: 'superclasses',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'argument_list'
							},
							{
								type: 'BLANK'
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
						name: '_suite'
					}
				}
			]
		},
		type_parameter: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '['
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
					value: ']'
				}
			]
		},
		parenthesized_list_splat: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '('
					},
					{
						type: 'FIELD',
						name: 'content',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'parenthesized_list_splat'
								},
								{
									type: 'SYMBOL',
									name: 'list_splat'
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
			value: 1
		},
		argument_list: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'FIELD',
					name: 'arguments',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'argument_list_elements',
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
		decorated_definition: {
			type: 'SEQ',
			members: [
				{
					type: 'REPEAT1',
					content: {
						type: 'SYMBOL',
						name: 'decorator'
					}
				},
				{
					type: 'FIELD',
					name: 'definition',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'class_definition'
							},
							{
								type: 'SYMBOL',
								name: 'function_definition'
							}
						]
					}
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
						type: 'SYMBOL',
						name: 'expression'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'FIELD',
					name: 'newline',
					content: {
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_newline'
						},
						named: true,
						value: 'newline'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		_suite: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'suite_inline',
					annotations: {
						variant: 'inline',
						variantOf: '_suite'
					}
				},
				{
					type: 'SYMBOL',
					name: 'suite_block',
					annotations: {
						variant: 'block',
						variantOf: '_suite',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'suite_empty',
					annotations: {
						variant: 'empty',
						variantOf: '_suite'
					}
				}
			]
		},
		block: {
			type: 'SEQ',
			members: [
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
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_dedent'
					},
					named: true,
					value: 'dedent'
				}
			]
		},
		expression_list: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'item',
						content: {
							type: 'SYMBOL',
							name: 'expression'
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
								value: ','
							},
							{
								type: 'SEQ',
								members: [
									{
										type: 'REPEAT1',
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
														name: 'expression'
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
							}
						]
					}
				]
			},
			value: 0
		},
		dotted_name: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'qualifier',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SEQ',
									members: [
										{
											type: 'SYMBOL',
											name: 'dotted_name'
										},
										{
											type: 'STRING',
											value: '.'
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
		case_pattern: {
			type: 'PREC',
			content: {
				type: 'CHOICE',
				members: [
					{
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_as_pattern',
							annotations: {
								variant: 'case_as_pattern',
								variantOf: 'case_pattern',
								definedBy: 'enrich'
							}
						},
						named: true,
						value: 'case_as_pattern'
					},
					{
						type: 'SYMBOL',
						name: 'keyword_pattern',
						annotations: {
							variant: 'keyword_pattern',
							variantOf: 'case_pattern',
							definedBy: 'enrich'
						}
					},
					{
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_simple_pattern',
							annotations: {
								variant: 'simple_pattern',
								variantOf: 'case_pattern',
								definedBy: 'enrich'
							}
						},
						named: true,
						value: 'simple_pattern',
						annotations: {
							aliasSource: 'visible-group'
						}
					}
				]
			},
			value: 1
		},
		_simple_pattern: {
			type: 'PREC',
			content: {
				type: 'CHOICE',
				members: [
					{
						type: 'SYMBOL',
						name: 'class_pattern',
						annotations: {
							variant: 'class_pattern',
							variantOf: '_simple_pattern',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'splat_pattern',
						annotations: {
							variant: 'splat_pattern',
							variantOf: '_simple_pattern',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'union_pattern',
						annotations: {
							variant: 'union_pattern',
							variantOf: '_simple_pattern',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'case_list_pattern',
						annotations: {
							variant: 'case_list_pattern',
							variantOf: '_simple_pattern',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'case_tuple_pattern',
						annotations: {
							variant: 'case_tuple_pattern',
							variantOf: '_simple_pattern',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'dict_pattern',
						annotations: {
							variant: 'dict_pattern',
							variantOf: '_simple_pattern',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'string',
						annotations: {
							variant: 'string',
							variantOf: '_simple_pattern',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'concatenated_string',
						annotations: {
							variant: 'concatenated_string',
							variantOf: '_simple_pattern',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'true',
						annotations: {
							variant: 'true',
							variantOf: '_simple_pattern',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'false',
						annotations: {
							variant: 'false',
							variantOf: '_simple_pattern',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'none',
						annotations: {
							variant: 'none',
							variantOf: '_simple_pattern',
							definedBy: 'enrich'
						}
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'integer',
								annotations: {
									variant: 'integer',
									variantOf: '_simple_pattern',
									definedBy: 'enrich'
								}
							},
							{
								type: 'SYMBOL',
								name: 'float',
								annotations: {
									variant: 'float',
									variantOf: '_simple_pattern',
									definedBy: 'enrich'
								}
							},
							{
								type: 'SYMBOL',
								name: 'simple_pattern_negative',
								annotations: {
									variant: 'negative',
									variantOf: '_simple_pattern'
								}
							}
						]
					},
					{
						type: 'SYMBOL',
						name: 'complex_pattern',
						annotations: {
							variant: 'complex_pattern',
							variantOf: '_simple_pattern',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'dotted_name',
						annotations: {
							variant: 'dotted_name',
							variantOf: '_simple_pattern',
							definedBy: 'enrich'
						}
					},
					{
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_wildcard_pattern',
							annotations: {
								variant: 'wildcard_pattern',
								variantOf: '_simple_pattern',
								definedBy: 'enrich'
							}
						},
						named: true,
						value: 'wildcard_pattern'
					}
				]
			},
			value: 1
		},
		_as_pattern: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: 'case_pattern'
				},
				{
					type: 'STRING',
					value: 'as'
				},
				{
					type: 'SYMBOL',
					name: 'identifier'
				}
			]
		},
		union_pattern: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'left',
						content: {
							type: 'SYMBOL',
							name: '_simple_pattern'
						},
						annotations: {
							fieldSource: 'override'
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
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: '_simple_pattern'
								},
								annotations: {
									fieldSource: 'override'
								}
							}
						]
					}
				]
			},
			value: 0
		},
		_list_pattern: {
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
							type: 'FIELD',
							name: 'case_patterns',
							content: {
								type: 'SYMBOL',
								name: 'list_pattern_case_patterns',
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
					value: ']'
				}
			]
		},
		_tuple_pattern: {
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
							name: 'case_patterns',
							content: {
								type: 'SYMBOL',
								name: 'list_pattern_case_patterns',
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
		dict_pattern: {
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
								name: 'dict_pattern_elements',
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
		_key_value_pattern: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'key',
					content: {
						type: 'SYMBOL',
						name: '_simple_pattern'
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
						name: 'case_pattern'
					}
				}
			]
		},
		keyword_pattern: {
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
					type: 'FIELD',
					name: 'value',
					content: {
						type: 'SYMBOL',
						name: '_simple_pattern'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		splat_pattern: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'splat_pattern_list',
					annotations: {
						variant: 'list',
						variantOf: 'splat_pattern'
					}
				},
				{
					type: 'SYMBOL',
					name: 'splat_pattern_dictionary',
					annotations: {
						variant: 'dictionary',
						variantOf: 'splat_pattern'
					}
				}
			]
		},
		class_pattern: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: 'dotted_name'
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'FIELD',
					name: 'arguments',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'list_pattern_case_patterns',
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
		complex_pattern: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'sign',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: '_kw_sign'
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
						name: 'real',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'integer'
								},
								{
									type: 'SYMBOL',
									name: 'float'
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
									value: '-'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					},
					{
						type: 'FIELD',
						name: 'imaginary',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'integer'
								},
								{
									type: 'SYMBOL',
									name: 'float'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				]
			},
			value: 1
		},
		_parameters: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: 'parameter'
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
									name: 'parameter'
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
		_patterns: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: 'pattern'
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
									name: 'pattern'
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
		parameter: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'identifier',
					annotations: {
						variant: 'identifier',
						variantOf: 'parameter',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'typed_parameter',
					annotations: {
						variant: 'typed',
						variantOf: 'parameter',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'default_parameter',
					annotations: {
						variant: 'default',
						variantOf: 'parameter',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'typed_default_parameter',
					annotations: {
						variant: 'typed_default',
						variantOf: 'parameter',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'list_splat_pattern',
					annotations: {
						variant: 'list_splat',
						variantOf: 'parameter',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'tuple_pattern',
					annotations: {
						variant: 'tuple',
						variantOf: 'parameter',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'keyword_separator',
					annotations: {
						variant: 'keyword_separator',
						variantOf: 'parameter',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'positional_separator',
					annotations: {
						variant: 'positional_separator',
						variantOf: 'parameter',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'dictionary_splat_pattern',
					annotations: {
						variant: 'dictionary_splat',
						variantOf: 'parameter',
						definedBy: 'enrich'
					}
				}
			]
		},
		pattern: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'identifier',
					annotations: {
						variant: 'identifier',
						variantOf: 'pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'keyword_identifier',
					annotations: {
						variant: 'keyword_identifier',
						variantOf: 'pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'subscript',
					annotations: {
						variant: 'subscript',
						variantOf: 'pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'attribute',
					annotations: {
						variant: 'attribute',
						variantOf: 'pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'list_splat_pattern',
					annotations: {
						variant: 'list_splat',
						variantOf: 'pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'tuple_pattern',
					annotations: {
						variant: 'tuple',
						variantOf: 'pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'list_pattern',
					annotations: {
						variant: 'list',
						variantOf: 'pattern',
						definedBy: 'enrich'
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
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_tuple_pattern_elements'
								},
								named: true,
								value: 'tuple_pattern_elements'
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
		list_pattern: {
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
							type: 'ALIAS',
							content: {
								type: 'SYMBOL',
								name: '_patterns'
							},
							named: true,
							value: 'patterns',
							annotations: {
								aliasSource: 'visible-group'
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
		default_parameter: {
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
								name: 'tuple_pattern'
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
						name: 'expression'
					}
				}
			]
		},
		typed_default_parameter: {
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
						value: ':'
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
			value: -1
		},
		list_splat_pattern: {
			type: 'PREC_DYNAMIC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '*'
					},
					{
						type: 'FIELD',
						name: 'target',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'identifier'
								},
								{
									type: 'SYMBOL',
									name: 'keyword_identifier'
								},
								{
									type: 'SYMBOL',
									name: 'subscript'
								},
								{
									type: 'SYMBOL',
									name: 'attribute'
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
		dictionary_splat_pattern: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '**'
				},
				{
					type: 'FIELD',
					name: 'target',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'identifier'
							},
							{
								type: 'SYMBOL',
								name: 'keyword_identifier'
							},
							{
								type: 'SYMBOL',
								name: 'subscript'
							},
							{
								type: 'SYMBOL',
								name: 'attribute'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		as_pattern: {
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
						name: 'alias',
						content: {
							type: 'ALIAS',
							content: {
								type: 'SYMBOL',
								name: 'expression'
							},
							named: true,
							value: 'as_pattern_target'
						}
					}
				]
			},
			value: 0
		},
		_expression_within_for_in_clause: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'expression',
					annotations: {
						variant: 'expression',
						variantOf: '_expression_within_for_in_clause',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'lambda_within_for_in_clause',
					annotations: {
						variant: 'lambda',
						variantOf: '_expression_within_for_in_clause',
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
					name: 'comparison_operator',
					annotations: {
						variant: 'comparison',
						variantOf: 'expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'not_operator',
					annotations: {
						variant: 'not',
						variantOf: 'expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'boolean_operator',
					annotations: {
						variant: 'boolean',
						variantOf: 'expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'lambda',
					annotations: {
						variant: 'lambda',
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
					name: 'conditional_expression',
					annotations: {
						variant: 'conditional',
						variantOf: 'expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'named_expression',
					annotations: {
						variant: 'named',
						variantOf: 'expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'as_pattern',
					annotations: {
						variant: 'as',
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
					type: 'SYMBOL',
					name: 'await',
					annotations: {
						variant: 'await',
						variantOf: 'primary_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'binary_operator',
					annotations: {
						variant: 'binary',
						variantOf: 'primary_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'identifier',
					annotations: {
						variant: 'identifier',
						variantOf: 'primary_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'keyword_identifier',
					annotations: {
						variant: 'keyword_identifier',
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
					name: 'concatenated_string',
					annotations: {
						variant: 'concatenated_string',
						variantOf: 'primary_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'integer',
					annotations: {
						variant: 'integer',
						variantOf: 'primary_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'float',
					annotations: {
						variant: 'float',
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
					name: 'none',
					annotations: {
						variant: 'none',
						variantOf: 'primary_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'unary_operator',
					annotations: {
						variant: 'unary',
						variantOf: 'primary_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'attribute',
					annotations: {
						variant: 'attribute',
						variantOf: 'primary_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'subscript',
					annotations: {
						variant: 'subscript',
						variantOf: 'primary_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'call',
					annotations: {
						variant: 'call',
						variantOf: 'primary_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'list',
					annotations: {
						variant: 'list',
						variantOf: 'primary_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'list_comprehension',
					annotations: {
						variant: 'list_comprehension',
						variantOf: 'primary_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'dictionary',
					annotations: {
						variant: 'dictionary',
						variantOf: 'primary_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'dictionary_comprehension',
					annotations: {
						variant: 'dictionary_comprehension',
						variantOf: 'primary_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'set',
					annotations: {
						variant: 'set',
						variantOf: 'primary_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'set_comprehension',
					annotations: {
						variant: 'set_comprehension',
						variantOf: 'primary_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'tuple',
					annotations: {
						variant: 'tuple',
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
					name: 'generator_expression',
					annotations: {
						variant: 'generator',
						variantOf: 'primary_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'ellipsis',
					annotations: {
						variant: 'ellipsis',
						variantOf: 'primary_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'list_splat_pattern',
					annotations: {
						variant: 'list_splat',
						variantOf: 'primary_expression',
						definedBy: 'enrich'
					}
				}
			]
		},
		not_operator: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: 'not'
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
			value: 12
		},
		boolean_operator: {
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
									value: 'and'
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
							variantOf: 'boolean_operator',
							definedBy: 'enrich'
						}
					},
					value: 11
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
									value: 'or'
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
							variantOf: 'boolean_operator',
							definedBy: 'enrich'
						}
					},
					value: 10
				}
			]
		},
		binary_operator: {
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
									name: 'primary_expression'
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
									name: 'primary_expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_operator',
							definedBy: 'enrich'
						}
					},
					value: 18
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
									name: 'primary_expression'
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
									name: 'primary_expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_operator',
							definedBy: 'enrich'
						}
					},
					value: 18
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
									name: 'primary_expression'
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
									name: 'primary_expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_operator',
							definedBy: 'enrich'
						}
					},
					value: 19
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
									name: 'primary_expression'
								}
							},
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'STRING',
									value: '@'
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: 'primary_expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_operator',
							definedBy: 'enrich'
						}
					},
					value: 19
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
									name: 'primary_expression'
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
									name: 'primary_expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_operator',
							definedBy: 'enrich'
						}
					},
					value: 19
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
									name: 'primary_expression'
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
									name: 'primary_expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_operator',
							definedBy: 'enrich'
						}
					},
					value: 19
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
									name: 'primary_expression'
								}
							},
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'STRING',
									value: '//'
								}
							},
							{
								type: 'FIELD',
								name: 'right',
								content: {
									type: 'SYMBOL',
									name: 'primary_expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_operator',
							definedBy: 'enrich'
						}
					},
					value: 19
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
									name: 'primary_expression'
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
									name: 'primary_expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_operator',
							definedBy: 'enrich'
						}
					},
					value: 21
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
									name: 'primary_expression'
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
									name: 'primary_expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_operator',
							definedBy: 'enrich'
						}
					},
					value: 14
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
									name: 'primary_expression'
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
									name: 'primary_expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_operator',
							definedBy: 'enrich'
						}
					},
					value: 15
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
									name: 'primary_expression'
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
									name: 'primary_expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_operator',
							definedBy: 'enrich'
						}
					},
					value: 16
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
									name: 'primary_expression'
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
									name: 'primary_expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_operator',
							definedBy: 'enrich'
						}
					},
					value: 17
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
									name: 'primary_expression'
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
									name: 'primary_expression'
								}
							}
						],
						annotations: {
							variantOf: 'binary_operator',
							definedBy: 'enrich'
						}
					},
					value: 17
				}
			]
		},
		unary_operator: {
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
									value: '+'
								},
								{
									type: 'STRING',
									value: '-'
								},
								{
									type: 'STRING',
									value: '~'
								}
							]
						}
					},
					{
						type: 'FIELD',
						name: 'argument',
						content: {
							type: 'SYMBOL',
							name: 'primary_expression'
						}
					}
				]
			},
			value: 20
		},
		_not_in: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'not'
				},
				{
					type: 'STRING',
					value: 'in'
				}
			]
		},
		_is_not: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'is'
				},
				{
					type: 'STRING',
					value: 'not'
				}
			]
		},
		comparison_operator: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'left',
						content: {
							type: 'SYMBOL',
							name: 'primary_expression'
						},
						annotations: {
							fieldSource: 'override'
						}
					},
					{
						type: 'FIELD',
						name: 'comparators',
						content: {
							type: 'REPEAT1',
							content: {
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_comparison_operator_comparator'
								},
								named: true,
								value: 'comparison_operator_comparator'
							}
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				]
			},
			value: 13
		},
		lambda: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: 'lambda'
					},
					{
						type: 'FIELD',
						name: 'parameters',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'lambda_parameters'
								},
								{
									type: 'BLANK'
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
							name: 'expression'
						}
					}
				]
			},
			value: -2
		},
		lambda_within_for_in_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'lambda'
				},
				{
					type: 'FIELD',
					name: 'parameters',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'lambda_parameters'
							},
							{
								type: 'BLANK'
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
						name: '_expression_within_for_in_clause'
					}
				}
			]
		},
		assignment: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'assignment_eq',
					annotations: {
						variant: 'eq',
						variantOf: 'assignment'
					}
				},
				{
					type: 'SYMBOL',
					name: 'assignment_type',
					annotations: {
						variant: 'type',
						variantOf: 'assignment'
					}
				},
				{
					type: 'SYMBOL',
					name: 'assignment_typed',
					annotations: {
						variant: 'typed',
						variantOf: 'assignment'
					}
				}
			]
		},
		augmented_assignment: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'left',
					content: {
						type: 'SYMBOL',
						name: '_left_hand_side'
					}
				},
				{
					type: 'FIELD',
					name: 'operator',
					content: {
						type: 'SYMBOL',
						name: '_augmented_assignment_operator'
					}
				},
				{
					type: 'FIELD',
					name: 'right',
					content: {
						type: 'SYMBOL',
						name: '_right_hand_side'
					}
				}
			]
		},
		_left_hand_side: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'pattern',
					annotations: {
						variant: 'pattern',
						variantOf: '_left_hand_side',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'pattern_list',
					annotations: {
						variant: 'pattern_list',
						variantOf: '_left_hand_side',
						definedBy: 'enrich'
					}
				}
			]
		},
		pattern_list: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: 'pattern'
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
							value: ','
						},
						{
							type: 'SEQ',
							members: [
								{
									type: 'REPEAT1',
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
													name: 'pattern'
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
						}
					]
				}
			]
		},
		_right_hand_side: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'expression',
					annotations: {
						variant: 'expression',
						variantOf: '_right_hand_side',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'expression_list',
					annotations: {
						variant: 'expression_list',
						variantOf: '_right_hand_side',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'pattern_list',
					annotations: {
						variant: 'pattern_list',
						variantOf: '_right_hand_side',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'yield',
					annotations: {
						variant: 'yield',
						variantOf: '_right_hand_side',
						definedBy: 'enrich'
					}
				}
			]
		},
		yield: {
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
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_yield_from_clause',
									annotations: {
										variant: 'from_clause',
										variantOf: 'yield',
										definedBy: 'enrich'
									}
								},
								named: true,
								value: 'yield_from_clause'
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
								],
								annotations: {
									variantOf: 'yield',
									definedBy: 'enrich'
								}
							}
						]
					}
				]
			},
			value: 0
		},
		attribute: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'object',
						content: {
							type: 'SYMBOL',
							name: 'primary_expression'
						}
					},
					{
						type: 'STRING',
						value: '.'
					},
					{
						type: 'FIELD',
						name: 'attribute',
						content: {
							type: 'SYMBOL',
							name: 'identifier'
						}
					}
				]
			},
			value: 22
		},
		subscript: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'value',
						content: {
							type: 'SYMBOL',
							name: 'primary_expression'
						}
					},
					{
						type: 'STRING',
						value: '['
					},
					{
						type: 'SYMBOL',
						name: 'subscripts',
						annotations: {
							symbolSource: 'group-lift'
						}
					},
					{
						type: 'STRING',
						value: ']'
					}
				]
			},
			value: 22
		},
		slice: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'start',
							content: {
								type: 'SYMBOL',
								name: 'expression'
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
					value: ':'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'stop',
							content: {
								type: 'SYMBOL',
								name: 'expression'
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
					name: 'step',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'slice_group',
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
				}
			]
		},
		ellipsis: {
			type: 'STRING',
			value: '...'
		},
		call: {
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
						type: 'FIELD',
						name: 'arguments',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'generator_expression'
								},
								{
									type: 'SYMBOL',
									name: 'argument_list'
								}
							]
						}
					}
				]
			},
			value: 22
		},
		typed_parameter: {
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
									name: 'identifier'
								},
								{
									type: 'SYMBOL',
									name: 'list_splat_pattern'
								},
								{
									type: 'SYMBOL',
									name: 'dictionary_splat_pattern'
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
							name: 'type'
						}
					}
				]
			},
			value: -1
		},
		type: {
			type: 'CHOICE',
			members: [
				{
					type: 'PREC',
					content: {
						type: 'SYMBOL',
						name: 'expression',
						annotations: {
							variant: 'expression',
							variantOf: 'type',
							definedBy: 'enrich'
						}
					},
					value: 1
				},
				{
					type: 'SYMBOL',
					name: 'splat_type',
					annotations: {
						variant: 'splat_type',
						variantOf: 'type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'generic_type',
					annotations: {
						variant: 'generic_type',
						variantOf: 'type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'union_type',
					annotations: {
						variant: 'union_type',
						variantOf: 'type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'constrained_type',
					annotations: {
						variant: 'constrained_type',
						variantOf: 'type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'member_type',
					annotations: {
						variant: 'member_type',
						variantOf: 'type',
						definedBy: 'enrich'
					}
				}
			]
		},
		splat_type: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '*'
					},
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
									name: 'generic_type'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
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
										value: 'type'
									},
									named: true,
									value: 'identifier'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					},
					{
						type: 'FIELD',
						name: 'type_parameter',
						content: {
							type: 'SYMBOL',
							name: 'type_parameter'
						},
						annotations: {
							fieldSource: 'enriched'
						}
					}
				]
			},
			value: 1
		},
		union_type: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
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
		constrained_type: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'base_type',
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
						value: ':'
					},
					{
						type: 'FIELD',
						name: 'constraint',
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
		member_type: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'base_type',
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
				}
			]
		},
		keyword_argument: {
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
								name: 'keyword_identifier'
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
						name: 'expression'
					}
				}
			]
		},
		list: {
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
							type: 'ALIAS',
							content: {
								type: 'SYMBOL',
								name: '_collection_elements'
							},
							named: true,
							value: 'collection_elements',
							annotations: {
								aliasSource: 'visible-group'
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
		set: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '{'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_collection_elements'
					},
					named: true,
					value: 'collection_elements'
				},
				{
					type: 'STRING',
					value: '}'
				}
			]
		},
		tuple: {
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
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_tuple_elements'
								},
								named: true,
								value: 'tuple_elements'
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
					value: ')'
				}
			]
		},
		dictionary: {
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
								type: 'SYMBOL',
								name: 'dictionary_elements',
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
		pair: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'key',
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
					name: 'value',
					content: {
						type: 'SYMBOL',
						name: 'expression'
					}
				}
			]
		},
		list_comprehension: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '['
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'expression'
					}
				},
				{
					type: 'FIELD',
					name: 'clauses',
					content: {
						type: 'SYMBOL',
						name: 'comprehension_clauses'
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
		dictionary_comprehension: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '{'
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'pair'
					}
				},
				{
					type: 'FIELD',
					name: 'clauses',
					content: {
						type: 'SYMBOL',
						name: 'comprehension_clauses'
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
		set_comprehension: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '{'
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'expression'
					}
				},
				{
					type: 'FIELD',
					name: 'clauses',
					content: {
						type: 'SYMBOL',
						name: 'comprehension_clauses'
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
		generator_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'expression'
					}
				},
				{
					type: 'FIELD',
					name: 'clauses',
					content: {
						type: 'SYMBOL',
						name: 'comprehension_clauses'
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
		_comprehension_clauses: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: 'for_in_clause'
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
									name: 'for_in_clause'
								},
								{
									type: 'SYMBOL',
									name: 'if_clause'
								}
							]
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		parenthesized_expression: {
			type: 'PREC',
			content: {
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
									name: 'expression'
								},
								{
									type: 'SYMBOL',
									name: 'yield'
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
			value: 1
		},
		_collection_elements: {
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
								name: 'expression'
							},
							{
								type: 'SYMBOL',
								name: 'yield'
							},
							{
								type: 'SYMBOL',
								name: 'list_splat'
							},
							{
								type: 'SYMBOL',
								name: 'parenthesized_list_splat'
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
											name: 'expression'
										},
										{
											type: 'SYMBOL',
											name: 'yield'
										},
										{
											type: 'SYMBOL',
											name: 'list_splat'
										},
										{
											type: 'SYMBOL',
											name: 'parenthesized_list_splat'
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
		for_in_clause: {
			type: 'PREC_LEFT',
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
						value: 'for'
					},
					{
						type: 'FIELD',
						name: 'left',
						content: {
							type: 'SYMBOL',
							name: '_left_hand_side'
						}
					},
					{
						type: 'STRING',
						value: 'in'
					},
					{
						type: 'FIELD',
						name: 'right',
						content: {
							type: 'SEQ',
							members: [
								{
									type: 'SYMBOL',
									name: '_expression_within_for_in_clause'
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
												type: 'SYMBOL',
												name: '_expression_within_for_in_clause'
											}
										]
									}
								}
							]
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
			value: 0
		},
		if_clause: {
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
						name: 'expression'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		conditional_expression: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'body',
						content: {
							type: 'SYMBOL',
							name: 'expression'
						},
						annotations: {
							fieldSource: 'override'
						}
					},
					{
						type: 'STRING',
						value: 'if'
					},
					{
						type: 'FIELD',
						name: 'condition',
						content: {
							type: 'SYMBOL',
							name: 'expression'
						},
						annotations: {
							fieldSource: 'override'
						}
					},
					{
						type: 'STRING',
						value: 'else'
					},
					{
						type: 'FIELD',
						name: 'alternative',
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
			value: -1
		},
		concatenated_string: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: 'string'
				},
				{
					type: 'REPEAT1',
					content: {
						type: 'SYMBOL',
						name: 'string'
					}
				}
			]
		},
		string: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'string_start',
					content: {
						type: 'SYMBOL',
						name: 'string_start'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'FIELD',
					name: 'content',
					content: {
						type: 'REPEAT',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'interpolation'
								},
								{
									type: 'SYMBOL',
									name: 'string_content'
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
					name: 'string_end',
					content: {
						type: 'SYMBOL',
						name: 'string_end'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		string_content: {
			type: 'PREC_RIGHT',
			content: {
				type: 'FIELD',
				name: 'elements',
				content: {
					type: 'REPEAT1',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'escape_interpolation'
							},
							{
								type: 'SYMBOL',
								name: 'escape_sequence'
							},
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_not_escape_sequence'
								},
								named: true,
								value: 'not_escape_sequence'
							},
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_string_content'
								},
								named: true,
								value: 'string_fragment'
							}
						]
					}
				},
				annotations: {
					fieldSource: 'override'
				}
			},
			value: 0
		},
		interpolation: {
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
						type: 'SYMBOL',
						name: '_f_expression'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'debug',
							content: {
								type: 'SYMBOL',
								name: '_kw_debug'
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
							name: 'type_conversion',
							content: {
								type: 'SYMBOL',
								name: 'type_conversion'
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
							name: 'format_specifier',
							content: {
								type: 'SYMBOL',
								name: 'format_specifier'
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
		_f_expression: {
			type: 'SYMBOL',
			name: '_right_hand_side'
		},
		escape_sequence: {
			type: 'CHOICE',
			members: [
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
					name: 'escape_sequence_unicode_wide',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'unicode_wide',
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
				},
				{
					type: 'SYMBOL',
					name: 'escape_sequence_octal',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'octal',
						variantOf: 'escape_sequence'
					}
				},
				{
					type: 'SYMBOL',
					name: 'escape_sequence_line_break',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'line_break',
						variantOf: 'escape_sequence'
					}
				},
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
					name: 'escape_sequence_named',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'named',
						variantOf: 'escape_sequence'
					}
				}
			]
		},
		_not_escape_sequence: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'STRING',
				value: '\\'
			}
		},
		format_specifier: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: ':'
				},
				{
					type: 'REPEAT',
					content: {
						type: 'FIELD',
						name: 'elements',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'format_specifier_text'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'SYMBOL',
										name: 'interpolation'
									},
									named: true,
									value: 'format_expression'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				}
			]
		},
		format_specifier_text: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'PREC',
				content: {
					type: 'PATTERN',
					value: '[^{}\\n]+'
				},
				value: 1
			}
		},
		type_conversion: {
			type: 'PATTERN',
			value: '![a-z]'
		},
		integer: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'integer_hex',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'hex',
						variantOf: 'integer'
					}
				},
				{
					type: 'SYMBOL',
					name: 'integer_octal',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'octal',
						variantOf: 'integer'
					}
				},
				{
					type: 'SYMBOL',
					name: 'integer_binary',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'binary',
						variantOf: 'integer'
					}
				},
				{
					type: 'SYMBOL',
					name: 'integer_legacy_octal',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'legacy_octal',
						variantOf: 'integer'
					}
				},
				{
					type: 'SYMBOL',
					name: 'integer_decimal',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'decimal',
						variantOf: 'integer',
						default: true
					}
				}
			]
		},
		float: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'float_point',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'point',
						variantOf: 'float',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'float_leading_point',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'leading_point',
						variantOf: 'float'
					}
				},
				{
					type: 'SYMBOL',
					name: 'float_scientific',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'scientific',
						variantOf: 'float'
					}
				}
			]
		},
		identifier: {
			type: 'PATTERN',
			value: '[_\\p{XID_Start}][_\\p{XID_Continue}]*'
		},
		keyword_identifier: {
			type: 'CHOICE',
			members: [
				{
					type: 'PREC',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'ALIAS',
								content: {
									type: 'STRING',
									value: 'print'
								},
								named: true,
								value: 'identifier'
							},
							{
								type: 'ALIAS',
								content: {
									type: 'STRING',
									value: 'exec'
								},
								named: true,
								value: 'identifier'
							}
						]
					},
					value: -3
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
						value: 'match'
					},
					named: true,
					value: 'identifier'
				}
			]
		},
		true: {
			type: 'STRING',
			value: 'True'
		},
		false: {
			type: 'STRING',
			value: 'False'
		},
		none: {
			type: 'STRING',
			value: 'None'
		},
		await: {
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
							name: 'primary_expression'
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				]
			},
			value: 20
		},
		comment: {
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
						value: '.*'
					}
				]
			}
		},
		line_continuation: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'line_continuation_newline',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'newline',
						variantOf: 'line_continuation',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'line_continuation_nul',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'nul',
						variantOf: 'line_continuation'
					}
				}
			]
		},
		positional_separator: {
			type: 'STRING',
			value: '/'
		},
		keyword_separator: {
			type: 'STRING',
			value: '*'
		},
		_kw_async: {
			type: 'STRING',
			value: 'async'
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
		escape_sequence_arm5: {
			type: 'BLANK'
		},
		escape_sequence_arm6: {
			type: 'BLANK'
		},
		escape_sequence_arm7: {
			type: 'BLANK'
		},
		integer_arm1: {
			type: 'BLANK'
		},
		integer_arm1_arm1: {
			type: 'BLANK'
		},
		integer_arm1_arm2: {
			type: 'BLANK'
		},
		integer_arm2: {
			type: 'BLANK'
		},
		integer_arm2_arm1: {
			type: 'BLANK'
		},
		integer_arm2_arm2: {
			type: 'BLANK'
		},
		integer_arm3: {
			type: 'BLANK'
		},
		integer_arm3_arm1: {
			type: 'BLANK'
		},
		integer_arm3_arm2: {
			type: 'BLANK'
		},
		integer_arm4: {
			type: 'BLANK'
		},
		integer_arm4_arm1: {
			type: 'BLANK'
		},
		integer_arm4_arm2: {
			type: 'BLANK'
		},
		integer_arm5: {
			type: 'BLANK'
		},
		integer_arm5_arm1: {
			type: 'BLANK'
		},
		integer_arm5_arm2: {
			type: 'BLANK'
		},
		integer_arm5_arm3: {
			type: 'BLANK'
		},
		float_arm1: {
			type: 'BLANK'
		},
		float_arm2: {
			type: 'BLANK'
		},
		float_arm3: {
			type: 'BLANK'
		},
		line_continuation_arm1: {
			type: 'BLANK'
		},
		line_continuation_arm2: {
			type: 'BLANK'
		},
		simple_statements_elements: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: '_simple_statement'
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
									name: '_simple_statement'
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
		print_statement_arm1: {
			type: 'BLANK'
		},
		arguments: {
			type: 'BLANK'
		},
		print_statement_arm2: {
			type: 'BLANK'
		},
		_raise_statement_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'from'
				},
				{
					type: 'FIELD',
					name: 'cause',
					content: {
						type: 'SYMBOL',
						name: 'expression'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		subjects: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'subject',
					content: {
						type: 'SYMBOL',
						name: 'expression'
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
								name: 'subject',
								content: {
									type: 'SYMBOL',
									name: 'expression'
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
		case_patterns: {
			type: 'BLANK'
		},
		_except_clause_optional1: {
			type: 'BLANK'
		},
		with_items: {
			type: 'BLANK'
		},
		with_clause_with_items: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: 'with_item'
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
									name: 'with_item'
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
		_function_definition_optional1: {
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
						name: 'type'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_exec_statement_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'in'
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'in_clause',
							content: {
								type: 'SYMBOL',
								name: 'expression'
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
										name: 'in_clause',
										content: {
											type: 'SYMBOL',
											name: 'expression'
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
		argument_list_elements: {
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
								name: 'expression'
							},
							{
								type: 'SYMBOL',
								name: 'list_splat'
							},
							{
								type: 'SYMBOL',
								name: 'dictionary_splat'
							},
							{
								type: 'SYMBOL',
								name: 'parenthesized_list_splat'
							},
							{
								type: 'SYMBOL',
								name: 'keyword_argument'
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
											name: 'expression'
										},
										{
											type: 'SYMBOL',
											name: 'list_splat'
										},
										{
											type: 'SYMBOL',
											name: 'dictionary_splat'
										},
										{
											type: 'SYMBOL',
											name: 'parenthesized_list_splat'
										},
										{
											type: 'SYMBOL',
											name: 'keyword_argument'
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
		list_pattern_case_patterns: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: 'case_pattern'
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
									name: 'case_pattern'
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
		dict_pattern_elements: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_key_value_pattern'
								},
								named: true,
								value: 'key_value_pattern',
								annotations: {
									aliasSource: 'visible-group'
								}
							},
							{
								type: 'SYMBOL',
								name: 'splat_pattern'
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
											type: 'ALIAS',
											content: {
												type: 'SYMBOL',
												name: '_key_value_pattern'
											},
											named: true,
											value: 'key_value_pattern',
											annotations: {
												aliasSource: 'visible-group'
											}
										},
										{
											type: 'SYMBOL',
											name: 'splat_pattern'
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
		subscripts: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'subscript',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'expression'
								},
								{
									type: 'SYMBOL',
									name: 'slice'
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
									name: 'subscript',
									content: {
										type: 'CHOICE',
										members: [
											{
												type: 'SYMBOL',
												name: 'expression'
											},
											{
												type: 'SYMBOL',
												name: 'slice'
											}
										]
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
			value: 22,
			annotations: {
				hoisted: true
			}
		},
		dictionary_elements: {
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
								name: 'pair'
							},
							{
								type: 'SYMBOL',
								name: 'dictionary_splat'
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
											name: 'pair'
										},
										{
											type: 'SYMBOL',
											name: 'dictionary_splat'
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
		future_import_statement_arm: {
			type: 'BLANK'
		},
		except_clause_arm: {
			type: 'BLANK'
		},
		with_clause_arm: {
			type: 'BLANK'
		},
		simple_pattern_arm: {
			type: 'BLANK'
		},
		assignment_arm: {
			type: 'BLANK'
		},
		slice_group: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: ':'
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
			],
			annotations: {
				hoisted: true
			}
		},
		_augmented_assignment_operator: {
			type: 'CHOICE',
			members: [
				{
					type: 'STRING',
					value: '+=',
					annotations: {
						variantOf: '_augmented_assignment_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '-=',
					annotations: {
						variantOf: '_augmented_assignment_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '*=',
					annotations: {
						variantOf: '_augmented_assignment_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '/=',
					annotations: {
						variantOf: '_augmented_assignment_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '@=',
					annotations: {
						variantOf: '_augmented_assignment_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '//=',
					annotations: {
						variantOf: '_augmented_assignment_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '%=',
					annotations: {
						variantOf: '_augmented_assignment_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '**=',
					annotations: {
						variantOf: '_augmented_assignment_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '>>=',
					annotations: {
						variantOf: '_augmented_assignment_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '<<=',
					annotations: {
						variantOf: '_augmented_assignment_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '&=',
					annotations: {
						variantOf: '_augmented_assignment_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '^=',
					annotations: {
						variantOf: '_augmented_assignment_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '|=',
					annotations: {
						variantOf: '_augmented_assignment_operator',
						definedBy: 'enrich'
					}
				}
			]
		},
		_assert_statement_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: ','
				},
				{
					type: 'FIELD',
					name: 'message',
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
		type_param: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'type_param_type_var',
					annotations: {
						variant: 'type_var',
						variantOf: 'type_param'
					}
				},
				{
					type: 'SYMBOL',
					name: 'type_param_type_var_tuple',
					annotations: {
						variant: 'type_var_tuple',
						variantOf: 'type_param'
					}
				},
				{
					type: 'SYMBOL',
					name: 'type_param_param_spec',
					annotations: {
						variant: 'param_spec',
						variantOf: 'type_param'
					}
				}
			]
		},
		_type_param_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: ':'
				},
				{
					type: 'SYMBOL',
					name: 'type'
				}
			]
		},
		type_params: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '['
				},
				{
					type: 'FIELD',
					name: 'items',
					content: {
						type: 'SYMBOL',
						name: 'type_params_items'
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
		type_params_items: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: 'type_param'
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
									type: 'SYMBOL',
									name: 'type_param'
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
		_tuple_pattern_elements: {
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
								name: 'pattern'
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
									type: 'SYMBOL',
									name: 'pattern'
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
								type: 'SYMBOL',
								name: 'pattern'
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
		case_pattern_list: {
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
								name: 'case_pattern'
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
									type: 'SYMBOL',
									name: 'case_pattern'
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
								type: 'SYMBOL',
								name: 'case_pattern'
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
		_tuple_elements: {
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
										name: 'expression'
									},
									{
										type: 'SYMBOL',
										name: 'yield'
									},
									{
										type: 'SYMBOL',
										name: 'list_splat'
									},
									{
										type: 'SYMBOL',
										name: 'parenthesized_list_splat'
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
											name: 'expression'
										},
										{
											type: 'SYMBOL',
											name: 'yield'
										},
										{
											type: 'SYMBOL',
											name: 'list_splat'
										},
										{
											type: 'SYMBOL',
											name: 'parenthesized_list_splat'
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
										name: 'expression'
									},
									{
										type: 'SYMBOL',
										name: 'yield'
									},
									{
										type: 'SYMBOL',
										name: 'list_splat'
									},
									{
										type: 'SYMBOL',
										name: 'parenthesized_list_splat'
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
		except_clause_exception_as: {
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
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_except_clause_exception_as_optional1'
						},
						{
							type: 'BLANK'
						}
					]
				}
			]
		},
		_except_clause_exception_as_optional1: {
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
						name: 'expression'
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		case_tuple_pattern: {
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
								name: 'list_pattern_case_patterns'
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
					value: ')'
				}
			]
		},
		case_list_pattern: {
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
							type: 'FIELD',
							name: 'elements',
							content: {
								type: 'SYMBOL',
								name: 'list_pattern_case_patterns'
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
					value: ']'
				}
			]
		},
		_print_arguments: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: 'expression'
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
									type: 'SYMBOL',
									name: 'expression'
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
		_print_chevron_arguments: {
			type: 'SEQ',
			members: [
				{
					type: 'REPEAT1',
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
									name: 'expression'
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
		print_statement_chevron: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: 'print'
					},
					{
						type: 'FIELD',
						name: 'chevron',
						content: {
							type: 'SYMBOL',
							name: 'chevron'
						},
						annotations: {
							fieldSource: 'override'
						}
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_print_chevron_arguments'
								},
								named: true,
								value: 'print_chevron_arguments'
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
		print_statement_plain: {
			type: 'PREC',
			content: {
				type: 'PREC_DYNAMIC',
				content: {
					type: 'SEQ',
					members: [
						{
							type: 'STRING',
							value: 'print'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'SYMBOL',
								name: '_print_arguments'
							},
							named: true,
							value: 'print_arguments'
						}
					]
				},
				value: -1
			},
			value: -3
		},
		_wildcard_pattern: {
			type: 'STRING',
			value: '_'
		},
		_kw_content: {
			type: 'BLANK'
		},
		_kw_target: {
			type: 'BLANK'
		},
		_kw_name: {
			type: 'BLANK'
		},
		_kw_expression: {
			type: 'BLANK'
		},
		_case_as_pattern: {
			type: 'BLANK'
		},
		comprehension_clauses: {
			type: 'FIELD',
			name: 'content',
			content: {
				type: 'REPEAT1',
				content: {
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'for_in_clause'
						},
						{
							type: 'SYMBOL',
							name: 'if_clause'
						}
					]
				}
			},
			annotations: {
				fieldSource: 'override'
			}
		},
		_kw_clauses: {
			type: 'BLANK'
		},
		integer_hex: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'integer_hex_long',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'long',
						variantOf: 'integer_hex'
					}
				},
				{
					type: 'SYMBOL',
					name: 'integer_hex_plain',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'plain',
						variantOf: 'integer_hex',
						default: true
					}
				}
			],
			annotations: {
				tokenForm: true
			}
		},
		integer_octal: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'integer_octal_long',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'long',
						variantOf: 'integer_octal'
					}
				},
				{
					type: 'SYMBOL',
					name: 'integer_octal_plain',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'plain',
						variantOf: 'integer_octal',
						default: true
					}
				}
			],
			annotations: {
				tokenForm: true
			}
		},
		integer_binary: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'integer_binary_long',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'long',
						variantOf: 'integer_binary'
					}
				},
				{
					type: 'SYMBOL',
					name: 'integer_binary_plain',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'plain',
						variantOf: 'integer_binary',
						default: true
					}
				}
			],
			annotations: {
				tokenForm: true
			}
		},
		integer_legacy_octal: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'integer_legacy_octal_long',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'long',
						variantOf: 'integer_legacy_octal'
					}
				},
				{
					type: 'SYMBOL',
					name: 'integer_legacy_octal_plain',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'plain',
						variantOf: 'integer_legacy_octal',
						default: true
					}
				}
			],
			annotations: {
				tokenForm: true
			}
		},
		integer_decimal: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'integer_decimal_long',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'long',
						variantOf: 'integer_decimal'
					}
				},
				{
					type: 'SYMBOL',
					name: 'integer_decimal_imaginary',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'imaginary',
						variantOf: 'integer_decimal'
					}
				},
				{
					type: 'SYMBOL',
					name: 'integer_decimal_plain',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'plain',
						variantOf: 'integer_decimal',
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
		integer_hex_long: {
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
						type: 'REPEAT1',
						content: {
							type: 'PATTERN',
							value: '_?[A-Fa-f0-9]+'
						}
					},
					{
						type: 'FIELD',
						name: 'marker',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'STRING',
									value: 'L'
								},
								{
									type: 'STRING',
									value: 'l'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		integer_hex_plain: {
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
						type: 'REPEAT1',
						content: {
							type: 'PATTERN',
							value: '_?[A-Fa-f0-9]+'
						}
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		integer_octal_long: {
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
						type: 'REPEAT1',
						content: {
							type: 'PATTERN',
							value: '_?[0-7]+'
						}
					},
					{
						type: 'FIELD',
						name: 'marker',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'STRING',
									value: 'L'
								},
								{
									type: 'STRING',
									value: 'l'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		integer_octal_plain: {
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
						type: 'REPEAT1',
						content: {
							type: 'PATTERN',
							value: '_?[0-7]+'
						}
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		integer_binary_long: {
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
						type: 'REPEAT1',
						content: {
							type: 'PATTERN',
							value: '_?[0-1]+'
						}
					},
					{
						type: 'FIELD',
						name: 'marker',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'STRING',
									value: 'L'
								},
								{
									type: 'STRING',
									value: 'l'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		integer_binary_plain: {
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
						type: 'REPEAT1',
						content: {
							type: 'PATTERN',
							value: '_?[0-1]+'
						}
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		integer_legacy_octal_long: {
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
					},
					{
						type: 'FIELD',
						name: 'marker',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'STRING',
									value: 'L'
								},
								{
									type: 'STRING',
									value: 'l'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		integer_legacy_octal_plain: {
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
		integer_decimal_long: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'REPEAT1',
						content: {
							type: 'PATTERN',
							value: '[0-9]+_?'
						}
					},
					{
						type: 'FIELD',
						name: 'marker',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'STRING',
									value: 'L'
								},
								{
									type: 'STRING',
									value: 'l'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		integer_decimal_imaginary: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'REPEAT1',
						content: {
							type: 'PATTERN',
							value: '[0-9]+_?'
						}
					},
					{
						type: 'PATTERN',
						value: '[jJ]'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		integer_decimal_plain: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'REPEAT1',
						content: {
							type: 'PATTERN',
							value: '[0-9]+_?'
						}
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		float_point: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'integer',
								content: {
									type: 'REPEAT1',
									content: {
										type: 'PATTERN',
										value: '[0-9]+_?'
									}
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
											type: 'REPEAT1',
											content: {
												type: 'PATTERN',
												value: '[0-9]+_?'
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
								type: 'CHOICE',
								members: [
									{
										type: 'SEQ',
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
													}
												]
											},
											{
												type: 'FIELD',
												name: 'exponent',
												content: {
													type: 'REPEAT1',
													content: {
														type: 'PATTERN',
														value: '[0-9]+_?'
													}
												},
												annotations: {
													fieldSource: 'override'
												}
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
					{
						type: 'FIELD',
						name: 'imaginary',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'PATTERN',
									value: '[jJ]'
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
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		float_leading_point: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'integer',
								content: {
									type: 'CHOICE',
									members: [
										{
											type: 'REPEAT1',
											content: {
												type: 'PATTERN',
												value: '[0-9]+_?'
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
								value: '.'
							},
							{
								type: 'FIELD',
								name: 'fraction',
								content: {
									type: 'REPEAT1',
									content: {
										type: 'PATTERN',
										value: '[0-9]+_?'
									}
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
													}
												]
											},
											{
												type: 'FIELD',
												name: 'exponent',
												content: {
													type: 'REPEAT1',
													content: {
														type: 'PATTERN',
														value: '[0-9]+_?'
													}
												},
												annotations: {
													fieldSource: 'override'
												}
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
					{
						type: 'FIELD',
						name: 'imaginary',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'PATTERN',
									value: '[jJ]'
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
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		float_scientific: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'integer',
								content: {
									type: 'REPEAT1',
									content: {
										type: 'PATTERN',
										value: '[0-9]+_?'
									}
								},
								annotations: {
									fieldSource: 'override'
								}
							},
							{
								type: 'SEQ',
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
											}
										]
									},
									{
										type: 'FIELD',
										name: 'exponent',
										content: {
											type: 'REPEAT1',
											content: {
												type: 'PATTERN',
												value: '[0-9]+_?'
											}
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
						type: 'FIELD',
						name: 'imaginary',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'PATTERN',
									value: '[jJ]'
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
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		_kw_integer: {
			type: 'BLANK'
		},
		_kw_fraction: {
			type: 'BLANK'
		},
		_kw_exponent: {
			type: 'BLANK'
		},
		_kw_imaginary: {
			type: 'BLANK'
		},
		escape_sequence_unicode_fixed: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'PREC',
				content: {
					type: 'SEQ',
					members: [
						{
							type: 'STRING',
							value: '\\'
						},
						{
							type: 'PATTERN',
							value: 'u[a-fA-F\\d]{4}'
						}
					]
				},
				value: 1
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		escape_sequence_unicode_wide: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'PREC',
				content: {
					type: 'SEQ',
					members: [
						{
							type: 'STRING',
							value: '\\'
						},
						{
							type: 'PATTERN',
							value: 'U[a-fA-F\\d]{8}'
						}
					]
				},
				value: 1
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		escape_sequence_hex: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'PREC',
				content: {
					type: 'SEQ',
					members: [
						{
							type: 'STRING',
							value: '\\'
						},
						{
							type: 'PATTERN',
							value: 'x[a-fA-F\\d]{2}'
						}
					]
				},
				value: 1
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		escape_sequence_octal: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'PREC',
				content: {
					type: 'SEQ',
					members: [
						{
							type: 'STRING',
							value: '\\'
						},
						{
							type: 'PATTERN',
							value: '\\d{1,3}'
						}
					]
				},
				value: 1
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		escape_sequence_line_break: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'PREC',
				content: {
					type: 'SEQ',
					members: [
						{
							type: 'STRING',
							value: '\\'
						},
						{
							type: 'PATTERN',
							value: '\\r?\\n'
						}
					]
				},
				value: 1
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		escape_sequence_simple: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'PREC',
				content: {
					type: 'SEQ',
					members: [
						{
							type: 'STRING',
							value: '\\'
						},
						{
							type: 'PATTERN',
							value: '[\'"abfrntv\\\\]'
						}
					]
				},
				value: 1
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		escape_sequence_named: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'PREC',
				content: {
					type: 'SEQ',
					members: [
						{
							type: 'STRING',
							value: '\\'
						},
						{
							type: 'PATTERN',
							value: 'N\\{[^}]+\\}'
						}
					]
				},
				value: 1
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		line_continuation_newline: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '\\'
					},
					{
						type: 'SEQ',
						members: [
							{
								type: 'CHOICE',
								members: [
									{
										type: 'STRING',
										value: '\r'
									},
									{
										type: 'BLANK'
									}
								]
							},
							{
								type: 'STRING',
								value: '\n'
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
		line_continuation_nul: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '\\'
					},
					{
						type: 'STRING',
						value: '\u0000'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		_parameters_elements: {
			type: 'BLANK'
		},
		_kw_elements: {
			type: 'BLANK'
		},
		_kw_arguments: {
			type: 'BLANK'
		},
		_kw_left: {
			type: 'BLANK'
		},
		_kw_comparators: {
			type: 'BLANK'
		},
		_kw_sign: {
			type: 'STRING',
			value: '-'
		},
		_kw_real: {
			type: 'BLANK'
		},
		_kw_operator: {
			type: 'BLANK'
		},
		_kw_body: {
			type: 'BLANK'
		},
		_kw_condition: {
			type: 'BLANK'
		},
		_kw_alternative: {
			type: 'BLANK'
		},
		simple_pattern_negative: {
			type: 'PREC',
			content: {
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
									name: 'integer'
								},
								{
									type: 'SYMBOL',
									name: 'float'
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
			value: 1
		},
		_kw_base_type: {
			type: 'BLANK'
		},
		_kw_constraint: {
			type: 'BLANK'
		},
		_kw_newline: {
			type: 'BLANK'
		},
		_kw_group: {
			type: 'BLANK'
		},
		except_clause_exception_list: {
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
								name: 'value',
								content: {
									type: 'SYMBOL',
									name: 'expression'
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
		except_clause_bare: {
			type: 'BLANK'
		},
		except_clause_exception: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'except_clause_exception_as',
					annotations: {
						variant: 'as',
						variantOf: 'except_clause_exception'
					}
				},
				{
					type: 'SYMBOL',
					name: 'except_clause_exception_list',
					annotations: {
						variant: 'list',
						variantOf: 'except_clause_exception'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_kw_exception: {
			type: 'BLANK'
		},
		_kw_in_clause: {
			type: 'BLANK'
		},
		_kw_trailing_comma: {
			type: 'STRING',
			value: ','
		},
		_parenthesized_import_list: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_import_list'
					},
					named: true,
					value: 'import_list',
					annotations: {
						aliasSource: 'visible-group'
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
		_kw_debug: {
			type: 'STRING',
			value: '='
		},
		_kw_value: {
			type: 'BLANK'
		},
		_kw_start: {
			type: 'BLANK'
		},
		_kw_stop: {
			type: 'BLANK'
		},
		_kw_step: {
			type: 'BLANK'
		},
		splat_pattern_list: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '*',
						annotations: {
							variantOf: 'splat_pattern',
							definedBy: 'enrich'
						}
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
									type: 'STRING',
									value: '_'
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
			value: 1
		},
		splat_pattern_dictionary: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '**',
						annotations: {
							variantOf: 'splat_pattern',
							definedBy: 'enrich'
						}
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
									type: 'STRING',
									value: '_'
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
			value: 1
		},
		_kw_except_clauses: {
			type: 'BLANK'
		},
		_kw_right: {
			type: 'BLANK'
		},
		_kw_level: {
			type: 'BLANK'
		},
		_kw_names: {
			type: 'BLANK'
		},
		assignment_eq: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'left',
					content: {
						type: 'SYMBOL',
						name: '_left_hand_side'
					}
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'STRING',
							value: '='
						},
						{
							type: 'FIELD',
							name: 'right',
							content: {
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: '_right_hand_side'
									},
									{
										type: 'SYMBOL',
										name: 'assignment'
									}
								]
							},
							annotations: {
								fieldSource: 'override'
							}
						}
					],
					annotations: {
						variantOf: 'assignment',
						definedBy: 'enrich'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		assignment_type: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'left',
					content: {
						type: 'SYMBOL',
						name: '_left_hand_side'
					}
				},
				{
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
							}
						}
					],
					annotations: {
						variantOf: 'assignment',
						definedBy: 'enrich'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		assignment_typed: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'left',
					content: {
						type: 'SYMBOL',
						name: '_left_hand_side'
					}
				},
				{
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
								name: '_right_hand_side'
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
		expression_statement_tuple: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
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
								name: 'item',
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
		with_clause_bare: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: 'with_item'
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
									name: 'with_item'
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
		with_clause_paren: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'FIELD',
					name: 'with_items',
					content: {
						type: 'SYMBOL',
						name: 'with_clause_with_items',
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
					value: ')'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		suite_inline: {
			type: 'SYMBOL',
			name: '_simple_statements',
			annotations: {
				hoisted: true
			}
		},
		suite_block: {
			type: 'SEQ',
			members: [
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
					type: 'SYMBOL',
					name: 'block'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		suite_empty: {
			type: 'ALIAS',
			content: {
				type: 'SYMBOL',
				name: '_newline',
				annotations: {
					hoisted: true
				}
			},
			named: true,
			value: 'newline'
		},
		_comparison_operator_comparator: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'operators',
					content: {
						type: 'CHOICE',
						members: [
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
								value: '=='
							},
							{
								type: 'STRING',
								value: '!='
							},
							{
								type: 'STRING',
								value: '>='
							},
							{
								type: 'STRING',
								value: '>'
							},
							{
								type: 'STRING',
								value: '<>'
							},
							{
								type: 'STRING',
								value: 'in'
							},
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_not_in'
								},
								named: false,
								value: 'not in'
							},
							{
								type: 'STRING',
								value: 'is'
							},
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_is_not'
								},
								named: false,
								value: 'is not'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'SYMBOL',
					name: 'primary_expression'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_yield_from_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'from'
				},
				{
					type: 'SYMBOL',
					name: 'expression'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		type_param_type_var: {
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
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_type_param_optional1'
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
		type_param_type_var_tuple: {
			type: 'SEQ',
			members: [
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
		type_param_param_spec: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '**'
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
				}
			]
		}
	}
} as const;

export type PythonEnrichedShape = typeof pythonEnrichedShape;
