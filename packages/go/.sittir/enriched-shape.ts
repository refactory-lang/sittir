export const goEnrichedShape = {
	name: 'go',
	rules: {
		source_file: {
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
									name: 'source_file_arm1',
									annotations: {
										symbolSource: 'group-lift'
									}
								},
								{
									type: 'SYMBOL',
									name: 'source_file_arm2',
									annotations: {
										symbolSource: 'group-lift'
									}
								}
							]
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
							name: '_top_level_declaration'
						},
						{
							type: 'BLANK'
						}
					]
				}
			]
		},
		source_file_text: {
			type: 'PATTERN',
			value: '\\n+'
		},
		_top_level_declaration: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'package_clause',
					annotations: {
						variant: 'package_clause',
						variantOf: '_top_level_declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'function_declaration',
					annotations: {
						variant: 'function_declaration',
						variantOf: '_top_level_declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'method_declaration',
					annotations: {
						variant: 'method_declaration',
						variantOf: '_top_level_declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'import_declaration',
					annotations: {
						variant: 'import_declaration',
						variantOf: '_top_level_declaration',
						definedBy: 'enrich'
					}
				}
			]
		},
		package_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'package'
				},
				{
					type: 'SYMBOL',
					name: '_package_identifier'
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
							type: 'SYMBOL',
							name: 'import_spec',
							annotations: {
								variant: 'import_spec',
								variantOf: 'import_declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'import_spec_list',
							annotations: {
								variant: 'import_spec_list',
								variantOf: 'import_declaration',
								definedBy: 'enrich'
							}
						}
					]
				}
			]
		},
		import_spec: {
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
										name: 'dot'
									},
									{
										type: 'SYMBOL',
										name: 'blank_identifier'
									},
									{
										type: 'SYMBOL',
										name: '_package_identifier'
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
					type: 'FIELD',
					name: 'path',
					content: {
						type: 'SYMBOL',
						name: '_string_literal'
					}
				}
			]
		},
		dot: {
			type: 'STRING',
			value: '.'
		},
		blank_identifier: {
			type: 'STRING',
			value: '_'
		},
		import_spec_list: {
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
							name: 'import_spec_list_group',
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
		_declaration: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'const_declaration',
					annotations: {
						variant: 'const',
						variantOf: '_declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'type_declaration',
					annotations: {
						variant: 'type',
						variantOf: '_declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'var_declaration',
					annotations: {
						variant: 'var',
						variantOf: '_declaration',
						definedBy: 'enrich'
					}
				}
			]
		},
		const_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'const'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'const_spec',
							annotations: {
								variant: 'const_spec',
								variantOf: 'const_declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'const_declaration_arm',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm',
								variantOf: 'const_declaration',
								definedBy: 'enrich'
							}
						}
					]
				}
			]
		},
		const_spec: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'name',
						content: {
							type: 'SEQ',
							members: [
								{
									type: 'SYMBOL',
									name: 'identifier'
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
												name: 'identifier'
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
								type: 'SYMBOL',
								name: 'const_spec_group',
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
		var_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'var'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'var_spec',
							annotations: {
								variant: 'var_spec',
								variantOf: 'var_declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'var_spec_list',
							annotations: {
								variant: 'var_spec_list',
								variantOf: 'var_declaration',
								definedBy: 'enrich'
							}
						}
					]
				}
			]
		},
		var_spec: {
			type: 'SEQ',
			members: [
				{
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
											type: 'SYMBOL',
											name: 'identifier'
										}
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
							type: 'SYMBOL',
							name: 'var_spec_arm',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm',
								variantOf: 'var_spec',
								definedBy: 'enrich'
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
									name: 'value',
									content: {
										type: 'SYMBOL',
										name: 'expression_list'
									}
								}
							],
							annotations: {
								variantOf: 'var_spec',
								definedBy: 'enrich'
							}
						}
					]
				}
			]
		},
		var_spec_list: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'SYMBOL',
								name: 'var_spec'
							},
							{
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: 'source_file_text',
										annotations: {
											variantOf: 'var_spec_list',
											definedBy: 'enrich'
										}
									},
									{
										type: 'STRING',
										value: ';',
										annotations: {
											variantOf: 'var_spec_list',
											definedBy: 'enrich'
										}
									},
									{
										type: 'STRING',
										value: '\u0000',
										annotations: {
											variantOf: 'var_spec_list',
											definedBy: 'enrich'
										}
									}
								]
							}
						]
					}
				},
				{
					type: 'STRING',
					value: ')'
				}
			]
		},
		function_declaration: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: 'func'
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
									name: 'type_parameter_list'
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
							name: 'parameter_list'
						}
					},
					{
						type: 'FIELD',
						name: 'result',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'CHOICE',
									members: [
										{
											type: 'SYMBOL',
											name: 'parameter_list'
										},
										{
											type: 'SYMBOL',
											name: '_simple_type'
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
						name: 'body',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'block'
								},
								{
									type: 'BLANK'
								}
							]
						}
					}
				]
			},
			value: 1
		},
		method_declaration: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: 'func'
					},
					{
						type: 'FIELD',
						name: 'receiver',
						content: {
							type: 'SYMBOL',
							name: 'parameter_list'
						}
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
						type: 'FIELD',
						name: 'parameters',
						content: {
							type: 'SYMBOL',
							name: 'parameter_list'
						}
					},
					{
						type: 'FIELD',
						name: 'result',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'CHOICE',
									members: [
										{
											type: 'SYMBOL',
											name: 'parameter_list'
										},
										{
											type: 'SYMBOL',
											name: '_simple_type'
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
						name: 'body',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'block'
								},
								{
									type: 'BLANK'
								}
							]
						}
					}
				]
			},
			value: 1
		},
		type_parameter_list: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '['
				},
				{
					type: 'SYMBOL',
					name: 'type_parameter_declarations',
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
		type_parameter_declaration: {
			type: 'SEQ',
			members: [
				{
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
											type: 'SYMBOL',
											name: 'identifier'
										}
									}
								]
							}
						}
					]
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: 'type_elem'
						},
						named: true,
						value: 'type_constraint'
					}
				}
			]
		},
		parameter_list: {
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
												name: 'parameter_list_elements',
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
							]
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
		parameter_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_parameter_declaration_optional1',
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
				}
			]
		},
		variadic_parameter_declaration: {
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
								type: 'BLANK'
							}
						]
					}
				},
				{
					type: 'STRING',
					value: '...'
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
		type_alias: {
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
					name: 'type_parameters',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'type_parameter_list'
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
		type_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'type'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'type_spec',
							annotations: {
								variant: 'type_spec',
								variantOf: 'type_declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'type_alias',
							annotations: {
								variant: 'type_alias',
								variantOf: 'type_declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'type_declaration_arm',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm',
								variantOf: 'type_declaration',
								definedBy: 'enrich'
							}
						}
					]
				}
			]
		},
		type_spec: {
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
					name: 'type_parameters',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'type_parameter_list'
							},
							{
								type: 'BLANK'
							}
						]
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
		field_name_list: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'field_identifier',
					content: {
						type: 'SYMBOL',
						name: '_field_identifier'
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
								name: 'field_identifier',
								content: {
									type: 'SYMBOL',
									name: '_field_identifier'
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
		expression_list: {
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
									name: '_expression'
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
		_type: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: '_simple_type',
					annotations: {
						variant: 'simple',
						variantOf: '_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'parenthesized_type',
					annotations: {
						variant: 'parenthesized',
						variantOf: '_type',
						definedBy: 'enrich'
					}
				}
			]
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
						name: '_type'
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
		_simple_type: {
			type: 'CHOICE',
			members: [
				{
					type: 'PREC_DYNAMIC',
					content: {
						type: 'SYMBOL',
						name: '_type_identifier',
						annotations: {
							variant: 'identifier',
							variantOf: '_simple_type',
							definedBy: 'enrich'
						}
					},
					value: -1
				},
				{
					type: 'SYMBOL',
					name: 'generic_type',
					annotations: {
						variant: 'generic',
						variantOf: '_simple_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'qualified_type',
					annotations: {
						variant: 'qualified',
						variantOf: '_simple_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'pointer_type',
					annotations: {
						variant: 'pointer',
						variantOf: '_simple_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'struct_type',
					annotations: {
						variant: 'struct',
						variantOf: '_simple_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'interface_type',
					annotations: {
						variant: 'interface',
						variantOf: '_simple_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'array_type',
					annotations: {
						variant: 'array',
						variantOf: '_simple_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'slice_type',
					annotations: {
						variant: 'slice',
						variantOf: '_simple_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'PREC_DYNAMIC',
					content: {
						type: 'SYMBOL',
						name: 'map_type',
						annotations: {
							variant: 'map',
							variantOf: '_simple_type',
							definedBy: 'enrich'
						}
					},
					value: 3
				},
				{
					type: 'SYMBOL',
					name: 'channel_type',
					annotations: {
						variant: 'channel',
						variantOf: '_simple_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'function_type',
					annotations: {
						variant: 'function',
						variantOf: '_simple_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'negated_type',
					annotations: {
						variant: 'negated',
						variantOf: '_simple_type',
						definedBy: 'enrich'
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
									name: 'qualified_type'
								}
							]
						},
						annotations: {
							fieldSource: 'override'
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
		type_arguments: {
			type: 'PREC_DYNAMIC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '['
					},
					{
						type: 'SYMBOL',
						name: 'type_elems',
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
			value: 2
		},
		pointer_type: {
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
							type: 'SYMBOL',
							name: '_type'
						},
						annotations: {
							fieldSource: 'enriched'
						}
					}
				]
			},
			value: 6
		},
		array_type: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '['
					},
					{
						type: 'FIELD',
						name: 'length',
						content: {
							type: 'SYMBOL',
							name: '_expression'
						}
					},
					{
						type: 'STRING',
						value: ']'
					},
					{
						type: 'FIELD',
						name: 'element',
						content: {
							type: 'SYMBOL',
							name: '_type'
						}
					}
				]
			},
			value: 0
		},
		implicit_length_array_type: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '['
				},
				{
					type: 'STRING',
					value: '...'
				},
				{
					type: 'STRING',
					value: ']'
				},
				{
					type: 'FIELD',
					name: 'element',
					content: {
						type: 'SYMBOL',
						name: '_type'
					}
				}
			]
		},
		slice_type: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '['
					},
					{
						type: 'STRING',
						value: ']'
					},
					{
						type: 'FIELD',
						name: 'element',
						content: {
							type: 'SYMBOL',
							name: '_type'
						}
					}
				]
			},
			value: 0
		},
		struct_type: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'struct'
				},
				{
					type: 'FIELD',
					name: 'field_declaration_list',
					content: {
						type: 'SYMBOL',
						name: 'field_declaration_list'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		negated_type: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '~'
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
			value: 0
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
							type: 'SYMBOL',
							name: 'field_declaration_list_group',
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
		field_declaration: {
			type: 'SEQ',
			members: [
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
											name: 'name',
											content: {
												type: 'SYMBOL',
												name: '_field_identifier'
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
															type: 'SYMBOL',
															name: '_field_identifier'
														}
													}
												]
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
							],
							annotations: {
								variantOf: 'field_declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'field_declaration_arm',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm',
								variantOf: 'field_declaration',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'FIELD',
					name: 'tag',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_string_literal'
							},
							{
								type: 'BLANK'
							}
						]
					}
				}
			]
		},
		interface_type: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'interface'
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
							name: 'interface_type_group',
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
		_interface_elem: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'method_elem',
					annotations: {
						variant: 'method_elem',
						variantOf: '_interface_elem',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'type_elem',
					annotations: {
						variant: 'type_elem',
						variantOf: '_interface_elem',
						definedBy: 'enrich'
					}
				}
			]
		},
		method_elem: {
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
					type: 'FIELD',
					name: 'parameters',
					content: {
						type: 'SYMBOL',
						name: 'parameter_list'
					}
				},
				{
					type: 'FIELD',
					name: 'result',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: 'parameter_list'
									},
									{
										type: 'SYMBOL',
										name: '_simple_type'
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
		type_elem: {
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
								value: '|'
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
		map_type: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: 'map'
					},
					{
						type: 'STRING',
						value: '['
					},
					{
						type: 'FIELD',
						name: 'key',
						content: {
							type: 'SYMBOL',
							name: '_type'
						}
					},
					{
						type: 'STRING',
						value: ']'
					},
					{
						type: 'FIELD',
						name: 'value',
						content: {
							type: 'SYMBOL',
							name: '_type'
						}
					}
				]
			},
			value: 0
		},
		channel_type: {
			type: 'PREC_LEFT',
			content: {
				type: 'CHOICE',
				members: [
					{
						type: 'SYMBOL',
						name: 'channel_type_bidirectional',
						annotations: {
							variant: 'bidirectional',
							variantOf: 'channel_type'
						}
					},
					{
						type: 'SYMBOL',
						name: 'channel_type_send_only',
						annotations: {
							variant: 'send_only',
							variantOf: 'channel_type'
						}
					},
					{
						type: 'PREC',
						content: {
							type: 'SYMBOL',
							name: 'channel_type_receive_only',
							annotations: {
								variant: 'receive_only',
								variantOf: 'channel_type'
							}
						},
						value: 6
					}
				]
			},
			value: 0
		},
		function_type: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: 'func'
					},
					{
						type: 'FIELD',
						name: 'parameters',
						content: {
							type: 'SYMBOL',
							name: 'parameter_list'
						}
					},
					{
						type: 'FIELD',
						name: 'result',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'CHOICE',
									members: [
										{
											type: 'SYMBOL',
											name: 'parameter_list'
										},
										{
											type: 'SYMBOL',
											name: '_simple_type'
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
			value: 0
		},
		block: {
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
							name: 'statement_list',
							content: {
								type: 'SYMBOL',
								name: 'statement_list'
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
		statement_list: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'statement_list_arm',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm',
						variantOf: 'statement_list',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'empty_labeled_statement',
					annotations: {
						variant: 'empty_labeled_statement',
						variantOf: 'statement_list',
						definedBy: 'enrich'
					}
				}
			]
		},
		_statement: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: '_declaration',
					annotations: {
						variant: 'declaration',
						variantOf: '_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: '_simple_statement',
					annotations: {
						variant: 'simple',
						variantOf: '_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'return_statement',
					annotations: {
						variant: 'return',
						variantOf: '_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'go_statement',
					annotations: {
						variant: 'go',
						variantOf: '_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'defer_statement',
					annotations: {
						variant: 'defer',
						variantOf: '_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'if_statement',
					annotations: {
						variant: 'if',
						variantOf: '_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'for_statement',
					annotations: {
						variant: 'for',
						variantOf: '_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'expression_switch_statement',
					annotations: {
						variant: 'expression_switch',
						variantOf: '_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'type_switch_statement',
					annotations: {
						variant: 'type_switch',
						variantOf: '_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'select_statement',
					annotations: {
						variant: 'select',
						variantOf: '_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'labeled_statement',
					annotations: {
						variant: 'labeled',
						variantOf: '_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'fallthrough_statement',
					annotations: {
						variant: 'fallthrough',
						variantOf: '_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'break_statement',
					annotations: {
						variant: 'break',
						variantOf: '_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'continue_statement',
					annotations: {
						variant: 'continue',
						variantOf: '_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'goto_statement',
					annotations: {
						variant: 'goto',
						variantOf: '_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'block',
					annotations: {
						variant: 'block',
						variantOf: '_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'empty_statement',
					annotations: {
						variant: 'empty',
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
		_simple_statement: {
			type: 'CHOICE',
			members: [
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
					name: 'send_statement',
					annotations: {
						variant: 'send',
						variantOf: '_simple_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'inc_statement',
					annotations: {
						variant: 'inc',
						variantOf: '_simple_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'dec_statement',
					annotations: {
						variant: 'dec',
						variantOf: '_simple_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'assignment_statement',
					annotations: {
						variant: 'assignment',
						variantOf: '_simple_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'short_var_declaration',
					annotations: {
						variant: 'short_var',
						variantOf: '_simple_statement',
						definedBy: 'enrich'
					}
				}
			]
		},
		expression_statement: {
			type: 'SYMBOL',
			name: '_expression'
		},
		send_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'channel',
					content: {
						type: 'SYMBOL',
						name: '_expression'
					}
				},
				{
					type: 'STRING',
					value: '<-'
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
		receive_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'receive_statement_group',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'group',
								variantOf: 'receive_statement',
								definedBy: 'enrich'
							}
						},
						{
							type: 'BLANK'
						}
					]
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
		inc_statement: {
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
					value: '++'
				}
			]
		},
		dec_statement: {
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
					value: '--'
				}
			]
		},
		assignment_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'left',
					content: {
						type: 'SYMBOL',
						name: 'expression_list'
					}
				},
				{
					type: 'FIELD',
					name: 'operator',
					content: {
						type: 'SYMBOL',
						name: '_assignment_statement_operator'
					}
				},
				{
					type: 'FIELD',
					name: 'right',
					content: {
						type: 'SYMBOL',
						name: 'expression_list'
					}
				}
			]
		},
		short_var_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'left',
					content: {
						type: 'SYMBOL',
						name: 'expression_list'
					}
				},
				{
					type: 'STRING',
					value: ':='
				},
				{
					type: 'FIELD',
					name: 'right',
					content: {
						type: 'SYMBOL',
						name: 'expression_list'
					}
				}
			]
		},
		labeled_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'label',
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
					name: 'statement',
					content: {
						type: 'SYMBOL',
						name: '_statement'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		empty_labeled_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'label',
					content: {
						type: 'SYMBOL',
						name: 'identifier'
					}
				},
				{
					type: 'STRING',
					value: ':'
				}
			]
		},
		fallthrough_statement: {
			type: 'PREC_LEFT',
			content: {
				type: 'STRING',
				value: 'fallthrough'
			},
			value: 0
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
				}
			]
		},
		goto_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'goto'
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
							name: 'expression_list',
							content: {
								type: 'SYMBOL',
								name: 'expression_list'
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
		go_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'go'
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
		defer_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'defer'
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
		if_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'if'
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
				},
				{
					type: 'FIELD',
					name: 'condition',
					content: {
						type: 'SYMBOL',
						name: '_expression'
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
							type: 'SYMBOL',
							name: '_if_statement_optional2',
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
		for_statement: {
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
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: '_expression',
									annotations: {
										variant: 'expression',
										variantOf: 'for_statement',
										definedBy: 'enrich'
									}
								},
								{
									type: 'SYMBOL',
									name: 'for_clause',
									annotations: {
										variant: 'for_clause',
										variantOf: 'for_statement',
										definedBy: 'enrich'
									}
								},
								{
									type: 'SYMBOL',
									name: 'range_clause',
									annotations: {
										variant: 'range_clause',
										variantOf: 'for_statement',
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
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'block'
					}
				}
			]
		},
		for_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'initializer',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_simple_statement'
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
					type: 'FIELD',
					name: 'condition',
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
					}
				},
				{
					type: 'STRING',
					value: ';'
				},
				{
					type: 'FIELD',
					name: 'update',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_simple_statement'
							},
							{
								type: 'BLANK'
							}
						]
					}
				}
			]
		},
		range_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'receive_statement_group',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'receive_statement_group',
								variantOf: 'range_clause',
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
					value: 'range'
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
		expression_switch_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'switch'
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
				},
				{
					type: 'FIELD',
					name: 'value',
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
					}
				},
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
									name: 'expression_case'
								},
								{
									type: 'SYMBOL',
									name: 'default_case'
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
		expression_case: {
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
						name: 'expression_list'
					}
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
							name: 'statement_list',
							content: {
								type: 'SYMBOL',
								name: 'statement_list'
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
		default_case: {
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
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'statement_list',
							content: {
								type: 'SYMBOL',
								name: 'statement_list'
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
		type_switch_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'switch'
				},
				{
					type: 'SYMBOL',
					name: '_type_switch_header'
				},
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
									name: 'type_case'
								},
								{
									type: 'SYMBOL',
									name: 'default_case'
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
		_type_switch_header: {
			type: 'SEQ',
			members: [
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
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '__type_switch_header_optional1',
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
					type: 'STRING',
					value: '('
				},
				{
					type: 'STRING',
					value: 'type'
				},
				{
					type: 'STRING',
					value: ')'
				}
			]
		},
		type_case: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'case'
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'SYMBOL',
								name: '_type'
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
											name: '_type'
										}
									]
								}
							}
						]
					}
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
							name: 'statement_list',
							content: {
								type: 'SYMBOL',
								name: 'statement_list'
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
		select_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'select'
				},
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
									name: 'communication_case'
								},
								{
									type: 'SYMBOL',
									name: 'default_case'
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
		communication_case: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'case'
				},
				{
					type: 'FIELD',
					name: 'communication',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'send_statement'
							},
							{
								type: 'SYMBOL',
								name: 'receive_statement'
							}
						]
					}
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
							name: 'statement_list',
							content: {
								type: 'SYMBOL',
								name: 'statement_list'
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
		_expression: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'unary_expression',
					annotations: {
						variant: 'unary',
						variantOf: '_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'binary_expression',
					annotations: {
						variant: 'binary',
						variantOf: '_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'selector_expression',
					annotations: {
						variant: 'selector',
						variantOf: '_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'index_expression',
					annotations: {
						variant: 'index',
						variantOf: '_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'slice_expression',
					annotations: {
						variant: 'slice',
						variantOf: '_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'call_expression',
					annotations: {
						variant: 'call',
						variantOf: '_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'type_assertion_expression',
					annotations: {
						variant: 'type_assertion',
						variantOf: '_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'type_conversion_expression',
					annotations: {
						variant: 'type_conversion',
						variantOf: '_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'type_instantiation_expression',
					annotations: {
						variant: 'type_instantiation',
						variantOf: '_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'identifier',
					annotations: {
						variant: 'identifier',
						variantOf: '_expression',
						definedBy: 'enrich'
					}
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
						value: 'make'
					},
					named: true,
					value: 'identifier'
				},
				{
					type: 'SYMBOL',
					name: 'composite_literal',
					annotations: {
						variant: 'composite',
						variantOf: '_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'func_literal',
					annotations: {
						variant: 'func',
						variantOf: '_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: '_string_literal',
					annotations: {
						variant: 'string',
						variantOf: '_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'int_literal',
					annotations: {
						variant: 'int',
						variantOf: '_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'float_literal',
					annotations: {
						variant: 'float',
						variantOf: '_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'imaginary_literal',
					annotations: {
						variant: 'imaginary',
						variantOf: '_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'rune_literal',
					annotations: {
						variant: 'rune',
						variantOf: '_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'nil',
					annotations: {
						variant: 'nil',
						variantOf: '_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'true',
					annotations: {
						variant: 'true',
						variantOf: '_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'false',
					annotations: {
						variant: 'false',
						variantOf: '_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'iota',
					annotations: {
						variant: 'iota',
						variantOf: '_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'parenthesized_expression',
					annotations: {
						variant: 'parenthesized',
						variantOf: '_expression',
						definedBy: 'enrich'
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
		call_expression: {
			type: 'PREC',
			content: {
				type: 'CHOICE',
				members: [
					{
						type: 'SYMBOL',
						name: 'call_expression_arm1',
						annotations: {
							symbolSource: 'group-lift',
							variant: 'arm1',
							variantOf: 'call_expression',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'call_expression_arm2',
						annotations: {
							symbolSource: 'group-lift',
							variant: 'arm2',
							variantOf: 'call_expression',
							definedBy: 'enrich'
						}
					}
				]
			},
			value: 7
		},
		variadic_argument: {
			type: 'PREC_RIGHT',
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
						value: '...'
					}
				]
			},
			value: 0
		},
		special_argument_list: {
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
							name: 'special_argument_list_group',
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
							type: 'FIELD',
							name: 'elements',
							content: {
								type: 'SYMBOL',
								name: 'argument_list_elements',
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
		selector_expression: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'operand',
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
							type: 'SYMBOL',
							name: '_field_identifier'
						}
					}
				]
			},
			value: 7
		},
		index_expression: {
			type: 'PREC',
			content: {
				type: 'PREC_DYNAMIC',
				content: {
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'operand',
							content: {
								type: 'SYMBOL',
								name: '_expression'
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
							}
						},
						{
							type: 'STRING',
							value: ']'
						}
					]
				},
				value: 1
			},
			value: 7
		},
		slice_expression: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'operand',
						content: {
							type: 'SYMBOL',
							name: '_expression'
						}
					},
					{
						type: 'STRING',
						value: '['
					},
					{
						type: 'CHOICE',
						members: [
							{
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
													name: '_expression'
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
										name: 'end',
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
										}
									}
								],
								annotations: {
									variantOf: 'slice_expression',
									definedBy: 'enrich'
								}
							},
							{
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
													name: '_expression'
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
										name: 'end',
										content: {
											type: 'SYMBOL',
											name: '_expression'
										}
									},
									{
										type: 'STRING',
										value: ':'
									},
									{
										type: 'FIELD',
										name: 'capacity',
										content: {
											type: 'SYMBOL',
											name: '_expression'
										}
									}
								],
								annotations: {
									variantOf: 'slice_expression',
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
			value: 7
		},
		type_assertion_expression: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'operand',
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
					}
				]
			},
			value: 7
		},
		type_conversion_expression: {
			type: 'PREC_DYNAMIC',
			content: {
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
						value: '('
					},
					{
						type: 'FIELD',
						name: 'operand',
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
					},
					{
						type: 'STRING',
						value: ')'
					}
				]
			},
			value: -1
		},
		type_instantiation_expression: {
			type: 'PREC_DYNAMIC',
			content: {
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
			value: -1
		},
		composite_literal: {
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
									name: 'map_type'
								},
								{
									type: 'SYMBOL',
									name: 'slice_type'
								},
								{
									type: 'SYMBOL',
									name: 'array_type'
								},
								{
									type: 'SYMBOL',
									name: 'implicit_length_array_type'
								},
								{
									type: 'SYMBOL',
									name: 'struct_type'
								},
								{
									type: 'SYMBOL',
									name: '_type_identifier'
								},
								{
									type: 'SYMBOL',
									name: 'generic_type'
								},
								{
									type: 'SYMBOL',
									name: 'qualified_type'
								}
							]
						}
					},
					{
						type: 'FIELD',
						name: 'body',
						content: {
							type: 'SYMBOL',
							name: 'literal_value'
						}
					}
				]
			},
			value: -1
		},
		literal_value: {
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
												name: 'literal_value_elements',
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
		literal_element: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: '_expression',
					annotations: {
						variant: 'expression',
						variantOf: 'literal_element',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'literal_value',
					annotations: {
						variant: 'literal_value',
						variantOf: 'literal_element',
						definedBy: 'enrich'
					}
				}
			]
		},
		keyed_element: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'key',
					content: {
						type: 'SYMBOL',
						name: 'literal_element'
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
						name: 'literal_element'
					}
				}
			]
		},
		func_literal: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'func'
				},
				{
					type: 'FIELD',
					name: 'parameters',
					content: {
						type: 'SYMBOL',
						name: 'parameter_list'
					}
				},
				{
					type: 'FIELD',
					name: 'result',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: 'parameter_list'
									},
									{
										type: 'SYMBOL',
										name: '_simple_type'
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
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'block'
					}
				}
			]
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
									value: '+'
								},
								{
									type: 'STRING',
									value: '-'
								},
								{
									type: 'STRING',
									value: '!'
								},
								{
									type: 'STRING',
									value: '^'
								},
								{
									type: 'STRING',
									value: '*'
								},
								{
									type: 'STRING',
									value: '&'
								},
								{
									type: 'STRING',
									value: '<-'
								}
							]
						}
					},
					{
						type: 'FIELD',
						name: 'operand',
						content: {
							type: 'SYMBOL',
							name: '_expression'
						}
					}
				]
			},
			value: 6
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
											value: '&'
										},
										{
											type: 'STRING',
											value: '&^'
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
											value: '|'
										},
										{
											type: 'STRING',
											value: '^'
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
					value: 1
				}
			]
		},
		qualified_type: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'package',
					content: {
						type: 'SYMBOL',
						name: '_package_identifier'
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
		identifier: {
			type: 'PATTERN',
			value: '[_\\p{XID_Start}][_\\p{XID_Continue}]*'
		},
		_type_identifier: {
			type: 'SYMBOL',
			name: 'identifier'
		},
		_field_identifier: {
			type: 'SYMBOL',
			name: 'identifier'
		},
		_package_identifier: {
			type: 'SYMBOL',
			name: 'identifier'
		},
		_string_literal: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'raw_string_literal',
					annotations: {
						variant: 'raw_string_literal',
						variantOf: '_string_literal',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'interpreted_string_literal',
					annotations: {
						variant: 'interpreted_string_literal',
						variantOf: '_string_literal',
						definedBy: 'enrich'
					}
				}
			]
		},
		raw_string_literal: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '`'
				},
				{
					type: 'ALIAS',
					named: true,
					value: 'raw_string_literal_content',
					content: {
						type: 'SYMBOL',
						name: '_raw_string_literal_content'
					}
				},
				{
					type: 'STRING',
					value: '`'
				}
			]
		},
		interpreted_string_literal: {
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
									named: true,
									value: 'interpreted_string_literal_content',
									content: {
										type: 'SYMBOL',
										name: '_interpreted_string_literal_content'
									}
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
		int_literal: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'int_literal_arm1',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm1',
						variantOf: 'int_literal'
					}
				},
				{
					type: 'SYMBOL',
					name: 'int_literal_arm2',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm2',
						variantOf: 'int_literal'
					}
				},
				{
					type: 'SYMBOL',
					name: 'int_literal_arm3',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm3',
						variantOf: 'int_literal',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'int_literal_arm4',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm4',
						variantOf: 'int_literal'
					}
				},
				{
					type: 'SYMBOL',
					name: 'int_literal_arm5',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm5',
						variantOf: 'int_literal'
					}
				}
			]
		},
		float_literal: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'float_literal_arm1',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm1',
						variantOf: 'float_literal'
					}
				},
				{
					type: 'SYMBOL',
					name: 'float_literal_arm2',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm2',
						variantOf: 'float_literal',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'float_literal_arm3',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm3',
						variantOf: 'float_literal'
					}
				},
				{
					type: 'SYMBOL',
					name: 'float_literal_arm4',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm4',
						variantOf: 'float_literal'
					}
				}
			]
		},
		imaginary_literal: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'imaginary_literal_arm1',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm1',
						variantOf: 'imaginary_literal',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'imaginary_literal_arm2',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm2',
						variantOf: 'imaginary_literal'
					}
				},
				{
					type: 'SYMBOL',
					name: 'imaginary_literal_arm3',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm3',
						variantOf: 'imaginary_literal'
					}
				},
				{
					type: 'SYMBOL',
					name: 'imaginary_literal_arm4',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm4',
						variantOf: 'imaginary_literal'
					}
				},
				{
					type: 'SYMBOL',
					name: 'imaginary_literal_arm5',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm5',
						variantOf: 'imaginary_literal'
					}
				},
				{
					type: 'SYMBOL',
					name: 'imaginary_literal_arm6',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm6',
						variantOf: 'imaginary_literal'
					}
				},
				{
					type: 'SYMBOL',
					name: 'imaginary_literal_arm7',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm7',
						variantOf: 'imaginary_literal'
					}
				},
				{
					type: 'SYMBOL',
					name: 'imaginary_literal_arm8',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm8',
						variantOf: 'imaginary_literal'
					}
				},
				{
					type: 'SYMBOL',
					name: 'imaginary_literal_arm9',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm9',
						variantOf: 'imaginary_literal'
					}
				}
			]
		},
		rune_literal: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'rune_literal_plain',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'plain',
						variantOf: 'rune_literal',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'rune_literal_escaped',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'escaped',
						variantOf: 'rune_literal'
					}
				}
			]
		},
		nil: {
			type: 'STRING',
			value: 'nil'
		},
		true: {
			type: 'STRING',
			value: 'true'
		},
		false: {
			type: 'STRING',
			value: 'false'
		},
		iota: {
			type: 'STRING',
			value: 'iota'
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
		_raw_string_literal_content: {
			type: 'TOKEN',
			content: {
				type: 'PREC',
				content: {
					type: 'PATTERN',
					value: '[^`]*'
				},
				value: 1
			}
		},
		_interpreted_string_literal_content: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'PREC',
				content: {
					type: 'PATTERN',
					value: '[^"\\n\\\\]+'
				},
				value: 1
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
						value: '[^xuU]'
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
						value: '\\d{2,3}'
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
						value: 'x[0-9a-fA-F]{2,}'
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
						value: 'U[0-9a-fA-F]{8}'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		int_literal_arm1: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '0'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'STRING',
								value: 'b'
							},
							{
								type: 'STRING',
								value: 'B'
							}
						]
					},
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
								value: '[01]'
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
													value: '_'
												},
												{
													type: 'BLANK'
												}
											]
										},
										{
											type: 'PATTERN',
											value: '[01]'
										}
									]
								}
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
		int_literal_arm2: {
			type: 'TOKEN',
			content: {
				type: 'STRING',
				value: '0'
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		int_literal_arm3: {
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
												value: '[0-9]'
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
																	value: '_'
																},
																{
																	type: 'BLANK'
																}
															]
														},
														{
															type: 'PATTERN',
															value: '[0-9]'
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
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		int_literal_arm4: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '0'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'CHOICE',
								members: [
									{
										type: 'STRING',
										value: 'o'
									},
									{
										type: 'STRING',
										value: 'O'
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
								value: '[0-7]'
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
													value: '_'
												},
												{
													type: 'BLANK'
												}
											]
										},
										{
											type: 'PATTERN',
											value: '[0-7]'
										}
									]
								}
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
		int_literal_arm5: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '0'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'STRING',
								value: 'x'
							},
							{
								type: 'STRING',
								value: 'X'
							}
						]
					},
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
								value: '[0-9a-fA-F]'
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
													value: '_'
												},
												{
													type: 'BLANK'
												}
											]
										},
										{
											type: 'PATTERN',
											value: '[0-9a-fA-F]'
										}
									]
								}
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
		float_literal_arm1: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'SEQ',
						members: [
							{
								type: 'PATTERN',
								value: '[0-9]'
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
													value: '_'
												},
												{
													type: 'BLANK'
												}
											]
										},
										{
											type: 'PATTERN',
											value: '[0-9]'
										}
									]
								}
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
								type: 'SEQ',
								members: [
									{
										type: 'PATTERN',
										value: '[0-9]'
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
															value: '_'
														},
														{
															type: 'BLANK'
														}
													]
												},
												{
													type: 'PATTERN',
													value: '[0-9]'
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
										type: 'CHOICE',
										members: [
											{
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
												value: '[0-9]'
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
																	value: '_'
																},
																{
																	type: 'BLANK'
																}
															]
														},
														{
															type: 'PATTERN',
															value: '[0-9]'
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
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		float_literal_arm2: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'SEQ',
						members: [
							{
								type: 'PATTERN',
								value: '[0-9]'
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
													value: '_'
												},
												{
													type: 'BLANK'
												}
											]
										},
										{
											type: 'PATTERN',
											value: '[0-9]'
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
								type: 'CHOICE',
								members: [
									{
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
										value: '[0-9]'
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
															value: '_'
														},
														{
															type: 'BLANK'
														}
													]
												},
												{
													type: 'PATTERN',
													value: '[0-9]'
												}
											]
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
		float_literal_arm3: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '.'
					},
					{
						type: 'SEQ',
						members: [
							{
								type: 'PATTERN',
								value: '[0-9]'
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
													value: '_'
												},
												{
													type: 'BLANK'
												}
											]
										},
										{
											type: 'PATTERN',
											value: '[0-9]'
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
										type: 'CHOICE',
										members: [
											{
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
												value: '[0-9]'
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
																	value: '_'
																},
																{
																	type: 'BLANK'
																}
															]
														},
														{
															type: 'PATTERN',
															value: '[0-9]'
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
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		float_literal_arm4: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'float_literal_arm4_arm1',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm1',
						variantOf: 'float_literal_arm4'
					}
				},
				{
					type: 'SYMBOL',
					name: 'float_literal_arm4_arm2',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm2',
						variantOf: 'float_literal_arm4',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'float_literal_arm4_arm3',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm3',
						variantOf: 'float_literal_arm4'
					}
				}
			],
			annotations: {
				tokenForm: true
			}
		},
		float_literal_arm4_arm1: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '0'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'STRING',
								value: 'x'
							},
							{
								type: 'STRING',
								value: 'X'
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
										value: '[0-9a-fA-F]'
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
															value: '_'
														},
														{
															type: 'BLANK'
														}
													]
												},
												{
													type: 'PATTERN',
													value: '[0-9a-fA-F]'
												}
											]
										}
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
										type: 'SEQ',
										members: [
											{
												type: 'PATTERN',
												value: '[0-9a-fA-F]'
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
																	value: '_'
																},
																{
																	type: 'BLANK'
																}
															]
														},
														{
															type: 'PATTERN',
															value: '[0-9a-fA-F]'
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
										value: 'p'
									},
									{
										type: 'STRING',
										value: 'P'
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
												value: '+'
											},
											{
												type: 'STRING',
												value: '-'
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
										type: 'PATTERN',
										value: '[0-9]'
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
															value: '_'
														},
														{
															type: 'BLANK'
														}
													]
												},
												{
													type: 'PATTERN',
													value: '[0-9]'
												}
											]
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
		float_literal_arm4_arm2: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '0'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'STRING',
								value: 'x'
							},
							{
								type: 'STRING',
								value: 'X'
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
										value: '[0-9a-fA-F]'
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
															value: '_'
														},
														{
															type: 'BLANK'
														}
													]
												},
												{
													type: 'PATTERN',
													value: '[0-9a-fA-F]'
												}
											]
										}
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
										value: 'p'
									},
									{
										type: 'STRING',
										value: 'P'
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
												value: '+'
											},
											{
												type: 'STRING',
												value: '-'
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
										type: 'PATTERN',
										value: '[0-9]'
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
															value: '_'
														},
														{
															type: 'BLANK'
														}
													]
												},
												{
													type: 'PATTERN',
													value: '[0-9]'
												}
											]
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
		float_literal_arm4_arm3: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '0'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'STRING',
								value: 'x'
							},
							{
								type: 'STRING',
								value: 'X'
							}
						]
					},
					{
						type: 'SEQ',
						members: [
							{
								type: 'STRING',
								value: '.'
							},
							{
								type: 'SEQ',
								members: [
									{
										type: 'PATTERN',
										value: '[0-9a-fA-F]'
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
															value: '_'
														},
														{
															type: 'BLANK'
														}
													]
												},
												{
													type: 'PATTERN',
													value: '[0-9a-fA-F]'
												}
											]
										}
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
										value: 'p'
									},
									{
										type: 'STRING',
										value: 'P'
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
												value: '+'
											},
											{
												type: 'STRING',
												value: '-'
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
										type: 'PATTERN',
										value: '[0-9]'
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
															value: '_'
														},
														{
															type: 'BLANK'
														}
													]
												},
												{
													type: 'PATTERN',
													value: '[0-9]'
												}
											]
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
		imaginary_literal_arm1: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'SEQ',
						members: [
							{
								type: 'PATTERN',
								value: '[0-9]'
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
													value: '_'
												},
												{
													type: 'BLANK'
												}
											]
										},
										{
											type: 'PATTERN',
											value: '[0-9]'
										}
									]
								}
							}
						]
					},
					{
						type: 'STRING',
						value: 'i'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		imaginary_literal_arm2: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'SEQ',
						members: [
							{
								type: 'STRING',
								value: '0'
							},
							{
								type: 'CHOICE',
								members: [
									{
										type: 'STRING',
										value: 'b'
									},
									{
										type: 'STRING',
										value: 'B'
									}
								]
							},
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
										value: '[01]'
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
															value: '_'
														},
														{
															type: 'BLANK'
														}
													]
												},
												{
													type: 'PATTERN',
													value: '[01]'
												}
											]
										}
									}
								]
							}
						]
					},
					{
						type: 'STRING',
						value: 'i'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		imaginary_literal_arm3: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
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
														value: '[0-9]'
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
																			value: '_'
																		},
																		{
																			type: 'BLANK'
																		}
																	]
																},
																{
																	type: 'PATTERN',
																	value: '[0-9]'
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
					},
					{
						type: 'STRING',
						value: 'i'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		imaginary_literal_arm4: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'SEQ',
						members: [
							{
								type: 'STRING',
								value: '0'
							},
							{
								type: 'CHOICE',
								members: [
									{
										type: 'CHOICE',
										members: [
											{
												type: 'STRING',
												value: 'o'
											},
											{
												type: 'STRING',
												value: 'O'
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
										value: '[0-7]'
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
															value: '_'
														},
														{
															type: 'BLANK'
														}
													]
												},
												{
													type: 'PATTERN',
													value: '[0-7]'
												}
											]
										}
									}
								]
							}
						]
					},
					{
						type: 'STRING',
						value: 'i'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		imaginary_literal_arm5: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'SEQ',
						members: [
							{
								type: 'STRING',
								value: '0'
							},
							{
								type: 'CHOICE',
								members: [
									{
										type: 'STRING',
										value: 'x'
									},
									{
										type: 'STRING',
										value: 'X'
									}
								]
							},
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
										value: '[0-9a-fA-F]'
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
															value: '_'
														},
														{
															type: 'BLANK'
														}
													]
												},
												{
													type: 'PATTERN',
													value: '[0-9a-fA-F]'
												}
											]
										}
									}
								]
							}
						]
					},
					{
						type: 'STRING',
						value: 'i'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		imaginary_literal_arm6: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'SEQ',
						members: [
							{
								type: 'SEQ',
								members: [
									{
										type: 'PATTERN',
										value: '[0-9]'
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
															value: '_'
														},
														{
															type: 'BLANK'
														}
													]
												},
												{
													type: 'PATTERN',
													value: '[0-9]'
												}
											]
										}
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
										type: 'SEQ',
										members: [
											{
												type: 'PATTERN',
												value: '[0-9]'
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
																	value: '_'
																},
																{
																	type: 'BLANK'
																}
															]
														},
														{
															type: 'PATTERN',
															value: '[0-9]'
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
												type: 'CHOICE',
												members: [
													{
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
														value: '[0-9]'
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
																			value: '_'
																		},
																		{
																			type: 'BLANK'
																		}
																	]
																},
																{
																	type: 'PATTERN',
																	value: '[0-9]'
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
					},
					{
						type: 'STRING',
						value: 'i'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		imaginary_literal_arm7: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'SEQ',
						members: [
							{
								type: 'SEQ',
								members: [
									{
										type: 'PATTERN',
										value: '[0-9]'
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
															value: '_'
														},
														{
															type: 'BLANK'
														}
													]
												},
												{
													type: 'PATTERN',
													value: '[0-9]'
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
										type: 'CHOICE',
										members: [
											{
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
												value: '[0-9]'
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
																	value: '_'
																},
																{
																	type: 'BLANK'
																}
															]
														},
														{
															type: 'PATTERN',
															value: '[0-9]'
														}
													]
												}
											}
										]
									}
								]
							}
						]
					},
					{
						type: 'STRING',
						value: 'i'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		imaginary_literal_arm8: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'SEQ',
						members: [
							{
								type: 'STRING',
								value: '.'
							},
							{
								type: 'SEQ',
								members: [
									{
										type: 'PATTERN',
										value: '[0-9]'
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
															value: '_'
														},
														{
															type: 'BLANK'
														}
													]
												},
												{
													type: 'PATTERN',
													value: '[0-9]'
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
												type: 'CHOICE',
												members: [
													{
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
														value: '[0-9]'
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
																			value: '_'
																		},
																		{
																			type: 'BLANK'
																		}
																	]
																},
																{
																	type: 'PATTERN',
																	value: '[0-9]'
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
					},
					{
						type: 'STRING',
						value: 'i'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		imaginary_literal_arm9: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'imaginary_literal_arm9_arm1',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm1',
						variantOf: 'imaginary_literal_arm9'
					}
				},
				{
					type: 'SYMBOL',
					name: 'imaginary_literal_arm9_arm2',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm2',
						variantOf: 'imaginary_literal_arm9',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'imaginary_literal_arm9_arm3',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm3',
						variantOf: 'imaginary_literal_arm9'
					}
				}
			],
			annotations: {
				tokenForm: true
			}
		},
		imaginary_literal_arm9_arm1: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'SEQ',
						members: [
							{
								type: 'STRING',
								value: '0'
							},
							{
								type: 'CHOICE',
								members: [
									{
										type: 'STRING',
										value: 'x'
									},
									{
										type: 'STRING',
										value: 'X'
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
												value: '[0-9a-fA-F]'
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
																	value: '_'
																},
																{
																	type: 'BLANK'
																}
															]
														},
														{
															type: 'PATTERN',
															value: '[0-9a-fA-F]'
														}
													]
												}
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
												type: 'SEQ',
												members: [
													{
														type: 'PATTERN',
														value: '[0-9a-fA-F]'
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
																			value: '_'
																		},
																		{
																			type: 'BLANK'
																		}
																	]
																},
																{
																	type: 'PATTERN',
																	value: '[0-9a-fA-F]'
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
												value: 'p'
											},
											{
												type: 'STRING',
												value: 'P'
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
														value: '+'
													},
													{
														type: 'STRING',
														value: '-'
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
												type: 'PATTERN',
												value: '[0-9]'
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
																	value: '_'
																},
																{
																	type: 'BLANK'
																}
															]
														},
														{
															type: 'PATTERN',
															value: '[0-9]'
														}
													]
												}
											}
										]
									}
								]
							}
						]
					},
					{
						type: 'STRING',
						value: 'i'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		imaginary_literal_arm9_arm2: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'SEQ',
						members: [
							{
								type: 'STRING',
								value: '0'
							},
							{
								type: 'CHOICE',
								members: [
									{
										type: 'STRING',
										value: 'x'
									},
									{
										type: 'STRING',
										value: 'X'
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
												value: '[0-9a-fA-F]'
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
																	value: '_'
																},
																{
																	type: 'BLANK'
																}
															]
														},
														{
															type: 'PATTERN',
															value: '[0-9a-fA-F]'
														}
													]
												}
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
												value: 'p'
											},
											{
												type: 'STRING',
												value: 'P'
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
														value: '+'
													},
													{
														type: 'STRING',
														value: '-'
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
												type: 'PATTERN',
												value: '[0-9]'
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
																	value: '_'
																},
																{
																	type: 'BLANK'
																}
															]
														},
														{
															type: 'PATTERN',
															value: '[0-9]'
														}
													]
												}
											}
										]
									}
								]
							}
						]
					},
					{
						type: 'STRING',
						value: 'i'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		imaginary_literal_arm9_arm3: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'SEQ',
						members: [
							{
								type: 'STRING',
								value: '0'
							},
							{
								type: 'CHOICE',
								members: [
									{
										type: 'STRING',
										value: 'x'
									},
									{
										type: 'STRING',
										value: 'X'
									}
								]
							},
							{
								type: 'SEQ',
								members: [
									{
										type: 'STRING',
										value: '.'
									},
									{
										type: 'SEQ',
										members: [
											{
												type: 'PATTERN',
												value: '[0-9a-fA-F]'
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
																	value: '_'
																},
																{
																	type: 'BLANK'
																}
															]
														},
														{
															type: 'PATTERN',
															value: '[0-9a-fA-F]'
														}
													]
												}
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
												value: 'p'
											},
											{
												type: 'STRING',
												value: 'P'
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
														value: '+'
													},
													{
														type: 'STRING',
														value: '-'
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
												type: 'PATTERN',
												value: '[0-9]'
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
																	value: '_'
																},
																{
																	type: 'BLANK'
																}
															]
														},
														{
															type: 'PATTERN',
															value: '[0-9]'
														}
													]
												}
											}
										]
									}
								]
							}
						]
					},
					{
						type: 'STRING',
						value: 'i'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		rune_literal_arm1: {
			type: 'BLANK'
		},
		rune_literal_arm2: {
			type: 'BLANK'
		},
		rune_literal_arm2_arm1: {
			type: 'BLANK'
		},
		rune_literal_arm2_arm2: {
			type: 'BLANK'
		},
		rune_literal_arm2_arm3: {
			type: 'BLANK'
		},
		rune_literal_arm2_arm4: {
			type: 'BLANK'
		},
		rune_literal_arm2_arm5: {
			type: 'BLANK'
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
						value: '.*'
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
		source_file_arm1: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: '_statement'
				},
				{
					type: 'FIELD',
					name: 'terminator',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'source_file_text'
							},
							{
								type: 'STRING',
								value: ';'
							},
							{
								type: 'STRING',
								value: '\u0000'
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
		source_file_arm2: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: '_top_level_declaration'
				},
				{
					type: 'FIELD',
					name: 'terminator',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'source_file_text'
							},
							{
								type: 'STRING',
								value: ';'
							},
							{
								type: 'STRING',
								value: '\u0000'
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
		import_specs: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: 'import_spec'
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
										type: 'SYMBOL',
										name: 'source_file_text',
										annotations: {
											variantOf: 'import_specs',
											definedBy: 'enrich'
										}
									},
									{
										type: 'STRING',
										value: ';',
										annotations: {
											variantOf: 'import_specs',
											definedBy: 'enrich'
										}
									},
									{
										type: 'STRING',
										value: '\u0000',
										annotations: {
											variantOf: 'import_specs',
											definedBy: 'enrich'
										}
									}
								]
							},
							{
								type: 'FIELD',
								name: 'item',
								content: {
									type: 'SYMBOL',
									name: 'import_spec'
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
		_var_spec_optional1: {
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
						name: 'expression_list'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		type_parameter_declarations: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: 'type_parameter_declaration'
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
									name: 'type_parameter_declaration'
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
		parameter_list_elements: {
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
								name: 'parameter_declaration'
							},
							{
								type: 'SYMBOL',
								name: 'variadic_parameter_declaration'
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
											name: 'parameter_declaration'
										},
										{
											type: 'SYMBOL',
											name: 'variadic_parameter_declaration'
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
		_parameter_declaration_optional1: {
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
									type: 'SYMBOL',
									name: 'identifier'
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
		type_declaration_elements: {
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
								name: 'type_spec'
							},
							{
								type: 'SYMBOL',
								name: 'type_alias'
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
										type: 'SYMBOL',
										name: 'source_file_text',
										annotations: {
											variantOf: 'type_declaration_elements',
											definedBy: 'enrich'
										}
									},
									{
										type: 'STRING',
										value: ';',
										annotations: {
											variantOf: 'type_declaration_elements',
											definedBy: 'enrich'
										}
									},
									{
										type: 'STRING',
										value: '\u0000',
										annotations: {
											variantOf: 'type_declaration_elements',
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
											name: 'type_spec'
										},
										{
											type: 'SYMBOL',
											name: 'type_alias'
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
		type_elems: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: 'type_elem'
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
									name: 'type_elem'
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
		field_declarations: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: 'field_declaration'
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
										type: 'SYMBOL',
										name: 'source_file_text',
										annotations: {
											variantOf: 'field_declarations',
											definedBy: 'enrich'
										}
									},
									{
										type: 'STRING',
										value: ';',
										annotations: {
											variantOf: 'field_declarations',
											definedBy: 'enrich'
										}
									},
									{
										type: 'STRING',
										value: '\u0000',
										annotations: {
											variantOf: 'field_declarations',
											definedBy: 'enrich'
										}
									}
								]
							},
							{
								type: 'FIELD',
								name: 'item',
								content: {
									type: 'SYMBOL',
									name: 'field_declaration'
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
		interface_elems: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: '_interface_elem'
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
										type: 'SYMBOL',
										name: 'source_file_text',
										annotations: {
											variantOf: 'interface_elems',
											definedBy: 'enrich'
										}
									},
									{
										type: 'STRING',
										value: ';',
										annotations: {
											variantOf: 'interface_elems',
											definedBy: 'enrich'
										}
									},
									{
										type: 'STRING',
										value: '\u0000',
										annotations: {
											variantOf: 'interface_elems',
											definedBy: 'enrich'
										}
									}
								]
							},
							{
								type: 'FIELD',
								name: 'item',
								content: {
									type: 'SYMBOL',
									name: '_interface_elem'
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
		statements: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: '_statement'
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
										type: 'SYMBOL',
										name: 'source_file_text',
										annotations: {
											variantOf: 'statements',
											definedBy: 'enrich'
										}
									},
									{
										type: 'STRING',
										value: ';',
										annotations: {
											variantOf: 'statements',
											definedBy: 'enrich'
										}
									},
									{
										type: 'STRING',
										value: '\u0000',
										annotations: {
											variantOf: 'statements',
											definedBy: 'enrich'
										}
									}
								]
							},
							{
								type: 'FIELD',
								name: 'item',
								content: {
									type: 'SYMBOL',
									name: '_statement'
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
		_if_statement_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'initializer',
					content: {
						type: 'SYMBOL',
						name: '_simple_statement'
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
		_if_statement_optional2: {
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
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'block'
							},
							{
								type: 'SYMBOL',
								name: 'if_statement'
							}
						]
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		__type_switch_header_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'alias',
					content: {
						type: 'SYMBOL',
						name: 'expression_list'
					}
				},
				{
					type: 'STRING',
					value: ':='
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
										value: 'make'
									},
									named: true,
									value: 'identifier'
								}
							]
						}
					},
					{
						type: 'FIELD',
						name: 'arguments',
						content: {
							type: 'SYMBOL',
							name: 'special_argument_list'
						}
					}
				]
			},
			value: 7,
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
							type: 'SYMBOL',
							name: '_expression'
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
							name: 'argument_list'
						}
					}
				]
			},
			value: 7,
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
								name: '_expression'
							},
							{
								type: 'SYMBOL',
								name: 'variadic_argument'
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
											name: '_expression'
										},
										{
											type: 'SYMBOL',
											name: 'variadic_argument'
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
		literal_value_elements: {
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
								name: 'literal_element'
							},
							{
								type: 'SYMBOL',
								name: 'keyed_element'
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
											name: 'literal_element'
										},
										{
											type: 'SYMBOL',
											name: 'keyed_element'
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
		import_spec_list_arm: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'source_file_text',
					annotations: {
						variantOf: 'import_spec_list_arm',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: ';',
					annotations: {
						variantOf: 'import_spec_list_arm',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '\u0000',
					annotations: {
						variantOf: 'import_spec_list_arm',
						definedBy: 'enrich'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		import_spec_list_group: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: 'import_specs',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'import_specs',
						variantOf: 'import_spec_list_group',
						definedBy: 'enrich'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'import_spec_list_arm',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'import_spec_list_arm',
								variantOf: 'import_spec_list_group',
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
		const_declaration_arm: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'SYMBOL',
								name: 'const_spec'
							},
							{
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: 'source_file_text',
										annotations: {
											variantOf: 'const_declaration_arm',
											definedBy: 'enrich'
										}
									},
									{
										type: 'STRING',
										value: ';',
										annotations: {
											variantOf: 'const_declaration_arm',
											definedBy: 'enrich'
										}
									},
									{
										type: 'STRING',
										value: '\u0000',
										annotations: {
											variantOf: 'const_declaration_arm',
											definedBy: 'enrich'
										}
									}
								]
							}
						]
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
		const_spec_group: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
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
							name: 'expression_list'
						}
					}
				]
			},
			value: 0,
			annotations: {
				hoisted: true
			}
		},
		var_spec_arm: {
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
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_var_spec_optional1',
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
		type_declaration_group: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'elements',
					content: {
						type: 'SYMBOL',
						name: 'type_declaration_elements',
						annotations: {
							symbolSource: 'group-lift'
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
							name: 'import_spec_list_arm',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'import_spec_list_arm',
								variantOf: 'type_declaration_group',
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
		type_declaration_arm: {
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
							name: 'type_declaration_group',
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
			],
			annotations: {
				hoisted: true
			}
		},
		field_declaration_list_group: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: 'field_declarations',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'field_declarations',
						variantOf: 'field_declaration_list_group',
						definedBy: 'enrich'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'import_spec_list_arm',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'import_spec_list_arm',
								variantOf: 'field_declaration_list_group',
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
		field_declaration_arm: {
			type: 'FIELD',
			name: 'type',
			content: {
				type: 'CHOICE',
				members: [
					{
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_pointer_type_field_declaration_arm'
						},
						named: true,
						value: 'pointer_type'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_type_identifier'
							},
							{
								type: 'SYMBOL',
								name: 'qualified_type'
							},
							{
								type: 'SYMBOL',
								name: 'generic_type'
							}
						]
					}
				]
			},
			annotations: {
				fieldSource: 'override'
			}
		},
		interface_type_group: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: 'interface_elems',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'interface_elems',
						variantOf: 'interface_type_group',
						definedBy: 'enrich'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'import_spec_list_arm',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'import_spec_list_arm',
								variantOf: 'interface_type_group',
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
		statement_list_group: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'source_file_text',
							annotations: {
								variantOf: 'statement_list_group',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: ';',
							annotations: {
								variantOf: 'statement_list_group',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: '\u0000',
							annotations: {
								variantOf: 'statement_list_group',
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
							name: 'empty_labeled_statement'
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
		statement_list_arm: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: 'statements',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'statements',
						variantOf: 'statement_list_arm',
						definedBy: 'enrich'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'statement_list_group',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'statement_list_group',
								variantOf: 'statement_list_arm',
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
		receive_statement_group: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'left',
					content: {
						type: 'SYMBOL',
						name: 'expression_list'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: '=',
							annotations: {
								variantOf: 'receive_statement_group',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: ':=',
							annotations: {
								variantOf: 'receive_statement_group',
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
		special_argument_list_group: {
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
			],
			annotations: {
				hoisted: true
			}
		},
		_assignment_statement_operator: {
			type: 'CHOICE',
			members: [
				{
					type: 'STRING',
					value: '*=',
					annotations: {
						variantOf: '_assignment_statement_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '/=',
					annotations: {
						variantOf: '_assignment_statement_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '%=',
					annotations: {
						variantOf: '_assignment_statement_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '<<=',
					annotations: {
						variantOf: '_assignment_statement_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '>>=',
					annotations: {
						variantOf: '_assignment_statement_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '&=',
					annotations: {
						variantOf: '_assignment_statement_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '&^=',
					annotations: {
						variantOf: '_assignment_statement_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '+=',
					annotations: {
						variantOf: '_assignment_statement_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '-=',
					annotations: {
						variantOf: '_assignment_statement_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '|=',
					annotations: {
						variantOf: '_assignment_statement_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '^=',
					annotations: {
						variantOf: '_assignment_statement_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '=',
					annotations: {
						variantOf: '_assignment_statement_operator',
						definedBy: 'enrich'
					}
				}
			]
		},
		channel_type_bidirectional: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: 'chan'
					},
					{
						type: 'FIELD',
						name: 'value',
						content: {
							type: 'SYMBOL',
							name: '_type'
						}
					}
				],
				annotations: {
					variantOf: 'channel_type',
					definedBy: 'enrich',
					hoisted: true
				}
			},
			value: 0
		},
		channel_type_send_only: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: 'chan'
					},
					{
						type: 'STRING',
						value: '<-'
					},
					{
						type: 'FIELD',
						name: 'value',
						content: {
							type: 'SYMBOL',
							name: '_type'
						}
					}
				],
				annotations: {
					variantOf: 'channel_type',
					definedBy: 'enrich',
					hoisted: true
				}
			},
			value: 0
		},
		channel_type_receive_only: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '<-'
					},
					{
						type: 'STRING',
						value: 'chan'
					},
					{
						type: 'FIELD',
						name: 'value',
						content: {
							type: 'SYMBOL',
							name: '_type'
						}
					}
				],
				annotations: {
					variantOf: 'channel_type',
					definedBy: 'enrich',
					hoisted: true
				}
			},
			value: 6
		},
		rune_literal_plain: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: "'"
					},
					{
						type: 'PATTERN',
						value: "[^'\\\\]"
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
		rune_literal_escaped: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'rune_literal_escaped_hex_byte',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'hex_byte',
						variantOf: 'rune_literal_escaped',
						default: true
					}
				},
				{
					type: 'SYMBOL',
					name: 'rune_literal_escaped_octal_byte',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'octal_byte',
						variantOf: 'rune_literal_escaped'
					}
				},
				{
					type: 'SYMBOL',
					name: 'rune_literal_escaped_little_u',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'little_u',
						variantOf: 'rune_literal_escaped'
					}
				},
				{
					type: 'SYMBOL',
					name: 'rune_literal_escaped_big_u',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'big_u',
						variantOf: 'rune_literal_escaped'
					}
				},
				{
					type: 'SYMBOL',
					name: 'rune_literal_escaped_char',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'char',
						variantOf: 'rune_literal_escaped'
					}
				}
			],
			annotations: {
				tokenForm: true
			}
		},
		rune_literal_escaped_hex_byte: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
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
		rune_literal_escaped_octal_byte: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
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
									value: '[0-7]{3}'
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
		rune_literal_escaped_little_u: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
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
		rune_literal_escaped_big_u: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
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
									value: 'U[0-9a-fA-F]{8}'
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
		rune_literal_escaped_char: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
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
								type: 'SEQ',
								members: [
									{
										type: 'CHOICE',
										members: [
											{
												type: 'STRING',
												value: 'a'
											},
											{
												type: 'STRING',
												value: 'b'
											},
											{
												type: 'STRING',
												value: 'f'
											},
											{
												type: 'STRING',
												value: 'n'
											},
											{
												type: 'STRING',
												value: 'r'
											},
											{
												type: 'STRING',
												value: 't'
											},
											{
												type: 'STRING',
												value: 'v'
											},
											{
												type: 'STRING',
												value: '\\'
											},
											{
												type: 'STRING',
												value: "'"
											},
											{
												type: 'STRING',
												value: '"'
											}
										]
									}
								]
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
		_kw_terminator: {
			type: 'BLANK'
		},
		_kw_type: {
			type: 'BLANK'
		},
		_kw_expression: {
			type: 'BLANK'
		},
		_kw_trailing_comma: {
			type: 'STRING',
			value: ','
		},
		_pointer_type_field_declaration_arm: {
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
									name: '_type_identifier'
								},
								{
									type: 'SYMBOL',
									name: 'qualified_type'
								},
								{
									type: 'SYMBOL',
									name: 'generic_type'
								}
							]
						},
						annotations: {
							fieldSource: 'enriched'
						}
					}
				]
			},
			value: 6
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

export type GoEnrichedShape = typeof goEnrichedShape;
