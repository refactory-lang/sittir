export const javaEnrichedShape = {
	name: 'java',
	rules: {
		program: {
			type: 'FIELD',
			name: 'toplevel_statements',
			content: {
				type: 'REPEAT',
				content: {
					type: 'SYMBOL',
					name: '_toplevel_statement'
				}
			},
			annotations: {
				fieldSource: 'enriched'
			}
		},
		_toplevel_statement: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'statement',
					annotations: {
						variant: 'statement',
						variantOf: '_toplevel_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'method_declaration',
					annotations: {
						variant: 'method',
						variantOf: '_toplevel_statement',
						definedBy: 'enrich'
					}
				}
			]
		},
		_literal: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'decimal_integer_literal',
					annotations: {
						variant: 'decimal_integer',
						variantOf: '_literal',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'hex_integer_literal',
					annotations: {
						variant: 'hex_integer',
						variantOf: '_literal',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'octal_integer_literal',
					annotations: {
						variant: 'octal_integer',
						variantOf: '_literal',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'binary_integer_literal',
					annotations: {
						variant: 'binary_integer',
						variantOf: '_literal',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'decimal_floating_point_literal',
					annotations: {
						variant: 'decimal_floating_point',
						variantOf: '_literal',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'hex_floating_point_literal',
					annotations: {
						variant: 'hex_floating_point',
						variantOf: '_literal',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'true',
					annotations: {
						variant: 'true',
						variantOf: '_literal',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'false',
					annotations: {
						variant: 'false',
						variantOf: '_literal',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'character_literal',
					annotations: {
						variant: 'character',
						variantOf: '_literal',
						definedBy: 'enrich'
					}
				},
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
					name: 'null_literal',
					annotations: {
						variant: 'null',
						variantOf: '_literal',
						definedBy: 'enrich'
					}
				}
			]
		},
		decimal_integer_literal: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'decimal_integer_literal_arm1',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm1',
						variantOf: 'decimal_integer_literal'
					}
				},
				{
					type: 'SYMBOL',
					name: 'decimal_integer_literal_arm2',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm2',
						variantOf: 'decimal_integer_literal',
						default: true
					}
				}
			]
		},
		hex_integer_literal: {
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
						type: 'TOKEN',
						content: {
							type: 'SEQ',
							members: [
								{
									type: 'PATTERN',
									value: '[A-Fa-f0-9]+'
								},
								{
									type: 'REPEAT',
									content: {
										type: 'SEQ',
										members: [
											{
												type: 'STRING',
												value: '_'
											},
											{
												type: 'PATTERN',
												value: '[A-Fa-f0-9]+'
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
								type: 'CHOICE',
								members: [
									{
										type: 'STRING',
										value: 'l'
									},
									{
										type: 'STRING',
										value: 'L'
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
		},
		octal_integer_literal: {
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
							},
							{
								type: 'STRING',
								value: '0'
							}
						]
					},
					{
						type: 'SEQ',
						members: [
							{
								type: 'PATTERN',
								value: '[0-7]+'
							},
							{
								type: 'REPEAT',
								content: {
									type: 'SEQ',
									members: [
										{
											type: 'STRING',
											value: '_'
										},
										{
											type: 'PATTERN',
											value: '[0-7]+'
										}
									]
								}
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
										value: 'l'
									},
									{
										type: 'STRING',
										value: 'L'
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
		},
		binary_integer_literal: {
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
						type: 'SEQ',
						members: [
							{
								type: 'PATTERN',
								value: '[01]+'
							},
							{
								type: 'REPEAT',
								content: {
									type: 'SEQ',
									members: [
										{
											type: 'STRING',
											value: '_'
										},
										{
											type: 'PATTERN',
											value: '[01]+'
										}
									]
								}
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
										value: 'l'
									},
									{
										type: 'STRING',
										value: 'L'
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
		},
		decimal_floating_point_literal: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'decimal_floating_point_literal_arm1',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm1',
						variantOf: 'decimal_floating_point_literal'
					}
				},
				{
					type: 'SYMBOL',
					name: 'decimal_floating_point_literal_arm2',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm2',
						variantOf: 'decimal_floating_point_literal',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'decimal_floating_point_literal_arm3',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm3',
						variantOf: 'decimal_floating_point_literal'
					}
				},
				{
					type: 'SYMBOL',
					name: 'decimal_floating_point_literal_arm4',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm4',
						variantOf: 'decimal_floating_point_literal'
					}
				}
			]
		},
		hex_floating_point_literal: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'hex_floating_point_literal_arm1',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm1',
						variantOf: 'hex_floating_point_literal',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'hex_floating_point_literal_arm2',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm2',
						variantOf: 'hex_floating_point_literal'
					}
				}
			]
		},
		true: {
			type: 'STRING',
			value: 'true'
		},
		false: {
			type: 'STRING',
			value: 'false'
		},
		character_literal: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: "'"
					},
					{
						type: 'REPEAT1',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'PATTERN',
									value: "[^\\\\'\\n]"
								},
								{
									type: 'PATTERN',
									value: '\\\\.'
								},
								{
									type: 'PATTERN',
									value: '\\\\\\n'
								}
							]
						}
					},
					{
						type: 'STRING',
						value: "'"
					}
				]
			}
		},
		string_literal: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'string_literal_line',
					annotations: {
						variant: 'line',
						variantOf: 'string_literal',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'string_literal_text_block',
					annotations: {
						variant: 'text_block',
						variantOf: 'string_literal'
					}
				}
			]
		},
		_string_literal: {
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
									name: 'string_fragment'
								},
								{
									type: 'SYMBOL',
									name: 'escape_sequence'
								},
								{
									type: 'SYMBOL',
									name: 'string_interpolation'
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
			]
		},
		_multiline_string_literal: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '"""'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'white_space',
							content: {
								type: 'SYMBOL',
								name: 'text_block_white_space'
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
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_line_terminator'
					},
					named: false,
					value: '\n'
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
										name: '_multiline_string_fragment'
									},
									named: true,
									value: 'multiline_string_fragment'
								},
								{
									type: 'ALIAS',
									content: {
										type: 'SYMBOL',
										name: '_escape_sequence'
									},
									named: true,
									value: 'multiline_string_literal_arm1',
									annotations: {
										aliasSource: 'visible-group'
									}
								},
								{
									type: 'SYMBOL',
									name: 'string_interpolation'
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
					value: '"""'
				}
			]
		},
		string_fragment: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'PREC',
				content: {
					type: 'PATTERN',
					value: '[^"\\\\]+'
				},
				value: 1
			}
		},
		_multiline_string_fragment: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'multiline_string_fragment_text1',
					annotations: {
						variantOf: '_multiline_string_fragment',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'multiline_string_fragment_text2',
					annotations: {
						variantOf: '_multiline_string_fragment',
						definedBy: 'enrich'
					}
				}
			]
		},
		multiline_string_fragment_text1: {
			type: 'PATTERN',
			value: '[^"\\\\]+'
		},
		multiline_string_fragment_text2: {
			type: 'PATTERN',
			value: '"([^"\\\\]|\\\\")*'
		},
		string_interpolation: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '\\{'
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
					value: '}'
				}
			]
		},
		_escape_sequence: {
			type: 'CHOICE',
			members: [
				{
					type: 'PREC',
					content: {
						type: 'SYMBOL',
						name: 'escape_sequence_text',
						annotations: {
							variantOf: '_escape_sequence',
							definedBy: 'enrich'
						}
					},
					value: 2
				},
				{
					type: 'PREC',
					content: {
						type: 'SYMBOL',
						name: 'escape_sequence',
						annotations: {
							variant: 'escape_sequence',
							variantOf: '_escape_sequence',
							definedBy: 'enrich'
						}
					},
					value: 1
				}
			]
		},
		escape_sequence_text: {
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
						value: '[^bfnrts\'\\"\\\\]'
					}
				]
			}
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
				},
				{
					type: 'SYMBOL',
					name: 'escape_sequence_arm5',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm5',
						variantOf: 'escape_sequence'
					}
				}
			]
		},
		null_literal: {
			type: 'STRING',
			value: 'null'
		},
		expression: {
			type: 'CHOICE',
			members: [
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
					name: 'binary_expression',
					annotations: {
						variant: 'binary',
						variantOf: 'expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'instanceof_expression',
					annotations: {
						variant: 'instanceof',
						variantOf: 'expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'lambda_expression',
					annotations: {
						variant: 'lambda',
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
					name: 'primary_expression',
					annotations: {
						variant: 'primary',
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
					name: 'cast_expression',
					annotations: {
						variant: 'cast',
						variantOf: 'expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'switch_expression',
					annotations: {
						variant: 'switch',
						variantOf: 'expression',
						definedBy: 'enrich'
					}
				}
			]
		},
		cast_expression: {
			type: 'PREC',
			content: {
				type: 'CHOICE',
				members: [
					{
						type: 'SYMBOL',
						name: 'cast_expression_arm',
						annotations: {
							symbolSource: 'group-lift',
							variant: 'arm',
							variantOf: 'cast_expression',
							definedBy: 'enrich'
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
										type: 'REPEAT',
										content: {
											type: 'SEQ',
											members: [
												{
													type: 'STRING',
													value: '&'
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
										}
									}
								]
							},
							{
								type: 'STRING',
								value: ')'
							},
							{
								type: 'FIELD',
								name: 'value',
								content: {
									type: 'CHOICE',
									members: [
										{
											type: 'SYMBOL',
											name: 'primary_expression'
										},
										{
											type: 'SYMBOL',
											name: 'lambda_expression'
										}
									]
								}
							}
						],
						annotations: {
							variantOf: 'cast_expression',
							definedBy: 'enrich'
						}
					}
				]
			},
			value: 14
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
									name: 'identifier'
								},
								{
									type: 'SYMBOL',
									name: '_reserved_identifier'
								},
								{
									type: 'SYMBOL',
									name: 'field_access'
								},
								{
									type: 'SYMBOL',
									name: 'array_access'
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
									value: '='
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
									value: '%='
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
									value: '>>>='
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
			value: 1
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
					value: 10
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
					value: 10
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
					value: 10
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
					value: 10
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
					value: 12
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
					value: 12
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
					value: 13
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
					value: 13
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
					value: 13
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
					value: 11
				}
			]
		},
		instanceof_expression: {
			type: 'PREC',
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
						type: 'STRING',
						value: 'instanceof'
					},
					{
						type: 'FIELD',
						name: 'right',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: '_type'
								},
								{
									type: 'SYMBOL',
									name: 'type_pattern'
								},
								{
									type: 'SYMBOL',
									name: 'record_pattern'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				]
			},
			value: 10
		},
		lambda_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'parameters',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'identifier'
							},
							{
								type: 'SYMBOL',
								name: 'formal_parameters'
							},
							{
								type: 'SYMBOL',
								name: 'inferred_parameters'
							},
							{
								type: 'SYMBOL',
								name: '_reserved_identifier'
							}
						]
					}
				},
				{
					type: 'STRING',
					value: '->'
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
								name: 'block'
							}
						]
					}
				}
			]
		},
		inferred_parameters: {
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
							name: 'element',
							content: {
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: 'identifier'
									},
									{
										type: 'SYMBOL',
										name: '_reserved_identifier'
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
													name: 'identifier'
												},
												{
													type: 'SYMBOL',
													name: '_reserved_identifier'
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
				},
				{
					type: 'STRING',
					value: ')'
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
						type: 'STRING',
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
			value: 3
		},
		unary_expression: {
			type: 'CHOICE',
			members: [
				{
					type: 'PREC_LEFT',
					content: {
						type: 'SEQ',
						members: [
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
								name: 'operand',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							}
						],
						annotations: {
							variantOf: 'unary_expression',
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
								name: 'operator',
								content: {
									type: 'STRING',
									value: '-'
								}
							},
							{
								type: 'FIELD',
								name: 'operand',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							}
						],
						annotations: {
							variantOf: 'unary_expression',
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
								name: 'operator',
								content: {
									type: 'STRING',
									value: '!'
								}
							},
							{
								type: 'FIELD',
								name: 'operand',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							}
						],
						annotations: {
							variantOf: 'unary_expression',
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
								name: 'operator',
								content: {
									type: 'STRING',
									value: '~'
								}
							},
							{
								type: 'FIELD',
								name: 'operand',
								content: {
									type: 'SYMBOL',
									name: 'expression'
								}
							}
						],
						annotations: {
							variantOf: 'unary_expression',
							definedBy: 'enrich'
						}
					},
					value: 15
				}
			]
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
							variant: 'postfix',
							variantOf: 'update_expression',
							default: true
						}
					},
					{
						type: 'SYMBOL',
						name: 'update_expression_prefix',
						annotations: {
							variant: 'prefix',
							variantOf: 'update_expression'
						}
					}
				]
			},
			value: 15
		},
		primary_expression: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: '_literal',
					annotations: {
						variant: 'literal',
						variantOf: 'primary_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'class_literal',
					annotations: {
						variant: 'class',
						variantOf: 'primary_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'CHOICE',
					members: [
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
							name: 'qualified_this',
							annotations: {
								variant: 'qualified_this',
								variantOf: 'primary_expression',
								definedBy: 'enrich'
							}
						}
					]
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
					name: '_reserved_identifier',
					annotations: {
						variant: 'reserved_identifier',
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
					name: 'object_creation_expression',
					annotations: {
						variant: 'object_creation',
						variantOf: 'primary_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'field_access',
					annotations: {
						variant: 'field_access',
						variantOf: 'primary_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'array_access',
					annotations: {
						variant: 'array_access',
						variantOf: 'primary_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'method_invocation',
					annotations: {
						variant: 'method_invocation',
						variantOf: 'primary_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'method_reference',
					annotations: {
						variant: 'method_reference',
						variantOf: 'primary_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'array_creation_expression',
					annotations: {
						variant: 'array_creation',
						variantOf: 'primary_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'template_expression',
					annotations: {
						variant: 'template',
						variantOf: 'primary_expression',
						definedBy: 'enrich'
					}
				}
			]
		},
		array_creation_expression: {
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
						name: 'annotations',
						content: {
							type: 'REPEAT',
							content: {
								type: 'SYMBOL',
								name: '_annotation'
							}
						},
						annotations: {
							fieldSource: 'enriched'
						}
					},
					{
						type: 'FIELD',
						name: 'type',
						content: {
							type: 'SYMBOL',
							name: '_simple_type'
						}
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'array_creation_expression_arm1',
								annotations: {
									symbolSource: 'group-lift',
									variant: 'arm1',
									variantOf: 'array_creation_expression',
									definedBy: 'enrich'
								}
							},
							{
								type: 'SYMBOL',
								name: 'array_creation_expression_arm2',
								annotations: {
									symbolSource: 'group-lift',
									variant: 'arm2',
									variantOf: 'array_creation_expression',
									definedBy: 'enrich'
								}
							}
						]
					}
				]
			},
			value: 0
		},
		dimensions_expr: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'annotations',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_annotation'
						}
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
						name: 'expression'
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
		class_literal: {
			type: 'PREC_DYNAMIC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_unannotated_type',
								annotations: {
									variant: 'unannotated_type',
									variantOf: 'class_literal',
									definedBy: 'enrich'
								}
							},
							{
								type: 'SYMBOL',
								name: 'void_type',
								annotations: {
									variant: 'void_type',
									variantOf: 'class_literal',
									definedBy: 'enrich'
								}
							}
						]
					},
					{
						type: 'STRING',
						value: '.'
					},
					{
						type: 'STRING',
						value: 'class'
					}
				]
			},
			value: 17
		},
		object_creation_expression: {
			type: 'CHOICE',
			members: [
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_unqualified_object_creation_expression',
						annotations: {
							variant: 'unqualified_object_creation_expression',
							variantOf: 'object_creation_expression',
							definedBy: 'enrich'
						}
					},
					named: true,
					value: 'unqualified_object_creation_expression',
					annotations: {
						aliasSource: 'visible-group'
					}
				},
				{
					type: 'SYMBOL',
					name: 'object_creation_expression_arm',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm',
						variantOf: 'object_creation_expression',
						definedBy: 'enrich'
					}
				}
			]
		},
		_unqualified_object_creation_expression: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: 'new'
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
						name: 'annotations',
						content: {
							type: 'REPEAT',
							content: {
								type: 'SYMBOL',
								name: '_annotation'
							}
						},
						annotations: {
							fieldSource: 'enriched'
						}
					},
					{
						type: 'FIELD',
						name: 'type',
						content: {
							type: 'SYMBOL',
							name: '_simple_type'
						}
					},
					{
						type: 'FIELD',
						name: 'arguments',
						content: {
							type: 'SYMBOL',
							name: 'argument_list'
						}
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'class_body'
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
		field_access: {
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
								name: 'primary_expression'
							},
							{
								type: 'SYMBOL',
								name: 'super'
							},
							{
								type: 'SYMBOL',
								name: 'qualified_super'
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
					name: 'field',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'identifier'
							},
							{
								type: 'SYMBOL',
								name: '_reserved_identifier'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		template_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'template_processor',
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
					name: 'template_argument',
					content: {
						type: 'SYMBOL',
						name: 'string_literal'
					}
				}
			]
		},
		array_access: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'array',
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
					type: 'FIELD',
					name: 'index',
					content: {
						type: 'SYMBOL',
						name: 'expression'
					}
				},
				{
					type: 'STRING',
					value: ']'
				}
			]
		},
		method_invocation: {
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
										name: 'identifier'
									},
									{
										type: 'SYMBOL',
										name: '_reserved_identifier'
									}
								]
							},
							annotations: {
								variantOf: 'method_invocation',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'method_invocation_arm',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm',
								variantOf: 'method_invocation',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'FIELD',
					name: 'arguments',
					content: {
						type: 'SYMBOL',
						name: 'argument_list'
					}
				}
			]
		},
		argument_list: {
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
							name: '_argument_list_optional1',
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
		method_reference: {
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
								variantOf: 'method_reference',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'primary_expression',
							annotations: {
								variant: 'primary_expression',
								variantOf: 'method_reference',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'super',
							annotations: {
								variant: 'super',
								variantOf: 'method_reference',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'qualified_super',
							annotations: {
								variant: 'qualified_super',
								variantOf: 'method_reference',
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
					type: 'CHOICE',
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
								type: 'STRING',
								value: 'new'
							},
							{
								type: 'SYMBOL',
								name: 'identifier'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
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
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_type_arguments_optional1',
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
		wildcard: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'annotations',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_annotation'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'STRING',
					value: '?'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'ALIAS',
							content: {
								type: 'SYMBOL',
								name: '_wildcard_bounds'
							},
							named: true,
							value: 'wildcard_bounds',
							annotations: {
								aliasSource: 'visible-group'
							}
						},
						{
							type: 'BLANK'
						}
					]
				}
			]
		},
		_wildcard_bounds: {
			type: 'CHOICE',
			members: [
				{
					type: 'SEQ',
					members: [
						{
							type: 'STRING',
							value: 'extends'
						},
						{
							type: 'SYMBOL',
							name: '_type'
						}
					],
					annotations: {
						variantOf: '_wildcard_bounds',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'wildcard_bounds_arm',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm',
						variantOf: '_wildcard_bounds',
						definedBy: 'enrich'
					}
				}
			]
		},
		dimensions: {
			type: 'PREC_RIGHT',
			content: {
				type: 'REPEAT1',
				content: {
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'annotations',
							content: {
								type: 'REPEAT',
								content: {
									type: 'SYMBOL',
									name: '_annotation'
								}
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
				}
			},
			value: 0
		},
		switch_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'switch'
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
						name: 'switch_block'
					}
				}
			]
		},
		switch_block: {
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
							type: 'REPEAT',
							content: {
								type: 'SYMBOL',
								name: 'switch_block_statement_group'
							},
							annotations: {
								variantOf: 'switch_block',
								definedBy: 'enrich'
							}
						},
						{
							type: 'REPEAT',
							content: {
								type: 'SYMBOL',
								name: 'switch_rule'
							},
							annotations: {
								variantOf: 'switch_block',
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
		switch_block_statement_group: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'REPEAT1',
						content: {
							type: 'SEQ',
							members: [
								{
									type: 'SYMBOL',
									name: 'switch_label'
								},
								{
									type: 'STRING',
									value: ':'
								}
							]
						}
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
			value: 0
		},
		switch_rule: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'switch_label',
					content: {
						type: 'SYMBOL',
						name: 'switch_label'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'STRING',
					value: '->'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'expression_statement',
							annotations: {
								variant: 'expression_statement',
								variantOf: 'switch_rule',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'throw_statement',
							annotations: {
								variant: 'throw_statement',
								variantOf: 'switch_rule',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'block',
							annotations: {
								variant: 'block',
								variantOf: 'switch_rule',
								definedBy: 'enrich'
							}
						}
					]
				}
			]
		},
		switch_label: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'switch_label_arm',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm',
						variantOf: 'switch_label',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'default',
					annotations: {
						variantOf: 'switch_label',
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
					name: 'type_pattern',
					annotations: {
						variant: 'type_pattern',
						variantOf: 'pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'record_pattern',
					annotations: {
						variant: 'record_pattern',
						variantOf: 'pattern',
						definedBy: 'enrich'
					}
				}
			]
		},
		type_pattern: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'final',
							content: {
								type: 'SYMBOL',
								name: '_kw_final'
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
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'identifier',
								annotations: {
									variant: 'identifier',
									variantOf: 'type_pattern',
									definedBy: 'enrich'
								}
							},
							{
								type: 'SYMBOL',
								name: '_reserved_identifier',
								annotations: {
									variant: 'reserved_identifier',
									variantOf: 'type_pattern',
									definedBy: 'enrich'
								}
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		record_pattern: {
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
								variantOf: 'record_pattern',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: '_reserved_identifier',
							annotations: {
								variant: 'reserved_identifier',
								variantOf: 'record_pattern',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'generic_type',
							annotations: {
								variant: 'generic_type',
								variantOf: 'record_pattern',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'FIELD',
					name: 'record_pattern_body',
					content: {
						type: 'SYMBOL',
						name: 'record_pattern_body'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		record_pattern_body: {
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
							name: '_record_pattern_body_optional1',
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
		record_pattern_component: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'underscore_pattern',
					annotations: {
						variant: 'underscore_pattern',
						variantOf: 'record_pattern_component',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'record_pattern_component_arm',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm',
						variantOf: 'record_pattern_component',
						definedBy: 'enrich'
					}
				}
			]
		},
		underscore_pattern: {
			type: 'STRING',
			value: '_'
		},
		guard: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'when'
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
		statement: {
			type: 'CHOICE',
			members: [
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
					name: 'expression_statement',
					annotations: {
						variant: 'expression',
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
					name: 'while_statement',
					annotations: {
						variant: 'while',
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
					name: 'enhanced_for_statement',
					annotations: {
						variant: 'enhanced_for',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'block',
					annotations: {
						variant: 'block',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: ';',
					annotations: {
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'assert_statement',
					annotations: {
						variant: 'assert',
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
					name: 'yield_statement',
					annotations: {
						variant: 'yield',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'switch_expression',
					annotations: {
						variant: 'switch',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'synchronized_statement',
					annotations: {
						variant: 'synchronized',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'local_variable_declaration',
					annotations: {
						variant: 'local_variable',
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
					name: 'try_statement',
					annotations: {
						variant: 'try',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'try_with_resources_statement',
					annotations: {
						variant: 'try_with_resources',
						variantOf: 'statement',
						definedBy: 'enrich'
					}
				}
			]
		},
		block: {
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
						name: 'expression'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'STRING',
					value: ';'
				}
			]
		},
		labeled_statement: {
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
					value: ':'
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
		assert_statement: {
			type: 'CHOICE',
			members: [
				{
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
							type: 'STRING',
							value: ';'
						}
					],
					annotations: {
						variantOf: 'assert_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'assert_statement_arm',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm',
						variantOf: 'assert_statement',
						definedBy: 'enrich'
					}
				}
			]
		},
		do_statement: {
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
					type: 'STRING',
					value: ';'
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
					type: 'CHOICE',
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
		continue_statement: {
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
		yield_statement: {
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
						name: 'expression'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'STRING',
					value: ';'
				}
			]
		},
		synchronized_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'synchronized'
				},
				{
					type: 'FIELD',
					name: 'parenthesized_expression',
					content: {
						type: 'SYMBOL',
						name: 'parenthesized_expression'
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
						name: 'block'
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
						name: 'expression'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'STRING',
					value: ';'
				}
			]
		},
		try_statement: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'try_statement_catches',
					annotations: {
						variant: 'catches',
						variantOf: 'try_statement'
					}
				},
				{
					type: 'SYMBOL',
					name: 'try_statement_finally',
					annotations: {
						variant: 'finally',
						variantOf: 'try_statement'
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
					type: 'STRING',
					value: '('
				},
				{
					type: 'FIELD',
					name: 'catch_formal_parameter',
					content: {
						type: 'SYMBOL',
						name: 'catch_formal_parameter'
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
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'block'
					}
				}
			]
		},
		catch_formal_parameter: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'modifiers',
							content: {
								type: 'SYMBOL',
								name: 'modifiers'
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
					name: 'catch_type',
					content: {
						type: 'SYMBOL',
						name: 'catch_type'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'SYMBOL',
					name: '_variable_declarator_id'
				}
			]
		},
		catch_type: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'unannotated_type',
					content: {
						type: 'SYMBOL',
						name: '_unannotated_type'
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
								value: '|'
							},
							{
								type: 'FIELD',
								name: 'unannotated_type',
								content: {
									type: 'SYMBOL',
									name: '_unannotated_type'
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
		finally_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'finally'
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
		try_with_resources_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'try'
				},
				{
					type: 'FIELD',
					name: 'resources',
					content: {
						type: 'SYMBOL',
						name: 'resource_specification'
					}
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'block'
					}
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'catch_clause'
					}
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
		resource_specification: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'SYMBOL',
					name: 'resources',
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
		resource: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'resource_arm',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm',
						variantOf: 'resource',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'identifier',
					annotations: {
						variant: 'identifier',
						variantOf: 'resource',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'field_access',
					annotations: {
						variant: 'field_access',
						variantOf: 'resource',
						definedBy: 'enrich'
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
								type: 'SYMBOL',
								name: '_if_statement_optional1',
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
							name: 'init',
							content: {
								type: 'SYMBOL',
								name: 'local_variable_declaration'
							},
							annotations: {
								variantOf: 'for_statement',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'for_statement_arm',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm',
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
								type: 'SYMBOL',
								name: 'expression'
							},
							{
								type: 'BLANK'
							}
						]
					}
				},
				{
					type: 'STRING',
					value: ';'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_for_statement_optional2',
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
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'statement'
					}
				}
			]
		},
		enhanced_for_statement: {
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
							name: 'modifiers',
							content: {
								type: 'SYMBOL',
								name: 'modifiers'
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
						name: '_unannotated_type'
					}
				},
				{
					type: 'SYMBOL',
					name: '_variable_declarator_id'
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
		_annotation: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'marker_annotation',
					annotations: {
						variant: 'marker',
						variantOf: '_annotation',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'annotation',
					annotations: {
						variant: 'annotation',
						variantOf: '_annotation',
						definedBy: 'enrich'
					}
				}
			]
		},
		marker_annotation: {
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
						type: 'SYMBOL',
						name: '_name'
					}
				}
			]
		},
		annotation: {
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
						type: 'SYMBOL',
						name: '_name'
					}
				},
				{
					type: 'FIELD',
					name: 'arguments',
					content: {
						type: 'SYMBOL',
						name: 'annotation_argument_list'
					}
				}
			]
		},
		annotation_argument_list: {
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
							name: '_element_value',
							annotations: {
								variant: 'element_value',
								variantOf: 'annotation_argument_list',
								definedBy: 'enrich'
							}
						},
						{
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: '_annotation_argument_list_optional1',
									annotations: {
										symbolSource: 'group-lift'
									}
								},
								{
									type: 'BLANK'
								}
							],
							annotations: {
								variantOf: 'annotation_argument_list',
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
		element_value_pair: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'key',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'identifier'
							},
							{
								type: 'SYMBOL',
								name: '_reserved_identifier'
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
						name: '_element_value'
					}
				}
			]
		},
		_element_value: {
			type: 'PREC',
			content: {
				type: 'CHOICE',
				members: [
					{
						type: 'SYMBOL',
						name: 'expression',
						annotations: {
							variant: 'expression',
							variantOf: '_element_value',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'element_value_array_initializer',
						annotations: {
							variant: 'array_initializer',
							variantOf: '_element_value',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: '_annotation',
						annotations: {
							variant: 'annotation',
							variantOf: '_element_value',
							definedBy: 'enrich'
						}
					}
				]
			},
			value: 2
		},
		element_value_array_initializer: {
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
							name: 'element_values',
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
		declaration: {
			type: 'PREC',
			content: {
				type: 'CHOICE',
				members: [
					{
						type: 'SYMBOL',
						name: 'module_declaration',
						annotations: {
							variant: 'module',
							variantOf: 'declaration',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'package_declaration',
						annotations: {
							variant: 'package',
							variantOf: 'declaration',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'import_declaration',
						annotations: {
							variant: 'import',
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
						name: 'record_declaration',
						annotations: {
							variant: 'record',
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
						name: 'annotation_type_declaration',
						annotations: {
							variant: 'annotation_type',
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
			value: 2
		},
		module_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'annotations',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_annotation'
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
							type: 'FIELD',
							name: 'open',
							content: {
								type: 'SYMBOL',
								name: '_kw_open'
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
					value: 'module'
				},
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: '_name'
					}
				},
				{
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'module_body'
					}
				}
			]
		},
		module_body: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '{'
				},
				{
					type: 'FIELD',
					name: 'module_directives',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: 'module_directive'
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
		module_directive: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'requires_module_directive',
					annotations: {
						variant: 'requires',
						variantOf: 'module_directive',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'exports_module_directive',
					annotations: {
						variant: 'exports',
						variantOf: 'module_directive',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'opens_module_directive',
					annotations: {
						variant: 'opens',
						variantOf: 'module_directive',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'uses_module_directive',
					annotations: {
						variant: 'uses',
						variantOf: 'module_directive',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'provides_module_directive',
					annotations: {
						variant: 'provides',
						variantOf: 'module_directive',
						definedBy: 'enrich'
					}
				}
			]
		},
		requires_module_directive: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'requires'
				},
				{
					type: 'REPEAT',
					content: {
						type: 'FIELD',
						name: 'modifiers',
						content: {
							type: 'SYMBOL',
							name: 'requires_modifier'
						}
					}
				},
				{
					type: 'FIELD',
					name: 'module',
					content: {
						type: 'SYMBOL',
						name: '_name'
					}
				},
				{
					type: 'STRING',
					value: ';'
				}
			]
		},
		requires_modifier: {
			type: 'CHOICE',
			members: [
				{
					type: 'STRING',
					value: 'transitive',
					annotations: {
						variantOf: 'requires_modifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'static',
					annotations: {
						variantOf: 'requires_modifier',
						definedBy: 'enrich'
					}
				}
			]
		},
		exports_module_directive: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'exports'
				},
				{
					type: 'FIELD',
					name: 'package',
					content: {
						type: 'SYMBOL',
						name: '_name'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_exports_module_directive_optional1',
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
		opens_module_directive: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'opens'
				},
				{
					type: 'FIELD',
					name: 'package',
					content: {
						type: 'SYMBOL',
						name: '_name'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_exports_module_directive_optional1',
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
		uses_module_directive: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'uses'
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: '_name'
					}
				},
				{
					type: 'STRING',
					value: ';'
				}
			]
		},
		provides_module_directive: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'provides'
				},
				{
					type: 'FIELD',
					name: 'provided',
					content: {
						type: 'SYMBOL',
						name: '_name'
					}
				},
				{
					type: 'STRING',
					value: 'with'
				},
				{
					type: 'FIELD',
					name: 'provider',
					content: {
						type: 'SYMBOL',
						name: '_name'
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
								name: 'provider',
								content: {
									type: 'SYMBOL',
									name: '_name'
								}
							}
						]
					}
				},
				{
					type: 'STRING',
					value: ';'
				}
			]
		},
		package_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'annotations',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_annotation'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'STRING',
					value: 'package'
				},
				{
					type: 'SYMBOL',
					name: '_name'
				},
				{
					type: 'STRING',
					value: ';'
				}
			]
		},
		import_declaration: {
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
					name: 'argument',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_name'
							},
							{
								type: 'SYMBOL',
								name: 'asterisk'
							}
						]
					},
					annotations: {
						fieldSource: 'override'
					}
				},
				{
					type: 'STRING',
					value: ';'
				}
			]
		},
		asterisk: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'path',
					content: {
						type: 'SYMBOL',
						name: '_name'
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
					type: 'STRING',
					value: '*'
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
							name: 'modifiers',
							content: {
								type: 'SYMBOL',
								name: 'modifiers'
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
					name: 'interfaces',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'super_interfaces'
							},
							{
								type: 'BLANK'
							}
						]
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
							type: 'SYMBOL',
							name: 'enum_constants',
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
							name: 'enum_body_declarations',
							content: {
								type: 'SYMBOL',
								name: 'enum_body_declarations'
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
		enum_body_declarations: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: ';'
				},
				{
					type: 'FIELD',
					name: 'class_body_declarations',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_class_body_declaration'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		enum_constant: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'modifiers',
							content: {
								type: 'SYMBOL',
								name: 'modifiers'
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
					name: 'arguments',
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
					type: 'FIELD',
					name: 'body',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'class_body'
							},
							{
								type: 'BLANK'
							}
						]
					}
				}
			]
		},
		class_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'modifiers',
							content: {
								type: 'SYMBOL',
								name: 'modifiers'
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
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'type_parameters',
							content: {
								type: 'SYMBOL',
								name: 'type_parameters'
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
							name: 'superclass',
							content: {
								type: 'SYMBOL',
								name: 'superclass'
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
							name: 'interfaces',
							content: {
								type: 'SYMBOL',
								name: 'super_interfaces'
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
							name: 'permits',
							content: {
								type: 'SYMBOL',
								name: 'permits'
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
		modifiers: {
			type: 'FIELD',
			name: 'elements',
			content: {
				type: 'REPEAT1',
				content: {
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_annotation'
						},
						{
							type: 'SYMBOL',
							name: '_kw_public'
						},
						{
							type: 'SYMBOL',
							name: '_kw_protected'
						},
						{
							type: 'SYMBOL',
							name: '_kw_private'
						},
						{
							type: 'SYMBOL',
							name: '_kw_abstract'
						},
						{
							type: 'SYMBOL',
							name: '_kw_static'
						},
						{
							type: 'SYMBOL',
							name: '_kw_final'
						},
						{
							type: 'SYMBOL',
							name: '_kw_strictfp'
						},
						{
							type: 'SYMBOL',
							name: '_kw_default'
						},
						{
							type: 'SYMBOL',
							name: '_kw_synchronized'
						},
						{
							type: 'SYMBOL',
							name: '_kw_native'
						},
						{
							type: 'SYMBOL',
							name: '_kw_transient'
						},
						{
							type: 'SYMBOL',
							name: '_kw_volatile'
						},
						{
							type: 'SYMBOL',
							name: '_kw_sealed'
						},
						{
							type: 'SYMBOL',
							name: '_kw_nonsealed'
						}
					]
				}
			},
			annotations: {
				fieldSource: 'enriched'
			}
		},
		type_parameters: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '<'
				},
				{
					type: 'SEQ',
					members: [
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
		type_parameter: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'annotations',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_annotation'
						}
					},
					annotations: {
						fieldSource: 'enriched'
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
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'type_bound',
							content: {
								type: 'SYMBOL',
								name: 'type_bound'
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
		type_bound: {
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
								value: '&'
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
					}
				}
			]
		},
		superclass: {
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
						name: '_type'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		super_interfaces: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'implements'
				},
				{
					type: 'FIELD',
					name: 'type_list',
					content: {
						type: 'SYMBOL',
						name: 'type_list'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		type_list: {
			type: 'SEQ',
			members: [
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
									name: '_type'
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
		permits: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'permits'
				},
				{
					type: 'FIELD',
					name: 'type_list',
					content: {
						type: 'SYMBOL',
						name: 'type_list'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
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
					name: 'class_body_declarations',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_class_body_declaration'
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
		_class_body_declaration: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'field_declaration',
					annotations: {
						variant: 'field_declaration',
						variantOf: '_class_body_declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'record_declaration',
					annotations: {
						variant: 'record_declaration',
						variantOf: '_class_body_declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'method_declaration',
					annotations: {
						variant: 'method_declaration',
						variantOf: '_class_body_declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'compact_constructor_declaration',
					annotations: {
						variant: 'compact_constructor_declaration',
						variantOf: '_class_body_declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'class_declaration',
					annotations: {
						variant: 'class_declaration',
						variantOf: '_class_body_declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'interface_declaration',
					annotations: {
						variant: 'interface_declaration',
						variantOf: '_class_body_declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'annotation_type_declaration',
					annotations: {
						variant: 'annotation_type_declaration',
						variantOf: '_class_body_declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'enum_declaration',
					annotations: {
						variant: 'enum_declaration',
						variantOf: '_class_body_declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'block',
					annotations: {
						variant: 'block',
						variantOf: '_class_body_declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'static_initializer',
					annotations: {
						variant: 'static_initializer',
						variantOf: '_class_body_declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'constructor_declaration',
					annotations: {
						variant: 'constructor_declaration',
						variantOf: '_class_body_declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: ';',
					annotations: {
						variantOf: '_class_body_declaration',
						definedBy: 'enrich'
					}
				}
			]
		},
		static_initializer: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'static'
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
		constructor_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'modifiers',
							content: {
								type: 'SYMBOL',
								name: 'modifiers'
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
					name: '_constructor_declarator'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'throws',
							content: {
								type: 'SYMBOL',
								name: 'throws'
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
						name: 'constructor_body'
					}
				}
			]
		},
		_constructor_declarator: {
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
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: 'identifier'
					}
				},
				{
					type: 'FIELD',
					name: 'parameters',
					content: {
						type: 'SYMBOL',
						name: 'formal_parameters'
					}
				}
			]
		},
		constructor_body: {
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
							name: 'explicit_constructor_invocation',
							content: {
								type: 'SYMBOL',
								name: 'explicit_constructor_invocation'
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
				},
				{
					type: 'STRING',
					value: '}'
				}
			]
		},
		explicit_constructor_invocation: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'explicit_constructor_invocation_arm1',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm1',
								variantOf: 'explicit_constructor_invocation',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'explicit_constructor_invocation_arm2',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm2',
								variantOf: 'explicit_constructor_invocation',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'FIELD',
					name: 'arguments',
					content: {
						type: 'SYMBOL',
						name: 'argument_list'
					}
				},
				{
					type: 'STRING',
					value: ';'
				}
			]
		},
		_name: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'identifier',
					annotations: {
						variant: 'identifier',
						variantOf: '_name',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: '_reserved_identifier',
					annotations: {
						variant: 'reserved_identifier',
						variantOf: '_name',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'scoped_identifier',
					annotations: {
						variant: 'scoped_identifier',
						variantOf: '_name',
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
					name: 'scope',
					content: {
						type: 'SYMBOL',
						name: '_name'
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
					}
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
							name: 'modifiers',
							content: {
								type: 'SYMBOL',
								name: 'modifiers'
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
						name: '_unannotated_type'
					}
				},
				{
					type: 'SYMBOL',
					name: '_variable_declarator_list'
				},
				{
					type: 'STRING',
					value: ';'
				}
			]
		},
		record_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'modifiers',
							content: {
								type: 'SYMBOL',
								name: 'modifiers'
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
					value: 'record'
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
							type: 'FIELD',
							name: 'type_parameters',
							content: {
								type: 'SYMBOL',
								name: 'type_parameters'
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
						name: 'formal_parameters'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'interfaces',
							content: {
								type: 'SYMBOL',
								name: 'super_interfaces'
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
		annotation_type_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'modifiers',
							content: {
								type: 'SYMBOL',
								name: 'modifiers'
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
					value: '@interface'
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
						name: 'annotation_type_body'
					}
				}
			]
		},
		annotation_type_body: {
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
									name: 'annotation_type_element_declaration'
								},
								{
									type: 'SYMBOL',
									name: 'constant_declaration'
								},
								{
									type: 'SYMBOL',
									name: 'class_declaration'
								},
								{
									type: 'SYMBOL',
									name: 'interface_declaration'
								},
								{
									type: 'SYMBOL',
									name: 'enum_declaration'
								},
								{
									type: 'SYMBOL',
									name: 'annotation_type_declaration'
								},
								{
									type: 'SYMBOL',
									name: '_kw_semi'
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
		annotation_type_element_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'modifiers',
							content: {
								type: 'SYMBOL',
								name: 'modifiers'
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
						name: '_unannotated_type'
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
								type: 'SYMBOL',
								name: '_reserved_identifier'
							}
						]
					}
				},
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'STRING',
					value: ')'
				},
				{
					type: 'FIELD',
					name: 'dimensions',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'dimensions'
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
							name: '_default_value'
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
		_default_value: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'default'
				},
				{
					type: 'FIELD',
					name: 'value',
					content: {
						type: 'SYMBOL',
						name: '_element_value'
					}
				}
			]
		},
		interface_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'modifiers',
							content: {
								type: 'SYMBOL',
								name: 'modifiers'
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
					value: 'interface'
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
							name: 'extends_interfaces',
							content: {
								type: 'SYMBOL',
								name: 'extends_interfaces'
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
							name: 'permits',
							content: {
								type: 'SYMBOL',
								name: 'permits'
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
						name: 'interface_body'
					}
				}
			]
		},
		extends_interfaces: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'extends'
				},
				{
					type: 'FIELD',
					name: 'type_list',
					content: {
						type: 'SYMBOL',
						name: 'type_list'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		interface_body: {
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
									name: 'constant_declaration'
								},
								{
									type: 'SYMBOL',
									name: 'enum_declaration'
								},
								{
									type: 'SYMBOL',
									name: 'method_declaration'
								},
								{
									type: 'SYMBOL',
									name: 'class_declaration'
								},
								{
									type: 'SYMBOL',
									name: 'interface_declaration'
								},
								{
									type: 'SYMBOL',
									name: 'record_declaration'
								},
								{
									type: 'SYMBOL',
									name: 'annotation_type_declaration'
								},
								{
									type: 'SYMBOL',
									name: '_kw_semi'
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
		constant_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'modifiers',
							content: {
								type: 'SYMBOL',
								name: 'modifiers'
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
						name: '_unannotated_type'
					}
				},
				{
					type: 'SYMBOL',
					name: '_variable_declarator_list'
				},
				{
					type: 'STRING',
					value: ';'
				}
			]
		},
		_variable_declarator_list: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'declarator',
					content: {
						type: 'SYMBOL',
						name: 'variable_declarator'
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
								name: 'declarator',
								content: {
									type: 'SYMBOL',
									name: 'variable_declarator'
								}
							}
						]
					}
				}
			]
		},
		variable_declarator: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: '_variable_declarator_id'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_variable_declarator_optional1',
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
		_variable_declarator_id: {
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
								name: '_reserved_identifier'
							},
							{
								type: 'SYMBOL',
								name: 'underscore_pattern'
							}
						]
					}
				},
				{
					type: 'FIELD',
					name: 'dimensions',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'dimensions'
							},
							{
								type: 'BLANK'
							}
						]
					}
				}
			]
		},
		_variable_initializer: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'expression',
					annotations: {
						variant: 'expression',
						variantOf: '_variable_initializer',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'array_initializer',
					annotations: {
						variant: 'array_initializer',
						variantOf: '_variable_initializer',
						definedBy: 'enrich'
					}
				}
			]
		},
		array_initializer: {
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
							name: 'variable_initializers',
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
		_type: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: '_unannotated_type',
					annotations: {
						variant: 'unannotated',
						variantOf: '_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'annotated_type',
					annotations: {
						variant: 'annotated',
						variantOf: '_type',
						definedBy: 'enrich'
					}
				}
			]
		},
		_unannotated_type: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: '_simple_type',
					annotations: {
						variant: 'simple',
						variantOf: '_unannotated_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'array_type',
					annotations: {
						variant: 'array',
						variantOf: '_unannotated_type',
						definedBy: 'enrich'
					}
				}
			]
		},
		_simple_type: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'integral_type',
					annotations: {
						variant: 'integral',
						variantOf: '_simple_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'floating_point_type',
					annotations: {
						variant: 'floating_point',
						variantOf: '_simple_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'boolean_type',
					annotations: {
						variant: 'boolean',
						variantOf: '_simple_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'identifier',
					annotations: {
						variant: 'identifier',
						variantOf: '_simple_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'scoped_type_identifier',
					annotations: {
						variant: 'scoped_identifier',
						variantOf: '_simple_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'generic_type',
					annotations: {
						variant: 'generic',
						variantOf: '_simple_type',
						definedBy: 'enrich'
					}
				}
			]
		},
		annotated_type: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'annotations',
					content: {
						type: 'REPEAT1',
						content: {
							type: 'SYMBOL',
							name: '_annotation'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'FIELD',
					name: 'unannotated_type',
					content: {
						type: 'SYMBOL',
						name: '_unannotated_type'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		scoped_type_identifier: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'qualifier',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'identifier'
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
					value: '.'
				},
				{
					type: 'FIELD',
					name: 'annotations',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_annotation'
						}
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
					},
					annotations: {
						fieldSource: 'override'
					}
				}
			]
		},
		generic_type: {
			type: 'PREC_DYNAMIC',
			content: {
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
									variantOf: 'generic_type',
									definedBy: 'enrich'
								}
							},
							{
								type: 'SYMBOL',
								name: 'scoped_type_identifier',
								annotations: {
									variant: 'scoped_type_identifier',
									variantOf: 'generic_type',
									definedBy: 'enrich'
								}
							}
						]
					},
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
					}
				]
			},
			value: 10
		},
		array_type: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'element',
					content: {
						type: 'SYMBOL',
						name: '_unannotated_type'
					}
				},
				{
					type: 'FIELD',
					name: 'dimensions',
					content: {
						type: 'SYMBOL',
						name: 'dimensions'
					}
				}
			]
		},
		integral_type: {
			type: 'CHOICE',
			members: [
				{
					type: 'STRING',
					value: 'byte',
					annotations: {
						variantOf: 'integral_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'short',
					annotations: {
						variantOf: 'integral_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'int',
					annotations: {
						variantOf: 'integral_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'long',
					annotations: {
						variantOf: 'integral_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'char',
					annotations: {
						variantOf: 'integral_type',
						definedBy: 'enrich'
					}
				}
			]
		},
		floating_point_type: {
			type: 'CHOICE',
			members: [
				{
					type: 'STRING',
					value: 'float',
					annotations: {
						variantOf: 'floating_point_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'double',
					annotations: {
						variantOf: 'floating_point_type',
						definedBy: 'enrich'
					}
				}
			]
		},
		boolean_type: {
			type: 'STRING',
			value: 'boolean'
		},
		void_type: {
			type: 'STRING',
			value: 'void'
		},
		_method_header: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '__method_header_optional1',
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
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_unannotated_type'
							},
							{
								type: 'SYMBOL',
								name: 'void_type'
							}
						]
					}
				},
				{
					type: 'SYMBOL',
					name: '_method_declarator'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'throws'
						},
						{
							type: 'BLANK'
						}
					]
				}
			]
		},
		_method_declarator: {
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
								name: '_reserved_identifier'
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
					name: 'dimensions',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'dimensions'
							},
							{
								type: 'BLANK'
							}
						]
					}
				}
			]
		},
		formal_parameters: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'formal_parameters_receiver',
					annotations: {
						variant: 'receiver',
						variantOf: 'formal_parameters'
					}
				},
				{
					type: 'SYMBOL',
					name: 'formal_parameters_list',
					annotations: {
						variant: 'list',
						variantOf: 'formal_parameters'
					}
				}
			]
		},
		formal_parameter: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'modifiers',
							content: {
								type: 'SYMBOL',
								name: 'modifiers'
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
						name: '_unannotated_type'
					}
				},
				{
					type: 'SYMBOL',
					name: '_variable_declarator_id'
				}
			]
		},
		receiver_parameter: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'annotations',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_annotation'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'FIELD',
					name: 'unannotated_type',
					content: {
						type: 'SYMBOL',
						name: '_unannotated_type'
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
								type: 'SYMBOL',
								name: 'identifier'
							},
							{
								type: 'STRING',
								value: '.'
							}
						]
					}
				},
				{
					type: 'FIELD',
					name: 'this',
					content: {
						type: 'SYMBOL',
						name: 'this'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		spread_parameter: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'modifiers',
							content: {
								type: 'SYMBOL',
								name: 'modifiers'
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
					name: 'unannotated_type',
					content: {
						type: 'SYMBOL',
						name: '_unannotated_type'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'STRING',
					value: '...'
				},
				{
					type: 'FIELD',
					name: 'annotations',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_annotation'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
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
		},
		throws: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'throws'
				},
				{
					type: 'SEQ',
					members: [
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
											name: '_type'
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
		local_variable_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'modifiers',
							content: {
								type: 'SYMBOL',
								name: 'modifiers'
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
						name: '_unannotated_type'
					}
				},
				{
					type: 'SYMBOL',
					name: '_variable_declarator_list'
				},
				{
					type: 'STRING',
					value: ';'
				}
			]
		},
		method_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'modifiers',
							content: {
								type: 'SYMBOL',
								name: 'modifiers'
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
					name: '_method_header'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'body',
							content: {
								type: 'SYMBOL',
								name: 'block'
							},
							annotations: {
								variantOf: 'method_declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: ';',
							annotations: {
								variantOf: 'method_declaration',
								definedBy: 'enrich'
							}
						}
					]
				}
			]
		},
		compact_constructor_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'modifiers',
							content: {
								type: 'SYMBOL',
								name: 'modifiers'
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
						type: 'SYMBOL',
						name: 'block'
					}
				}
			]
		},
		_reserved_identifier: {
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
									value: 'open'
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
									value: 'record'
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
									value: 'sealed'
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
						value: 'yield'
					},
					named: true,
					value: 'identifier'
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
		identifier: {
			type: 'PATTERN',
			value: '[\\p{XID_Start}_$][\\p{XID_Continue}\\u00A2_$]*'
		},
		line_comment: {
			type: 'TOKEN',
			content: {
				type: 'PREC',
				content: {
					type: 'SEQ',
					members: [
						{
							type: 'STRING',
							value: '//'
						},
						{
							type: 'PATTERN',
							value: '[^\\n]*'
						}
					]
				},
				value: 0
			}
		},
		block_comment: {
			type: 'TOKEN',
			content: {
				type: 'PREC',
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
				value: 0
			}
		},
		_kw_final: {
			type: 'STRING',
			value: 'final'
		},
		_kw_open: {
			type: 'STRING',
			value: 'open'
		},
		_kw_static: {
			type: 'STRING',
			value: 'static'
		},
		decimal_integer_literal_arm1: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'TOKEN',
						content: {
							type: 'STRING',
							value: '0'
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
										value: 'l'
									},
									{
										type: 'STRING',
										value: 'L'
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
		decimal_integer_literal_arm2: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'TOKEN',
						content: {
							type: 'SEQ',
							members: [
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
													type: 'SEQ',
													members: [
														{
															type: 'PATTERN',
															value: '[0-9]+'
														},
														{
															type: 'REPEAT',
															content: {
																type: 'SEQ',
																members: [
																	{
																		type: 'PATTERN',
																		value: '_+'
																	},
																	{
																		type: 'PATTERN',
																		value: '[0-9]+'
																	}
																]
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
										value: 'l'
									},
									{
										type: 'STRING',
										value: 'L'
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
		decimal_floating_point_literal_arm1: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'TOKEN',
						content: {
							type: 'SEQ',
							members: [
								{
									type: 'PATTERN',
									value: '[0-9]+'
								},
								{
									type: 'REPEAT',
									content: {
										type: 'SEQ',
										members: [
											{
												type: 'STRING',
												value: '_'
											},
											{
												type: 'PATTERN',
												value: '[0-9]+'
											}
										]
									}
								}
							]
						}
					},
					{
						type: 'STRING',
						value: '.'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'TOKEN',
								content: {
									type: 'SEQ',
									members: [
										{
											type: 'PATTERN',
											value: '[0-9]+'
										},
										{
											type: 'REPEAT',
											content: {
												type: 'SEQ',
												members: [
													{
														type: 'STRING',
														value: '_'
													},
													{
														type: 'PATTERN',
														value: '[0-9]+'
													}
												]
											}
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
						type: 'CHOICE',
						members: [
							{
								type: 'SEQ',
								members: [
									{
										type: 'PATTERN',
										value: '[eE]'
									},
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
										type: 'TOKEN',
										content: {
											type: 'SEQ',
											members: [
												{
													type: 'PATTERN',
													value: '[0-9]+'
												},
												{
													type: 'REPEAT',
													content: {
														type: 'SEQ',
														members: [
															{
																type: 'STRING',
																value: '_'
															},
															{
																type: 'PATTERN',
																value: '[0-9]+'
															}
														]
													}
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
					{
						type: 'CHOICE',
						members: [
							{
								type: 'PATTERN',
								value: '[fFdD]'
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
		decimal_floating_point_literal_arm2: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '.'
					},
					{
						type: 'TOKEN',
						content: {
							type: 'SEQ',
							members: [
								{
									type: 'PATTERN',
									value: '[0-9]+'
								},
								{
									type: 'REPEAT',
									content: {
										type: 'SEQ',
										members: [
											{
												type: 'STRING',
												value: '_'
											},
											{
												type: 'PATTERN',
												value: '[0-9]+'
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
								type: 'SEQ',
								members: [
									{
										type: 'PATTERN',
										value: '[eE]'
									},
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
										type: 'TOKEN',
										content: {
											type: 'SEQ',
											members: [
												{
													type: 'PATTERN',
													value: '[0-9]+'
												},
												{
													type: 'REPEAT',
													content: {
														type: 'SEQ',
														members: [
															{
																type: 'STRING',
																value: '_'
															},
															{
																type: 'PATTERN',
																value: '[0-9]+'
															}
														]
													}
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
					{
						type: 'CHOICE',
						members: [
							{
								type: 'PATTERN',
								value: '[fFdD]'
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
		decimal_floating_point_literal_arm3: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'decimal_floating_point_literal_arm3_arm1',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm1',
						variantOf: 'decimal_floating_point_literal_arm3',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'decimal_floating_point_literal_arm3_arm2',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm2',
						variantOf: 'decimal_floating_point_literal_arm3'
					}
				}
			],
			annotations: {
				tokenForm: true
			}
		},
		decimal_floating_point_literal_arm3_arm1: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'TOKEN',
						content: {
							type: 'STRING',
							value: '0'
						}
					},
					{
						type: 'PATTERN',
						value: '[eE]'
					},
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
						type: 'TOKEN',
						content: {
							type: 'SEQ',
							members: [
								{
									type: 'PATTERN',
									value: '[0-9]+'
								},
								{
									type: 'REPEAT',
									content: {
										type: 'SEQ',
										members: [
											{
												type: 'STRING',
												value: '_'
											},
											{
												type: 'PATTERN',
												value: '[0-9]+'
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
								type: 'PATTERN',
								value: '[fFdD]'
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
		decimal_floating_point_literal_arm3_arm2: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'TOKEN',
						content: {
							type: 'SEQ',
							members: [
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
													type: 'SEQ',
													members: [
														{
															type: 'PATTERN',
															value: '[0-9]+'
														},
														{
															type: 'REPEAT',
															content: {
																type: 'SEQ',
																members: [
																	{
																		type: 'PATTERN',
																		value: '_+'
																	},
																	{
																		type: 'PATTERN',
																		value: '[0-9]+'
																	}
																]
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
						}
					},
					{
						type: 'PATTERN',
						value: '[eE]'
					},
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
						type: 'TOKEN',
						content: {
							type: 'SEQ',
							members: [
								{
									type: 'PATTERN',
									value: '[0-9]+'
								},
								{
									type: 'REPEAT',
									content: {
										type: 'SEQ',
										members: [
											{
												type: 'STRING',
												value: '_'
											},
											{
												type: 'PATTERN',
												value: '[0-9]+'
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
								type: 'PATTERN',
								value: '[fFdD]'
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
		decimal_floating_point_literal_arm4: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'decimal_floating_point_literal_arm4_arm1',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm1',
						variantOf: 'decimal_floating_point_literal_arm4',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'decimal_floating_point_literal_arm4_arm2',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm2',
						variantOf: 'decimal_floating_point_literal_arm4'
					}
				}
			],
			annotations: {
				tokenForm: true
			}
		},
		decimal_floating_point_literal_arm4_arm1: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'TOKEN',
						content: {
							type: 'STRING',
							value: '0'
						}
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'SEQ',
								members: [
									{
										type: 'PATTERN',
										value: '[eE]'
									},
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
										type: 'TOKEN',
										content: {
											type: 'SEQ',
											members: [
												{
													type: 'PATTERN',
													value: '[0-9]+'
												},
												{
													type: 'REPEAT',
													content: {
														type: 'SEQ',
														members: [
															{
																type: 'STRING',
																value: '_'
															},
															{
																type: 'PATTERN',
																value: '[0-9]+'
															}
														]
													}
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
					{
						type: 'PATTERN',
						value: '[fFdD]'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		decimal_floating_point_literal_arm4_arm2: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'TOKEN',
						content: {
							type: 'SEQ',
							members: [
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
													type: 'SEQ',
													members: [
														{
															type: 'PATTERN',
															value: '[0-9]+'
														},
														{
															type: 'REPEAT',
															content: {
																type: 'SEQ',
																members: [
																	{
																		type: 'PATTERN',
																		value: '_+'
																	},
																	{
																		type: 'PATTERN',
																		value: '[0-9]+'
																	}
																]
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
						}
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'SEQ',
								members: [
									{
										type: 'PATTERN',
										value: '[eE]'
									},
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
										type: 'TOKEN',
										content: {
											type: 'SEQ',
											members: [
												{
													type: 'PATTERN',
													value: '[0-9]+'
												},
												{
													type: 'REPEAT',
													content: {
														type: 'SEQ',
														members: [
															{
																type: 'STRING',
																value: '_'
															},
															{
																type: 'PATTERN',
																value: '[0-9]+'
															}
														]
													}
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
					{
						type: 'PATTERN',
						value: '[fFdD]'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		hex_floating_point_literal_arm1: {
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
						type: 'SEQ',
						members: [
							{
								type: 'TOKEN',
								content: {
									type: 'SEQ',
									members: [
										{
											type: 'PATTERN',
											value: '[A-Fa-f0-9]+'
										},
										{
											type: 'REPEAT',
											content: {
												type: 'SEQ',
												members: [
													{
														type: 'STRING',
														value: '_'
													},
													{
														type: 'PATTERN',
														value: '[A-Fa-f0-9]+'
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
										value: '.'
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
								type: 'PATTERN',
								value: '[pP]'
							},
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
								type: 'TOKEN',
								content: {
									type: 'SEQ',
									members: [
										{
											type: 'PATTERN',
											value: '[0-9]+'
										},
										{
											type: 'REPEAT',
											content: {
												type: 'SEQ',
												members: [
													{
														type: 'PATTERN',
														value: '_+'
													},
													{
														type: 'PATTERN',
														value: '[0-9]+'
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
										type: 'PATTERN',
										value: '[fFdD]'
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
				tokenForm: true,
				hoisted: true
			}
		},
		hex_floating_point_literal_arm2: {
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
						type: 'SEQ',
						members: [
							{
								type: 'CHOICE',
								members: [
									{
										type: 'TOKEN',
										content: {
											type: 'SEQ',
											members: [
												{
													type: 'PATTERN',
													value: '[A-Fa-f0-9]+'
												},
												{
													type: 'REPEAT',
													content: {
														type: 'SEQ',
														members: [
															{
																type: 'STRING',
																value: '_'
															},
															{
																type: 'PATTERN',
																value: '[A-Fa-f0-9]+'
															}
														]
													}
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
								value: '.'
							},
							{
								type: 'TOKEN',
								content: {
									type: 'SEQ',
									members: [
										{
											type: 'PATTERN',
											value: '[A-Fa-f0-9]+'
										},
										{
											type: 'REPEAT',
											content: {
												type: 'SEQ',
												members: [
													{
														type: 'STRING',
														value: '_'
													},
													{
														type: 'PATTERN',
														value: '[A-Fa-f0-9]+'
													}
												]
											}
										}
									]
								}
							}
						]
					},
					{
						type: 'SEQ',
						members: [
							{
								type: 'PATTERN',
								value: '[pP]'
							},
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
								type: 'TOKEN',
								content: {
									type: 'SEQ',
									members: [
										{
											type: 'PATTERN',
											value: '[0-9]+'
										},
										{
											type: 'REPEAT',
											content: {
												type: 'SEQ',
												members: [
													{
														type: 'PATTERN',
														value: '_+'
													},
													{
														type: 'PATTERN',
														value: '[0-9]+'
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
										type: 'PATTERN',
										value: '[fFdD]'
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
						value: '[^xu0-7]'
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
						value: '[0-7]{1,3}'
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
						value: 'x[0-9a-fA-F]{2}'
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
						value: 'u[0-9a-fA-F]{4}'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		escape_sequence_arm5: {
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
		array_creation_expression_arm1: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'dimensions',
						content: {
							type: 'REPEAT1',
							content: {
								type: 'SYMBOL',
								name: 'dimensions_expr'
							}
						}
					},
					{
						type: 'FIELD',
						name: 'dimensions',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'dimensions'
								},
								{
									type: 'BLANK'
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
		array_creation_expression_arm2: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'dimensions',
						content: {
							type: 'SYMBOL',
							name: 'dimensions'
						}
					},
					{
						type: 'FIELD',
						name: 'value',
						content: {
							type: 'SYMBOL',
							name: 'array_initializer'
						}
					}
				]
			},
			value: 0,
			annotations: {
				hoisted: true
			}
		},
		_field_access_optional1: {
			type: 'BLANK'
		},
		_method_invocation_optional1: {
			type: 'BLANK'
		},
		_argument_list_optional1: {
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
			],
			annotations: {
				hoisted: true
			}
		},
		_type_arguments_optional1: {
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
								name: 'wildcard'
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
											name: '_type'
										},
										{
											type: 'SYMBOL',
											name: 'wildcard'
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
		_record_pattern_body_optional1: {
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
								name: 'record_pattern_component'
							},
							{
								type: 'SYMBOL',
								name: 'record_pattern'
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
											name: 'record_pattern_component'
										},
										{
											type: 'SYMBOL',
											name: 'record_pattern'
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
		resources: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: 'resource'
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
									name: 'resource'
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
		_if_statement_optional1: {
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
						name: 'statement'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_for_statement_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'init',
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
								name: 'init',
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
		_for_statement_optional2: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'update',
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
								name: 'update',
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
		_annotation_argument_list_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'element_value_pair',
					content: {
						type: 'SYMBOL',
						name: 'element_value_pair'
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
								name: 'element_value_pair',
								content: {
									type: 'SYMBOL',
									name: 'element_value_pair'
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
		element_values: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: '_element_value'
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
									name: '_element_value'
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
		_exports_module_directive_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'to'
				},
				{
					type: 'FIELD',
					name: 'modules',
					content: {
						type: 'SYMBOL',
						name: '_name'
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
								name: 'modules',
								content: {
									type: 'SYMBOL',
									name: '_name'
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
		_import_declaration_optional1: {
			type: 'BLANK'
		},
		enum_constants: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: 'enum_constant'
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
									name: 'enum_constant'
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
		explicit_constructor_invocation_arm1: {
			type: 'SEQ',
			members: [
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
					name: 'constructor',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'this'
							},
							{
								type: 'SYMBOL',
								name: 'super'
							}
						]
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		explicit_constructor_invocation_arm2: {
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
								name: 'primary_expression'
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
					name: 'constructor',
					content: {
						type: 'SYMBOL',
						name: 'super'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_variable_declarator_optional1: {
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
						name: '_variable_initializer'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		variable_initializers: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: '_variable_initializer'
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
									name: '_variable_initializer'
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
		__method_header_optional1: {
			type: 'SEQ',
			members: [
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
					name: 'annotations',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_annotation'
						}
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
		_formal_parameters_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: 'receiver_parameter'
				},
				{
					type: 'STRING',
					value: ','
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_formal_parameters_optional2: {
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
								name: 'formal_parameter'
							},
							{
								type: 'SYMBOL',
								name: 'spread_parameter'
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
											name: 'formal_parameter'
										},
										{
											type: 'SYMBOL',
											name: 'spread_parameter'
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
		cast_expression_arm: {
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
						name: 'type',
						content: {
							type: 'SYMBOL',
							name: '_type'
						}
					},
					{
						type: 'STRING',
						value: ')'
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
			value: 14,
			annotations: {
				hoisted: true
			}
		},
		instanceof_expression_arm: {
			type: 'BLANK'
		},
		object_creation_expression_arm: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'primary_expression',
					content: {
						type: 'SYMBOL',
						name: 'primary_expression'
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
					type: 'SYMBOL',
					name: '_unqualified_object_creation_expression'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		method_invocation_arm: {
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
								name: 'primary_expression'
							},
							{
								type: 'SYMBOL',
								name: 'super'
							},
							{
								type: 'SYMBOL',
								name: 'qualified_super'
							}
						]
					}
				},
				{
					type: 'STRING',
					value: '.'
				},
				{
					type: 'BLANK'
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
								name: '_reserved_identifier'
							}
						]
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		wildcard_bounds_arm: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: 'super'
				},
				{
					type: 'SYMBOL',
					name: '_type'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		switch_label_arm: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'case'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'pattern',
							annotations: {
								variant: 'pattern',
								variantOf: 'switch_label_arm',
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
							],
							annotations: {
								variantOf: 'switch_label_arm',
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
							name: 'guard'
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
		record_pattern_component_arm: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'unannotated_type',
					content: {
						type: 'SYMBOL',
						name: '_unannotated_type'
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
							name: 'identifier',
							annotations: {
								variant: 'identifier',
								variantOf: 'record_pattern_component_arm',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: '_reserved_identifier',
							annotations: {
								variant: 'reserved_identifier',
								variantOf: 'record_pattern_component_arm',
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
		assert_statement_arm: {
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
					type: 'STRING',
					value: ':'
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
		resource_arm: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'modifiers'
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
						name: '_unannotated_type'
					}
				},
				{
					type: 'SYMBOL',
					name: '_variable_declarator_id'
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
			],
			annotations: {
				hoisted: true
			}
		},
		for_statement_arm: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_for_statement_optional1',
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
			],
			annotations: {
				hoisted: true
			}
		},
		_kw_public: {
			type: 'STRING',
			value: 'public'
		},
		_kw_protected: {
			type: 'STRING',
			value: 'protected'
		},
		_kw_private: {
			type: 'STRING',
			value: 'private'
		},
		_kw_abstract: {
			type: 'STRING',
			value: 'abstract'
		},
		_kw_strictfp: {
			type: 'STRING',
			value: 'strictfp'
		},
		_kw_default: {
			type: 'STRING',
			value: 'default'
		},
		_kw_synchronized: {
			type: 'STRING',
			value: 'synchronized'
		},
		_kw_native: {
			type: 'STRING',
			value: 'native'
		},
		_kw_transient: {
			type: 'STRING',
			value: 'transient'
		},
		_kw_volatile: {
			type: 'STRING',
			value: 'volatile'
		},
		_kw_sealed: {
			type: 'STRING',
			value: 'sealed'
		},
		_kw_nonsealed: {
			type: 'STRING',
			value: 'non-sealed'
		},
		_kw_semi: {
			type: 'STRING',
			value: ';'
		},
		qualified_super: {
			type: 'PREC_DYNAMIC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'object',
						content: {
							type: 'SYMBOL',
							name: '_name'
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
						name: 'field',
						content: {
							type: 'SYMBOL',
							name: 'super'
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				]
			},
			value: 1
		},
		qualified_this: {
			type: 'PREC_DYNAMIC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'object',
						content: {
							type: 'SYMBOL',
							name: '_name'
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
						name: 'field',
						content: {
							type: 'SYMBOL',
							name: 'this'
						},
						annotations: {
							fieldSource: 'override'
						}
					}
				]
			},
			value: 1
		},
		text_block_white_space: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'PATTERN',
				value: '[ \\t\\f]+'
			}
		},
		_line_terminator: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'PATTERN',
				value: '\\r?\\n|\\r'
			}
		},
		_kw_condition: {
			type: 'BLANK'
		},
		_kw_message: {
			type: 'BLANK'
		},
		formal_parameters_receiver: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'SYMBOL',
					name: 'receiver_parameter',
					annotations: {
						variant: 'receiver_parameter',
						variantOf: 'formal_parameters',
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
		formal_parameters_list: {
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
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: '_formal_parameters_optional1',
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
									name: '_formal_parameters_optional2',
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
						variantOf: 'formal_parameters',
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
		_kw_name: {
			type: 'BLANK'
		},
		_kw_qualifier: {
			type: 'BLANK'
		},
		string_literal_line: {
			type: 'SYMBOL',
			name: '_string_literal',
			annotations: {
				hoisted: true
			}
		},
		string_literal_text_block: {
			type: 'SYMBOL',
			name: '_multiline_string_literal',
			annotations: {
				hoisted: true
			}
		},
		try_statement_catches: {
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
					}
				},
				{
					type: 'REPEAT1',
					content: {
						type: 'SYMBOL',
						name: 'catch_clause'
					},
					annotations: {
						variantOf: 'try_statement',
						definedBy: 'enrich'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		try_statement_finally: {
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
					}
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'REPEAT',
							content: {
								type: 'SYMBOL',
								name: 'catch_clause'
							}
						},
						{
							type: 'SYMBOL',
							name: 'finally_clause'
						}
					],
					annotations: {
						variantOf: 'try_statement',
						definedBy: 'enrich'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_kw_operator: {
			type: 'BLANK'
		},
		update_expression_postfix: {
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
									name: 'expression'
								},
								annotations: {
									fieldSource: 'enriched'
								}
							},
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'SYMBOL',
									name: '_kw_operator_plus_plus'
								},
								annotations: {
									fieldSource: 'override'
								}
							}
						],
						annotations: {
							variantOf: 'update_expression',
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
									name: 'expression'
								},
								annotations: {
									fieldSource: 'enriched'
								}
							},
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'SYMBOL',
									name: '_kw_operator_dash_dash'
								},
								annotations: {
									fieldSource: 'override'
								}
							}
						],
						annotations: {
							variantOf: 'update_expression',
							definedBy: 'enrich'
						}
					}
				],
				annotations: {
					hoisted: true
				}
			},
			value: 15
		},
		update_expression_prefix: {
			type: 'PREC_LEFT',
			content: {
				type: 'CHOICE',
				members: [
					{
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'SYMBOL',
									name: '_kw_operator_plus_plus'
								},
								annotations: {
									fieldSource: 'override'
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
						],
						annotations: {
							variantOf: 'update_expression',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'operator',
								content: {
									type: 'SYMBOL',
									name: '_kw_operator_dash_dash'
								},
								annotations: {
									fieldSource: 'override'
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
						],
						annotations: {
							variantOf: 'update_expression',
							definedBy: 'enrich'
						}
					}
				],
				annotations: {
					hoisted: true
				}
			},
			value: 15
		},
		_kw_operator_plus_plus: {
			type: 'STRING',
			value: '++'
		},
		_kw_operator_dash_dash: {
			type: 'STRING',
			value: '--'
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

export type JavaEnrichedShape = typeof javaEnrichedShape;
