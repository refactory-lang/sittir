export const scmEnrichedShape = {
	name: 'scm',
	rules: {
		program: {
			type: 'FIELD',
			name: 'definitions',
			content: {
				type: 'REPEAT',
				content: {
					type: 'SYMBOL',
					name: 'definition'
				}
			},
			annotations: {
				fieldSource: 'enriched'
			}
		},
		definition: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'named_node',
					annotations: {
						variant: 'named_node',
						variantOf: 'definition',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'anonymous_node',
					annotations: {
						variant: 'anonymous_node',
						variantOf: 'definition',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'missing_node',
					annotations: {
						variant: 'missing_node',
						variantOf: 'definition',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'grouping',
					annotations: {
						variant: 'grouping',
						variantOf: 'definition',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'predicate',
					annotations: {
						variant: 'predicate',
						variantOf: 'definition',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'list',
					annotations: {
						variant: 'list',
						variantOf: 'definition',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'field_definition',
					annotations: {
						variant: 'field',
						variantOf: 'definition',
						definedBy: 'enrich'
					}
				}
			]
		},
		_group_expression: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'definition',
					annotations: {
						variant: 'definition',
						variantOf: '_group_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SYMBOL',
						name: 'group_expression_arm',
						annotations: {
							symbolSource: 'group-lift',
							variant: 'arm',
							variantOf: '_group_expression',
							definedBy: 'enrich'
						}
					},
					value: 1
				}
			]
		},
		_named_node_expression: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'definition',
					annotations: {
						variant: 'definition',
						variantOf: '_named_node_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'negated_field',
					annotations: {
						variant: 'negated_field',
						variantOf: '_named_node_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SYMBOL',
						name: 'named_node_expression_arm',
						annotations: {
							symbolSource: 'group-lift',
							variant: 'arm',
							variantOf: '_named_node_expression',
							definedBy: 'enrich'
						}
					},
					value: 1
				}
			]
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
						type: 'PATTERN',
						value: '.'
					}
				]
			}
		},
		quantifier: {
			type: 'CHOICE',
			members: [
				{
					type: 'STRING',
					value: '*',
					annotations: {
						variantOf: 'quantifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '+',
					annotations: {
						variantOf: 'quantifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '?',
					annotations: {
						variantOf: 'quantifier',
						definedBy: 'enrich'
					}
				}
			]
		},
		identifier: {
			type: 'PATTERN',
			value: '[a-zA-Z0-9\\-_][a-zA-Z0-9.\\-_]*'
		},
		_immediate_identifier: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'PATTERN',
				value: '[a-zA-Z0-9\\-_][a-zA-Z0-9.\\-_]*'
			}
		},
		_node_identifier: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'identifier',
					annotations: {
						variant: 'identifier',
						variantOf: '_node_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'PREC',
					content: {
						type: 'STRING',
						value: '_',
						annotations: {
							variantOf: '_node_identifier',
							definedBy: 'enrich'
						}
					},
					value: 1
				}
			]
		},
		capture: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '@'
				},
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_immediate_identifier'
						},
						named: true,
						value: 'identifier'
					}
				}
			]
		},
		string: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '"'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'string_content',
							content: {
								type: 'SYMBOL',
								name: 'string_content'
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
					type: 'IMMEDIATE_TOKEN',
					content: {
						type: 'STRING',
						value: '"'
					}
				}
			]
		},
		_immediate_string: {
			type: 'SEQ',
			members: [
				{
					type: 'IMMEDIATE_TOKEN',
					content: {
						type: 'STRING',
						value: '"'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'string_content'
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'IMMEDIATE_TOKEN',
					content: {
						type: 'STRING',
						value: '"'
					}
				}
			]
		},
		string_content: {
			type: 'REPEAT1',
			content: {
				type: 'CHOICE',
				members: [
					{
						type: 'SYMBOL',
						name: 'string_content_text',
						annotations: {
							variantOf: 'string_content',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'escape_sequence',
						annotations: {
							variant: 'escape_sequence',
							variantOf: 'string_content',
							definedBy: 'enrich'
						}
					}
				]
			}
		},
		string_content_text: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'PREC',
				content: {
					type: 'PATTERN',
					value: '[^"\\\\\\n]+'
				},
				value: 2
			}
		},
		parameters: {
			type: 'FIELD',
			name: 'elements',
			content: {
				type: 'REPEAT1',
				content: {
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'capture'
						},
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
			annotations: {
				fieldSource: 'enriched'
			}
		},
		comment: {
			type: 'TOKEN',
			content: {
				type: 'PREC',
				content: {
					type: 'SEQ',
					members: [
						{
							type: 'STRING',
							value: ';'
						},
						{
							type: 'PATTERN',
							value: '.*'
						}
					]
				},
				value: 1
			}
		},
		list: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '['
				},
				{
					type: 'FIELD',
					name: 'definitions',
					content: {
						type: 'REPEAT1',
						content: {
							type: 'SYMBOL',
							name: 'definition'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'STRING',
					value: ']'
				},
				{
					type: 'FIELD',
					name: 'elements',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_list_element',
							annotations: {
								symbolSource: 'group-lift'
							}
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		grouping: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'REPEAT1',
					content: {
						type: 'SYMBOL',
						name: 'grouping_group',
						annotations: {
							symbolSource: 'group-lift'
						}
					}
				},
				{
					type: 'STRING',
					value: ')'
				},
				{
					type: 'FIELD',
					name: 'elements',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_list_element',
							annotations: {
								symbolSource: 'group-lift'
							}
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		missing_node: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'STRING',
					value: 'MISSING'
				},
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
										name: 'identifier'
									},
									{
										type: 'SYMBOL',
										name: 'string'
									}
								]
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
					type: 'FIELD',
					name: 'elements',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_list_element',
							annotations: {
								symbolSource: 'group-lift'
							}
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		anonymous_node: {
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
								type: 'STRING',
								value: '_'
							}
						]
					}
				},
				{
					type: 'FIELD',
					name: 'elements',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_list_element',
							annotations: {
								symbolSource: 'group-lift'
							}
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		named_node: {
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
							name: 'name',
							content: {
								type: 'SYMBOL',
								name: '_node_identifier'
							},
							annotations: {
								variantOf: 'named_node',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'named_node_arm',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm',
								variantOf: 'named_node',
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
							name: 'named_node_group',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'group',
								variantOf: 'named_node',
								definedBy: 'enrich'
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
					type: 'FIELD',
					name: 'elements',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_list_element',
							annotations: {
								symbolSource: 'group-lift'
							}
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		_field_name: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: 'identifier'
				},
				{
					type: 'STRING',
					value: ':'
				}
			]
		},
		field_definition: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: '_field_name'
					}
				},
				{
					type: 'FIELD',
					name: 'definition',
					content: {
						type: 'SYMBOL',
						name: 'definition'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		negated_field: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '!'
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
		predicate: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'CHOICE',
								members: [
									{
										type: 'STRING',
										value: '#'
									},
									{
										type: 'STRING',
										value: '.'
									}
								]
							},
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_immediate_identifier'
								},
								named: true,
								value: 'identifier'
							},
							{
								type: 'FIELD',
								name: 'type',
								content: {
									type: 'SYMBOL',
									name: 'predicate_type'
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
							name: 'parameters',
							content: {
								type: 'SYMBOL',
								name: 'parameters'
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
		predicate_type: {
			type: 'CHOICE',
			members: [
				{
					type: 'IMMEDIATE_TOKEN',
					content: {
						type: 'STRING',
						value: '?'
					},
					annotations: {
						variantOf: 'predicate_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'IMMEDIATE_TOKEN',
					content: {
						type: 'STRING',
						value: '!'
					},
					annotations: {
						variantOf: 'predicate_type',
						definedBy: 'enrich'
					}
				}
			]
		},
		list_element_quantifier: {
			type: 'FIELD',
			name: 'quantifier',
			content: {
				type: 'SYMBOL',
				name: 'quantifier'
			},
			annotations: {
				hoisted: true
			}
		},
		_list_element: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'capture',
					annotations: {
						variant: 'capture',
						variantOf: '_list_element',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'list_element_quantifier',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'quantifier',
						variantOf: '_list_element',
						definedBy: 'enrich'
					}
				}
			]
		},
		group_expression_arm: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'SYMBOL',
						name: '_group_expression'
					},
					{
						type: 'STRING',
						value: '.'
					},
					{
						type: 'SYMBOL',
						name: '_group_expression'
					}
				]
			},
			value: 1,
			annotations: {
				hoisted: true
			}
		},
		named_node_expression_arm: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'SYMBOL',
						name: '_named_node_expression'
					},
					{
						type: 'STRING',
						value: '.'
					},
					{
						type: 'SYMBOL',
						name: '_named_node_expression'
					}
				]
			},
			value: 1,
			annotations: {
				hoisted: true
			}
		},
		grouping_group: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: '_group_expression'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: '.'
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
		named_node_arm: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'supertype',
					content: {
						type: 'SYMBOL',
						name: 'identifier'
					}
				},
				{
					type: 'IMMEDIATE_TOKEN',
					content: {
						type: 'STRING',
						value: '/'
					}
				},
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_immediate_identifier'
								},
								named: true,
								value: 'identifier'
							},
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_immediate_string'
								},
								named: true,
								value: 'immediate_string'
							}
						]
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		named_node_group: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: '.'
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
							name: 'named_node_expressions',
							content: {
								type: 'REPEAT1',
								content: {
									type: 'SYMBOL',
									name: '_named_node_expression'
								}
							},
							annotations: {
								fieldSource: 'enriched',
								variantOf: 'named_node_group',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SEQ',
							members: [
								{
									type: 'FIELD',
									name: 'named_node_expressions',
									content: {
										type: 'REPEAT',
										content: {
											type: 'SYMBOL',
											name: '_named_node_expression'
										}
									},
									annotations: {
										fieldSource: 'enriched'
									}
								},
								{
									type: 'SEQ',
									members: [
										{
											type: 'SYMBOL',
											name: '_named_node_expression'
										},
										{
											type: 'STRING',
											value: '.'
										}
									]
								}
							],
							annotations: {
								variantOf: 'named_node_group',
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

export type ScmEnrichedShape = typeof scmEnrichedShape;
