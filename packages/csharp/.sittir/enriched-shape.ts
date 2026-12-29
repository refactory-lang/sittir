export const csharpEnrichedShape = {
	name: 'csharp',
	rules: {
		compilation_unit: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'shebang_directive',
							content: {
								type: 'SYMBOL',
								name: 'shebang_directive'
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
					name: 'top_level_items',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_top_level_item'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		_top_level_item: {
			type: 'PREC',
			content: {
				type: 'CHOICE',
				members: [
					{
						type: 'SYMBOL',
						name: '_top_level_item_no_statement',
						annotations: {
							variant: 'no_statement',
							variantOf: '_top_level_item',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'global_statement',
						annotations: {
							variant: 'global_statement',
							variantOf: '_top_level_item',
							definedBy: 'enrich'
						}
					}
				]
			},
			value: 2
		},
		_top_level_item_no_statement: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'extern_alias_directive',
					annotations: {
						variant: 'extern_alias_directive',
						variantOf: '_top_level_item_no_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'using_directive',
					annotations: {
						variant: 'using_directive',
						variantOf: '_top_level_item_no_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'global_attribute',
					annotations: {
						variant: 'global_attribute',
						variantOf: '_top_level_item_no_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'preproc_if_in_top_level',
					annotations: {
						variant: 'preproc_if_in_top_level',
						variantOf: '_top_level_item_no_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: '_namespace_member_declaration',
					annotations: {
						variant: 'namespace_member_declaration',
						variantOf: '_top_level_item_no_statement',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'file_scoped_namespace_declaration',
					annotations: {
						variant: 'file_scoped_namespace_declaration',
						variantOf: '_top_level_item_no_statement',
						definedBy: 'enrich'
					}
				}
			]
		},
		global_statement: {
			type: 'PREC',
			content: {
				type: 'SYMBOL',
				name: 'statement'
			},
			value: 1
		},
		extern_alias_directive: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'extern'
				},
				{
					type: 'STRING',
					value: 'alias'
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
					value: ';'
				}
			]
		},
		using_directive: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'global',
							content: {
								type: 'SYMBOL',
								name: '_kw_global'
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
					value: 'using'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'using_directive_arm',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm',
								variantOf: 'using_directive',
								definedBy: 'enrich'
							}
						},
						{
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
													name: '_kw_static'
												},
												{
													type: 'SYMBOL',
													name: '_kw_unsafe'
												}
											]
										}
									},
									annotations: {
										fieldSource: 'enriched'
									}
								},
								{
									type: 'SYMBOL',
									name: '_name'
								}
							],
							annotations: {
								variantOf: 'using_directive',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'STRING',
					value: ';'
				}
			]
		},
		global_attribute: {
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
							type: 'STRING',
							value: 'assembly',
							annotations: {
								variantOf: 'global_attribute',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: 'module',
							annotations: {
								variantOf: 'global_attribute',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'STRING',
					value: ':'
				},
				{
					type: 'SYMBOL',
					name: 'attributes',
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
		attribute: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: '_name'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'attribute_argument_list',
							content: {
								type: 'SYMBOL',
								name: 'attribute_argument_list'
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
		attribute_argument_list: {
			type: 'PREC',
			content: {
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
								name: '_attribute_argument_list_optional1',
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
			value: -1
		},
		attribute_argument: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'PREC',
								content: {
									type: 'SYMBOL',
									name: 'attribute_argument_arm',
									annotations: {
										symbolSource: 'group-lift',
										variant: 'arm',
										variantOf: 'attribute_argument',
										definedBy: 'enrich'
									}
								},
								value: 1
							},
							{
								type: 'BLANK'
							}
						]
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
			value: -1
		},
		attribute_list: {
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
							name: 'attribute_target_specifier',
							content: {
								type: 'SYMBOL',
								name: 'attribute_target_specifier'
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
					name: 'attributes',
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
		_attribute_list: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'attribute_list',
					annotations: {
						variant: 'attribute_list',
						variantOf: '_attribute_list',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'preproc_if_in_attribute_list',
					annotations: {
						variant: 'preproc_if_in',
						variantOf: '_attribute_list',
						definedBy: 'enrich'
					}
				}
			]
		},
		attribute_target_specifier: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: 'field',
							annotations: {
								variantOf: 'attribute_target_specifier',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: 'event',
							annotations: {
								variantOf: 'attribute_target_specifier',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: 'method',
							annotations: {
								variantOf: 'attribute_target_specifier',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: 'param',
							annotations: {
								variantOf: 'attribute_target_specifier',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: 'property',
							annotations: {
								variantOf: 'attribute_target_specifier',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: 'return',
							annotations: {
								variantOf: 'attribute_target_specifier',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: 'type',
							annotations: {
								variantOf: 'attribute_target_specifier',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: 'typevar',
							annotations: {
								variantOf: 'attribute_target_specifier',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'STRING',
					value: ':'
				}
			]
		},
		_namespace_member_declaration: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'namespace_declaration',
					annotations: {
						variant: 'namespace_declaration',
						variantOf: '_namespace_member_declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'type_declaration',
					annotations: {
						variant: 'type_declaration',
						variantOf: '_namespace_member_declaration',
						definedBy: 'enrich'
					}
				}
			]
		},
		namespace_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'namespace'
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
						name: 'declaration_list'
					}
				},
				{
					type: 'SYMBOL',
					name: '_optional_semi'
				}
			]
		},
		file_scoped_namespace_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'namespace'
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
					type: 'STRING',
					value: ';'
				}
			]
		},
		type_declaration: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'class_declaration',
					annotations: {
						variant: 'class',
						variantOf: 'type_declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'struct_declaration',
					annotations: {
						variant: 'struct',
						variantOf: 'type_declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'enum_declaration',
					annotations: {
						variant: 'enum',
						variantOf: 'type_declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'interface_declaration',
					annotations: {
						variant: 'interface',
						variantOf: 'type_declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'delegate_declaration',
					annotations: {
						variant: 'delegate',
						variantOf: 'type_declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'record_declaration',
					annotations: {
						variant: 'record',
						variantOf: 'type_declaration',
						definedBy: 'enrich'
					}
				}
			]
		},
		class_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: '_class_declaration_initializer'
				},
				{
					type: 'SYMBOL',
					name: '_declaration_list_body'
				}
			]
		},
		_class_declaration_initializer: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'attribute_lists',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_attribute_list'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'modifier'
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
						name: 'identifier'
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
									name: 'type_parameter_list'
								},
								{
									type: 'SYMBOL',
									name: 'parameter_list'
								},
								{
									type: 'SYMBOL',
									name: 'base_list'
								}
							]
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'type_parameter_constraints_clause'
					}
				}
			]
		},
		struct_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: '_struct_declaration_initializer'
				},
				{
					type: 'SYMBOL',
					name: '_declaration_list_body'
				}
			]
		},
		_struct_declaration_initializer: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'attribute_lists',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_attribute_list'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'modifier'
					}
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
					type: 'STRING',
					value: 'struct'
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
					name: 'elements',
					content: {
						type: 'REPEAT',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'type_parameter_list'
								},
								{
									type: 'SYMBOL',
									name: 'parameter_list'
								},
								{
									type: 'SYMBOL',
									name: 'base_list'
								}
							]
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'type_parameter_constraints_clause'
					}
				}
			]
		},
		enum_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: '_enum_declaration_initializer'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SEQ',
							members: [
								{
									type: 'FIELD',
									name: 'body',
									content: {
										type: 'SYMBOL',
										name: 'enum_member_declaration_list'
									}
								},
								{
									type: 'SYMBOL',
									name: '_optional_semi'
								}
							],
							annotations: {
								variantOf: 'enum_declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: ';',
							annotations: {
								variantOf: 'enum_declaration',
								definedBy: 'enrich'
							}
						}
					]
				}
			]
		},
		_enum_declaration_initializer: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'attribute_lists',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_attribute_list'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'modifier'
					}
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
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'base_list'
						},
						{
							type: 'BLANK'
						}
					]
				}
			]
		},
		enum_member_declaration_list: {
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
								name: 'enum_member_declaration_list_elements',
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
		enum_member_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'attribute_lists',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_attribute_list'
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
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_enum_member_declaration_optional1',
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
		interface_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: '_interface_declaration_initializer'
				},
				{
					type: 'SYMBOL',
					name: '_declaration_list_body'
				}
			]
		},
		_interface_declaration_initializer: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'attribute_lists',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_attribute_list'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'modifier'
					}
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
								name: 'type_parameter_list'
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
							name: 'base_list'
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'type_parameter_constraints_clause'
					}
				}
			]
		},
		delegate_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: '_delegate_declaration_initializer'
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'type_parameter_constraints_clause'
					}
				},
				{
					type: 'STRING',
					value: ';'
				}
			]
		},
		_delegate_declaration_initializer: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'attribute_lists',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_attribute_list'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'modifier'
					}
				},
				{
					type: 'STRING',
					value: 'delegate'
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
				}
			]
		},
		record_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: '_record_declaration_initializer'
				},
				{
					type: 'SYMBOL',
					name: '_declaration_list_body'
				}
			]
		},
		_record_declaration_initializer: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'attribute_lists',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_attribute_list'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'modifier'
					}
				},
				{
					type: 'STRING',
					value: 'record'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'CHOICE',
							members: [
								{
									type: 'STRING',
									value: 'class',
									annotations: {
										variantOf: 'record_declaration',
										definedBy: 'enrich'
									}
								},
								{
									type: 'STRING',
									value: 'struct',
									annotations: {
										variantOf: 'record_declaration',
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
						name: 'identifier'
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
									name: 'type_parameter_list'
								},
								{
									type: 'SYMBOL',
									name: 'parameter_list'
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
							name: 'record_base'
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'type_parameter_constraints_clause'
					}
				}
			]
		},
		record_base: {
			type: 'CHOICE',
			members: [
				{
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
									name: 'name',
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
												name: 'name',
												content: {
													type: 'SYMBOL',
													name: '_name'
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
					],
					annotations: {
						variantOf: 'record_base',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'record_base_arm',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm',
						variantOf: 'record_base',
						definedBy: 'enrich'
					}
				}
			]
		},
		_declaration_list_body: {
			type: 'CHOICE',
			members: [
				{
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'body',
							content: {
								type: 'SYMBOL',
								name: 'declaration_list'
							}
						},
						{
							type: 'SYMBOL',
							name: '_optional_semi'
						}
					],
					annotations: {
						variantOf: '_declaration_list_body',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: ';',
					annotations: {
						variantOf: '_declaration_list_body',
						definedBy: 'enrich'
					}
				}
			]
		},
		primary_constructor_base_type: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: '_name'
					}
				},
				{
					type: 'FIELD',
					name: 'argument_list',
					content: {
						type: 'SYMBOL',
						name: 'argument_list'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		modifier: {
			type: 'PREC_RIGHT',
			content: {
				type: 'CHOICE',
				members: [
					{
						type: 'STRING',
						value: 'abstract',
						annotations: {
							variantOf: 'modifier',
							definedBy: 'enrich'
						}
					},
					{
						type: 'STRING',
						value: 'async',
						annotations: {
							variantOf: 'modifier',
							definedBy: 'enrich'
						}
					},
					{
						type: 'STRING',
						value: 'const',
						annotations: {
							variantOf: 'modifier',
							definedBy: 'enrich'
						}
					},
					{
						type: 'STRING',
						value: 'extern',
						annotations: {
							variantOf: 'modifier',
							definedBy: 'enrich'
						}
					},
					{
						type: 'STRING',
						value: 'file',
						annotations: {
							variantOf: 'modifier',
							definedBy: 'enrich'
						}
					},
					{
						type: 'STRING',
						value: 'fixed',
						annotations: {
							variantOf: 'modifier',
							definedBy: 'enrich'
						}
					},
					{
						type: 'STRING',
						value: 'internal',
						annotations: {
							variantOf: 'modifier',
							definedBy: 'enrich'
						}
					},
					{
						type: 'STRING',
						value: 'new',
						annotations: {
							variantOf: 'modifier',
							definedBy: 'enrich'
						}
					},
					{
						type: 'STRING',
						value: 'override',
						annotations: {
							variantOf: 'modifier',
							definedBy: 'enrich'
						}
					},
					{
						type: 'STRING',
						value: 'partial',
						annotations: {
							variantOf: 'modifier',
							definedBy: 'enrich'
						}
					},
					{
						type: 'STRING',
						value: 'private',
						annotations: {
							variantOf: 'modifier',
							definedBy: 'enrich'
						}
					},
					{
						type: 'STRING',
						value: 'protected',
						annotations: {
							variantOf: 'modifier',
							definedBy: 'enrich'
						}
					},
					{
						type: 'STRING',
						value: 'public',
						annotations: {
							variantOf: 'modifier',
							definedBy: 'enrich'
						}
					},
					{
						type: 'STRING',
						value: 'readonly',
						annotations: {
							variantOf: 'modifier',
							definedBy: 'enrich'
						}
					},
					{
						type: 'STRING',
						value: 'required',
						annotations: {
							variantOf: 'modifier',
							definedBy: 'enrich'
						}
					},
					{
						type: 'STRING',
						value: 'sealed',
						annotations: {
							variantOf: 'modifier',
							definedBy: 'enrich'
						}
					},
					{
						type: 'STRING',
						value: 'static',
						annotations: {
							variantOf: 'modifier',
							definedBy: 'enrich'
						}
					},
					{
						type: 'STRING',
						value: 'unsafe',
						annotations: {
							variantOf: 'modifier',
							definedBy: 'enrich'
						}
					},
					{
						type: 'STRING',
						value: 'virtual',
						annotations: {
							variantOf: 'modifier',
							definedBy: 'enrich'
						}
					},
					{
						type: 'STRING',
						value: 'volatile',
						annotations: {
							variantOf: 'modifier',
							definedBy: 'enrich'
						}
					}
				]
			},
			value: 0
		},
		type_parameter_list: {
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
					name: 'attribute_lists',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_attribute_list'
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
							type: 'CHOICE',
							members: [
								{
									type: 'STRING',
									value: 'in',
									annotations: {
										variantOf: 'type_parameter',
										definedBy: 'enrich'
									}
								},
								{
									type: 'STRING',
									value: 'out',
									annotations: {
										variantOf: 'type_parameter',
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
						name: 'identifier'
					}
				}
			]
		},
		base_list: {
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
								type: 'SEQ',
								members: [
									{
										type: 'SYMBOL',
										name: 'type'
									},
									{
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
											type: 'SEQ',
											members: [
												{
													type: 'SYMBOL',
													name: 'type'
												},
												{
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
		type_parameter_constraints_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'where'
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
					value: ':'
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'type_parameter_constraint',
							content: {
								type: 'SYMBOL',
								name: 'type_parameter_constraint'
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
										name: 'type_parameter_constraint',
										content: {
											type: 'SYMBOL',
											name: 'type_parameter_constraint'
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
		type_parameter_constraint: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'type_parameter_constraint_arm',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm',
						variantOf: 'type_parameter_constraint',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'struct',
					annotations: {
						variantOf: 'type_parameter_constraint',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'notnull',
					annotations: {
						variantOf: 'type_parameter_constraint',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'unmanaged',
					annotations: {
						variantOf: 'type_parameter_constraint',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'constructor_constraint',
					annotations: {
						variant: 'constructor_constraint',
						variantOf: 'type_parameter_constraint',
						definedBy: 'enrich'
					}
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: 'type'
					},
					annotations: {
						variantOf: 'type_parameter_constraint',
						definedBy: 'enrich'
					}
				}
			]
		},
		constructor_constraint: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'new'
				},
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
		operator_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'attribute_lists',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_attribute_list'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'modifier'
					}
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
							type: 'FIELD',
							name: 'explicit_interface_specifier',
							content: {
								type: 'SYMBOL',
								name: 'explicit_interface_specifier'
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
					value: 'operator'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'checked',
							content: {
								type: 'SYMBOL',
								name: '_kw_checked'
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
					name: 'operator',
					content: {
						type: 'SYMBOL',
						name: '_operator_declaration_operator'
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
					type: 'SYMBOL',
					name: '_function_body'
				}
			]
		},
		conversion_operator_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'attribute_lists',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_attribute_list'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'modifier'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: 'implicit',
							annotations: {
								variantOf: 'conversion_operator_declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: 'explicit',
							annotations: {
								variantOf: 'conversion_operator_declaration',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'FIELD',
					name: 'elements',
					content: {
						type: 'REPEAT1',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'explicit_interface_specifier'
								},
								{
									type: 'SYMBOL',
									name: '_kw_operator'
								},
								{
									type: 'SYMBOL',
									name: '_kw_checked'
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
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: 'type'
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
					type: 'SYMBOL',
					name: '_function_body'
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
							name: 'declaration'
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
		declaration: {
			type: 'CHOICE',
			members: [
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
					name: 'struct_declaration',
					annotations: {
						variant: 'struct',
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
					name: 'delegate_declaration',
					annotations: {
						variant: 'delegate',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'field_declaration',
					annotations: {
						variant: 'field',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'method_declaration',
					annotations: {
						variant: 'method',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'event_declaration',
					annotations: {
						variant: 'event',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'event_field_declaration',
					annotations: {
						variant: 'event_field',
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
					name: 'constructor_declaration',
					annotations: {
						variant: 'constructor',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'destructor_declaration',
					annotations: {
						variant: 'destructor',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'indexer_declaration',
					annotations: {
						variant: 'indexer',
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
					name: 'namespace_declaration',
					annotations: {
						variant: 'namespace',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'operator_declaration',
					annotations: {
						variant: 'operator',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'conversion_operator_declaration',
					annotations: {
						variant: 'conversion_operator',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'property_declaration',
					annotations: {
						variant: 'property',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'using_directive',
					annotations: {
						variant: 'using_directive',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'preproc_if',
					annotations: {
						variant: 'preproc_if',
						variantOf: 'declaration',
						definedBy: 'enrich'
					}
				}
			]
		},
		field_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'attribute_lists',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_attribute_list'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'modifier'
					}
				},
				{
					type: 'FIELD',
					name: 'variable_declaration',
					content: {
						type: 'SYMBOL',
						name: 'variable_declaration'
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
		constructor_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: '_constructor_declaration_initializer'
				},
				{
					type: 'SYMBOL',
					name: '_function_body'
				}
			]
		},
		_constructor_declaration_initializer: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'attribute_lists',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_attribute_list'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'modifier'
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
						name: 'parameter_list'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'constructor_initializer'
						},
						{
							type: 'BLANK'
						}
					]
				}
			]
		},
		destructor_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'attribute_lists',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_attribute_list'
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
							name: 'extern',
							content: {
								type: 'SYMBOL',
								name: '_kw_extern'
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
					value: '~'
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
						name: 'parameter_list'
					}
				},
				{
					type: 'SYMBOL',
					name: '_function_body'
				}
			]
		},
		method_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'attribute_lists',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_attribute_list'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'modifier'
					}
				},
				{
					type: 'FIELD',
					name: 'returns',
					content: {
						type: 'SYMBOL',
						name: 'type'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'explicit_interface_specifier',
							content: {
								type: 'SYMBOL',
								name: 'explicit_interface_specifier'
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
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'type_parameter_constraints_clause'
					}
				},
				{
					type: 'SYMBOL',
					name: '_function_body'
				}
			]
		},
		event_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'attribute_lists',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_attribute_list'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'modifier'
					}
				},
				{
					type: 'STRING',
					value: 'event'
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
							type: 'FIELD',
							name: 'explicit_interface_specifier',
							content: {
								type: 'SYMBOL',
								name: 'explicit_interface_specifier'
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
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'accessors',
							content: {
								type: 'SYMBOL',
								name: 'accessor_list'
							},
							annotations: {
								variantOf: 'event_declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: ';',
							annotations: {
								variantOf: 'event_declaration',
								definedBy: 'enrich'
							}
						}
					]
				}
			]
		},
		event_field_declaration: {
			type: 'PREC_DYNAMIC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'attribute_lists',
						content: {
							type: 'REPEAT',
							content: {
								type: 'SYMBOL',
								name: '_attribute_list'
							}
						},
						annotations: {
							fieldSource: 'enriched'
						}
					},
					{
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: 'modifier'
						}
					},
					{
						type: 'STRING',
						value: 'event'
					},
					{
						type: 'FIELD',
						name: 'variable_declaration',
						content: {
							type: 'SYMBOL',
							name: 'variable_declaration'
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
			value: 1
		},
		accessor_list: {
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
						name: 'accessor_declaration'
					}
				},
				{
					type: 'STRING',
					value: '}'
				}
			]
		},
		accessor_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'attribute_lists',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_attribute_list'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'modifier'
					}
				},
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'STRING',
								value: 'get'
							},
							{
								type: 'STRING',
								value: 'set'
							},
							{
								type: 'STRING',
								value: 'add'
							},
							{
								type: 'STRING',
								value: 'remove'
							},
							{
								type: 'STRING',
								value: 'init'
							},
							{
								type: 'SYMBOL',
								name: 'identifier'
							}
						]
					}
				},
				{
					type: 'SYMBOL',
					name: '_function_body'
				}
			]
		},
		indexer_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'attribute_lists',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_attribute_list'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'modifier'
					}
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
							type: 'FIELD',
							name: 'explicit_interface_specifier',
							content: {
								type: 'SYMBOL',
								name: 'explicit_interface_specifier'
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
					value: 'this'
				},
				{
					type: 'FIELD',
					name: 'parameters',
					content: {
						type: 'SYMBOL',
						name: 'bracketed_parameter_list'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'accessors',
							content: {
								type: 'SYMBOL',
								name: 'accessor_list'
							},
							annotations: {
								variantOf: 'indexer_declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SEQ',
							members: [
								{
									type: 'FIELD',
									name: 'value',
									content: {
										type: 'SYMBOL',
										name: 'arrow_expression_clause'
									}
								},
								{
									type: 'STRING',
									value: ';'
								}
							],
							annotations: {
								variantOf: 'indexer_declaration',
								definedBy: 'enrich'
							}
						}
					]
				}
			]
		},
		bracketed_parameter_list: {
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
							name: '_bracketed_parameter_list_optional1',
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
		property_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'attribute_lists',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_attribute_list'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'modifier'
					}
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
							type: 'FIELD',
							name: 'explicit_interface_specifier',
							content: {
								type: 'SYMBOL',
								name: 'explicit_interface_specifier'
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
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'property_declaration_arm',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm',
								variantOf: 'property_declaration',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SEQ',
							members: [
								{
									type: 'FIELD',
									name: 'value',
									content: {
										type: 'SYMBOL',
										name: 'arrow_expression_clause'
									}
								},
								{
									type: 'STRING',
									value: ';'
								}
							],
							annotations: {
								variantOf: 'property_declaration',
								definedBy: 'enrich'
							}
						}
					]
				}
			]
		},
		explicit_interface_specifier: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'SYMBOL',
						name: '_name'
					},
					{
						type: 'STRING',
						value: '.'
					}
				]
			},
			value: 18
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
							type: 'SYMBOL',
							name: '_bracketed_parameter_list_optional1',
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
		_parameter_type_with_modifiers: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'elements',
					content: {
						type: 'REPEAT',
						content: {
							type: 'PREC_LEFT',
							content: {
								type: 'CHOICE',
								members: [
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'this'
										},
										named: true,
										value: 'modifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'scoped'
										},
										named: true,
										value: 'modifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'ref'
										},
										named: true,
										value: 'modifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'out'
										},
										named: true,
										value: 'modifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'in'
										},
										named: true,
										value: 'modifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'readonly'
										},
										named: true,
										value: 'modifier'
									}
								]
							},
							value: 0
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
						name: 'type'
					}
				}
			]
		},
		parameter: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'attribute_lists',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_attribute_list'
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
							name: '_parameter_type_with_modifiers'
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
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_parameter_optional1',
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
		_parameter_array: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'attribute_lists',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_attribute_list'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'STRING',
					value: 'params'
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
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: 'identifier'
					}
				}
			]
		},
		constructor_initializer: {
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
							type: 'STRING',
							value: 'base',
							annotations: {
								variantOf: 'constructor_initializer',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: 'this',
							annotations: {
								variantOf: 'constructor_initializer',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'FIELD',
					name: 'argument_list',
					content: {
						type: 'SYMBOL',
						name: 'argument_list'
					},
					annotations: {
						fieldSource: 'enriched'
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
		tuple_pattern: {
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
								type: 'SYMBOL',
								name: '_tuple_pattern_element',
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
										name: 'element',
										content: {
											type: 'SYMBOL',
											name: '_tuple_pattern_element',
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
						}
					]
				},
				{
					type: 'STRING',
					value: ')'
				}
			]
		},
		argument: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '_argument_optional1',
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
								type: 'CHOICE',
								members: [
									{
										type: 'STRING',
										value: 'ref',
										annotations: {
											variantOf: 'argument',
											definedBy: 'enrich'
										}
									},
									{
										type: 'STRING',
										value: 'out',
										annotations: {
											variantOf: 'argument',
											definedBy: 'enrich'
										}
									},
									{
										type: 'STRING',
										value: 'in',
										annotations: {
											variantOf: 'argument',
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
								name: 'expression',
								annotations: {
									variant: 'expression',
									variantOf: 'argument',
									definedBy: 'enrich'
								}
							},
							{
								type: 'SYMBOL',
								name: 'declaration_expression',
								annotations: {
									variant: 'declaration_expression',
									variantOf: 'argument',
									definedBy: 'enrich'
								}
							}
						]
					}
				]
			},
			value: 1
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
		arrow_expression_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '=>'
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
		_function_body: {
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
						variantOf: '_function_body',
						definedBy: 'enrich'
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
								name: 'arrow_expression_clause'
							}
						},
						{
							type: 'STRING',
							value: ';'
						}
					],
					annotations: {
						variantOf: '_function_body',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: ';',
					annotations: {
						variantOf: '_function_body',
						definedBy: 'enrich'
					}
				}
			]
		},
		variable_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: 'type'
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
				}
			]
		},
		using_variable_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: 'type'
					}
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'using_variable_declarator',
							content: {
								type: 'SYMBOL',
								name: 'using_variable_declarator'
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
										name: 'using_variable_declarator',
										content: {
											type: 'SYMBOL',
											name: 'using_variable_declarator'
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
		variable_declarator: {
			type: 'SEQ',
			members: [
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
								variantOf: 'variable_declarator',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'tuple_pattern',
							annotations: {
								variant: 'tuple_pattern',
								variantOf: 'variable_declarator',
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
							name: 'bracketed_argument_list',
							content: {
								type: 'SYMBOL',
								name: 'bracketed_argument_list'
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
							name: '_parameter_optional1',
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
		using_variable_declarator: {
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
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_parameter_optional1',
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
		bracketed_argument_list: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '['
				},
				{
					type: 'SYMBOL',
					name: 'arguments',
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
		qualified_identifier: {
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
					type: 'REPEAT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'STRING',
								value: '.'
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
					}
				}
			]
		},
		_name: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'alias_qualified_name',
					annotations: {
						variant: 'alias_qualified',
						variantOf: '_name',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'qualified_name',
					annotations: {
						variant: 'qualified',
						variantOf: '_name',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: '_simple_name',
					annotations: {
						variant: 'simple',
						variantOf: '_name',
						definedBy: 'enrich'
					}
				}
			]
		},
		alias_qualified_name: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'alias',
					content: {
						type: 'SYMBOL',
						name: 'identifier'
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
						name: '_simple_name'
					}
				}
			]
		},
		_simple_name: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'identifier',
					annotations: {
						variant: 'identifier',
						variantOf: '_simple_name',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'generic_name',
					annotations: {
						variant: 'generic',
						variantOf: '_simple_name',
						definedBy: 'enrich'
					}
				}
			]
		},
		qualified_name: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'qualifier',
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
							name: '_simple_name'
						}
					}
				]
			},
			value: 18
		},
		generic_name: {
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
					type: 'FIELD',
					name: 'type_argument_list',
					content: {
						type: 'SYMBOL',
						name: 'type_argument_list'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		type_argument_list: {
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
							type: 'REPEAT',
							content: {
								type: 'STRING',
								value: ','
							},
							annotations: {
								variantOf: 'type_argument_list',
								definedBy: 'enrich'
							}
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
							],
							annotations: {
								variantOf: 'type_argument_list',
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
		type: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'implicit_type',
					annotations: {
						variant: 'implicit',
						variantOf: 'type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'array_type',
					annotations: {
						variant: 'array',
						variantOf: 'type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: '_name',
					annotations: {
						variant: 'name',
						variantOf: 'type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'nullable_type',
					annotations: {
						variant: 'nullable',
						variantOf: 'type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'pointer_type',
					annotations: {
						variant: 'pointer',
						variantOf: 'type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'function_pointer_type',
					annotations: {
						variant: 'function_pointer',
						variantOf: 'type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'predefined_type',
					annotations: {
						variant: 'predefined',
						variantOf: 'type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'tuple_type',
					annotations: {
						variant: 'tuple',
						variantOf: 'type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'ref_type',
					annotations: {
						variant: 'ref',
						variantOf: 'type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'scoped_type',
					annotations: {
						variant: 'scoped',
						variantOf: 'type',
						definedBy: 'enrich'
					}
				}
			]
		},
		implicit_type: {
			type: 'PREC_DYNAMIC',
			content: {
				type: 'STRING',
				value: 'var'
			},
			value: 1
		},
		array_type: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: '_array_base_type'
					}
				},
				{
					type: 'FIELD',
					name: 'rank',
					content: {
						type: 'SYMBOL',
						name: 'array_rank_specifier'
					}
				}
			]
		},
		_array_base_type: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'array_type',
					annotations: {
						variant: 'array_type',
						variantOf: '_array_base_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: '_name',
					annotations: {
						variant: 'name',
						variantOf: '_array_base_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'nullable_type',
					annotations: {
						variant: 'nullable',
						variantOf: '_array_base_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'pointer_type',
					annotations: {
						variant: 'pointer',
						variantOf: '_array_base_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'function_pointer_type',
					annotations: {
						variant: 'function_pointer',
						variantOf: '_array_base_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'predefined_type',
					annotations: {
						variant: 'predefined',
						variantOf: '_array_base_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'tuple_type',
					annotations: {
						variant: 'tuple',
						variantOf: '_array_base_type',
						definedBy: 'enrich'
					}
				}
			]
		},
		array_rank_specifier: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '['
				},
				{
					type: 'FIELD',
					name: 'expressions',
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
												type: 'SYMBOL',
												name: 'expression'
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
															type: 'SYMBOL',
															name: 'expression'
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
		nullable_type: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: '_nullable_base_type'
					}
				},
				{
					type: 'STRING',
					value: '?'
				}
			]
		},
		_nullable_base_type: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'array_type',
					annotations: {
						variant: 'array_type',
						variantOf: '_nullable_base_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: '_name',
					annotations: {
						variant: 'name',
						variantOf: '_nullable_base_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'predefined_type',
					annotations: {
						variant: 'predefined_type',
						variantOf: '_nullable_base_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'tuple_type',
					annotations: {
						variant: 'tuple_type',
						variantOf: '_nullable_base_type',
						definedBy: 'enrich'
					}
				}
			]
		},
		pointer_type: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: '_pointer_base_type'
					}
				},
				{
					type: 'STRING',
					value: '*'
				}
			]
		},
		_pointer_base_type: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: '_name',
					annotations: {
						variant: 'name',
						variantOf: '_pointer_base_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'nullable_type',
					annotations: {
						variant: 'nullable',
						variantOf: '_pointer_base_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'pointer_type',
					annotations: {
						variant: 'pointer_type',
						variantOf: '_pointer_base_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'function_pointer_type',
					annotations: {
						variant: 'function',
						variantOf: '_pointer_base_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'predefined_type',
					annotations: {
						variant: 'predefined',
						variantOf: '_pointer_base_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'tuple_type',
					annotations: {
						variant: 'tuple',
						variantOf: '_pointer_base_type',
						definedBy: 'enrich'
					}
				}
			]
		},
		function_pointer_type: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'delegate'
				},
				{
					type: 'STRING',
					value: '*'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'calling_convention',
							content: {
								type: 'SYMBOL',
								name: 'calling_convention'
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
					value: '<'
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SEQ',
						members: [
							{
								type: 'SYMBOL',
								name: 'function_pointer_parameter'
							},
							{
								type: 'STRING',
								value: ','
							}
						]
					}
				},
				{
					type: 'FIELD',
					name: 'returns',
					content: {
						type: 'SYMBOL',
						name: 'type'
					}
				},
				{
					type: 'STRING',
					value: '>'
				}
			]
		},
		calling_convention: {
			type: 'CHOICE',
			members: [
				{
					type: 'STRING',
					value: 'managed',
					annotations: {
						variantOf: 'calling_convention',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'calling_convention_arm',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm',
						variantOf: 'calling_convention',
						definedBy: 'enrich'
					}
				}
			]
		},
		function_pointer_parameter: {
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
									value: 'ref',
									annotations: {
										variantOf: 'function_pointer_parameter',
										definedBy: 'enrich'
									}
								},
								{
									type: 'STRING',
									value: 'out',
									annotations: {
										variantOf: 'function_pointer_parameter',
										definedBy: 'enrich'
									}
								},
								{
									type: 'STRING',
									value: 'in',
									annotations: {
										variantOf: 'function_pointer_parameter',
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
						type: 'SYMBOL',
						name: '_ref_base_type'
					}
				}
			]
		},
		predefined_type: {
			type: 'CHOICE',
			members: [
				{
					type: 'TOKEN',
					content: {
						type: 'STRING',
						value: 'bool'
					},
					annotations: {
						variantOf: 'predefined_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'TOKEN',
					content: {
						type: 'STRING',
						value: 'byte'
					},
					annotations: {
						variantOf: 'predefined_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'TOKEN',
					content: {
						type: 'STRING',
						value: 'char'
					},
					annotations: {
						variantOf: 'predefined_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'TOKEN',
					content: {
						type: 'STRING',
						value: 'decimal'
					},
					annotations: {
						variantOf: 'predefined_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'TOKEN',
					content: {
						type: 'STRING',
						value: 'double'
					},
					annotations: {
						variantOf: 'predefined_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'TOKEN',
					content: {
						type: 'STRING',
						value: 'float'
					},
					annotations: {
						variantOf: 'predefined_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'TOKEN',
					content: {
						type: 'STRING',
						value: 'int'
					},
					annotations: {
						variantOf: 'predefined_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'TOKEN',
					content: {
						type: 'STRING',
						value: 'long'
					},
					annotations: {
						variantOf: 'predefined_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'TOKEN',
					content: {
						type: 'STRING',
						value: 'object'
					},
					annotations: {
						variantOf: 'predefined_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'TOKEN',
					content: {
						type: 'STRING',
						value: 'sbyte'
					},
					annotations: {
						variantOf: 'predefined_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'TOKEN',
					content: {
						type: 'STRING',
						value: 'short'
					},
					annotations: {
						variantOf: 'predefined_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'TOKEN',
					content: {
						type: 'STRING',
						value: 'string'
					},
					annotations: {
						variantOf: 'predefined_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'TOKEN',
					content: {
						type: 'STRING',
						value: 'uint'
					},
					annotations: {
						variantOf: 'predefined_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'TOKEN',
					content: {
						type: 'STRING',
						value: 'ulong'
					},
					annotations: {
						variantOf: 'predefined_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'TOKEN',
					content: {
						type: 'STRING',
						value: 'ushort'
					},
					annotations: {
						variantOf: 'predefined_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'TOKEN',
					content: {
						type: 'STRING',
						value: 'nint'
					},
					annotations: {
						variantOf: 'predefined_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'TOKEN',
					content: {
						type: 'STRING',
						value: 'nuint'
					},
					annotations: {
						variantOf: 'predefined_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'TOKEN',
					content: {
						type: 'STRING',
						value: 'void'
					},
					annotations: {
						variantOf: 'predefined_type',
						definedBy: 'enrich'
					}
				}
			]
		},
		ref_type: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'ref'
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
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: 'type'
					}
				}
			]
		},
		_ref_base_type: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'implicit_type',
					annotations: {
						variant: 'implicit',
						variantOf: '_ref_base_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: '_name',
					annotations: {
						variant: 'name',
						variantOf: '_ref_base_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'nullable_type',
					annotations: {
						variant: 'nullable',
						variantOf: '_ref_base_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'array_type',
					annotations: {
						variant: 'array',
						variantOf: '_ref_base_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'pointer_type',
					annotations: {
						variant: 'pointer',
						variantOf: '_ref_base_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'function_pointer_type',
					annotations: {
						variant: 'function_pointer',
						variantOf: '_ref_base_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'predefined_type',
					annotations: {
						variant: 'predefined',
						variantOf: '_ref_base_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'tuple_type',
					annotations: {
						variant: 'tuple',
						variantOf: '_ref_base_type',
						definedBy: 'enrich'
					}
				}
			]
		},
		scoped_type: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'scoped'
				},
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: '_scoped_base_type'
					}
				}
			]
		},
		_scoped_base_type: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: '_name',
					annotations: {
						variant: 'name',
						variantOf: '_scoped_base_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'ref_type',
					annotations: {
						variant: 'ref',
						variantOf: '_scoped_base_type',
						definedBy: 'enrich'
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
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'tuple_element',
							content: {
								type: 'SYMBOL',
								name: 'tuple_element'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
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
										name: 'tuple_element',
										content: {
											type: 'SYMBOL',
											name: 'tuple_element'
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
		tuple_element: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: 'type'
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
								type: 'BLANK'
							}
						]
					}
				}
			]
		},
		statement: {
			type: 'PREC',
			content: {
				type: 'CHOICE',
				members: [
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
						name: 'checked_statement',
						annotations: {
							variant: 'checked',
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
						name: 'do_statement',
						annotations: {
							variant: 'do',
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
						name: 'expression_statement',
						annotations: {
							variant: 'expression',
							variantOf: 'statement',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'fixed_statement',
						annotations: {
							variant: 'fixed',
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
						name: 'return_statement',
						annotations: {
							variant: 'return',
							variantOf: 'statement',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'lock_statement',
						annotations: {
							variant: 'lock',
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
						name: 'switch_statement',
						annotations: {
							variant: 'switch',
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
						name: 'unsafe_statement',
						annotations: {
							variant: 'unsafe',
							variantOf: 'statement',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'using_statement',
						annotations: {
							variant: 'using',
							variantOf: 'statement',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'foreach_statement',
						annotations: {
							variant: 'foreach',
							variantOf: 'statement',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'goto_statement',
						annotations: {
							variant: 'goto',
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
						name: 'local_declaration_statement',
						annotations: {
							variant: 'local_declaration',
							variantOf: 'statement',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'local_function_statement',
						annotations: {
							variant: 'local_function',
							variantOf: 'statement',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'preproc_if_in_top_level',
						annotations: {
							variant: 'preproc_if_in_top_level',
							variantOf: 'statement',
							definedBy: 'enrich'
						}
					}
				]
			},
			value: 1
		},
		break_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'break'
				},
				{
					type: 'STRING',
					value: ';'
				}
			]
		},
		checked_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: 'checked',
							annotations: {
								variantOf: 'checked_statement',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: 'unchecked',
							annotations: {
								variantOf: 'checked_statement',
								definedBy: 'enrich'
							}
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
		continue_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'continue'
				},
				{
					type: 'STRING',
					value: ';'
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
					type: 'STRING',
					value: '('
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
					value: ')'
				},
				{
					type: 'STRING',
					value: ';'
				}
			]
		},
		empty_statement: {
			type: 'STRING',
			value: ';'
		},
		expression_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: '_expression_statement_expression'
				},
				{
					type: 'STRING',
					value: ';'
				}
			]
		},
		fixed_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'fixed'
				},
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'FIELD',
					name: 'variable_declaration',
					content: {
						type: 'SYMBOL',
						name: 'variable_declaration'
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
		for_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'for'
				},
				{
					type: 'SYMBOL',
					name: '_for_statement_conditions'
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
		_for_statement_conditions: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'FIELD',
					name: 'initializer',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'for_statement_conditions_initializer',
								annotations: {
									symbolSource: 'group-lift'
								}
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
					type: 'FIELD',
					name: 'update',
					content: {
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: '__for_statement_conditions_optional1',
								annotations: {
									symbolSource: 'group-lift'
								}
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
		lock_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'lock'
				},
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
		yield_statement: {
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
									value: 'return'
								},
								{
									type: 'SYMBOL',
									name: 'expression'
								}
							],
							annotations: {
								variantOf: 'yield_statement',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: 'break',
							annotations: {
								variantOf: 'yield_statement',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'STRING',
					value: ';'
				}
			]
		},
		switch_statement: {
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
							type: 'SEQ',
							members: [
								{
									type: 'STRING',
									value: '('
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
								}
							],
							annotations: {
								variantOf: 'switch_statement',
								definedBy: 'enrich'
							}
						},
						{
							type: 'FIELD',
							name: 'value',
							content: {
								type: 'SYMBOL',
								name: 'tuple_expression'
							},
							annotations: {
								variantOf: 'switch_statement',
								definedBy: 'enrich'
							}
						}
					]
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
		switch_body: {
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
						name: 'switch_section'
					}
				},
				{
					type: 'STRING',
					value: '}'
				}
			]
		},
		switch_section: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'switch_section_arm2',
								annotations: {
									symbolSource: 'group-lift',
									variant: 'arm2',
									variantOf: 'switch_section',
									definedBy: 'enrich'
								}
							},
							{
								type: 'STRING',
								value: 'default',
								annotations: {
									variantOf: 'switch_section',
									definedBy: 'enrich'
								}
							}
						]
					},
					{
						type: 'STRING',
						value: ':'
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
		throw_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'throw'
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
		catch_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'catch'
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
									name: 'catch_declaration'
								},
								{
									type: 'SYMBOL',
									name: 'catch_filter_clause'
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
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'block'
					}
				}
			]
		},
		catch_declaration: {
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
								name: 'identifier'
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
		catch_filter_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'when'
				},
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
		unsafe_statement: {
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
		using_statement: {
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
					value: 'using'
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
							name: 'using_variable_declaration',
							annotations: {
								variant: 'using_variable_declaration',
								variantOf: 'using_statement',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'expression',
							annotations: {
								variant: 'expression',
								variantOf: 'using_statement',
								definedBy: 'enrich'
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
					name: 'body',
					content: {
						type: 'SYMBOL',
						name: 'statement'
					}
				}
			]
		},
		foreach_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: '_foreach_statement_initializer'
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
		_foreach_statement_initializer: {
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
					value: 'foreach'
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
							name: 'foreach_statement_initializer_arm',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'initializer_arm',
								variantOf: 'foreach_statement',
								definedBy: 'enrich'
							}
						},
						{
							type: 'FIELD',
							name: 'left',
							content: {
								type: 'SYMBOL',
								name: 'expression'
							},
							annotations: {
								variantOf: 'foreach_statement',
								definedBy: 'enrich'
							}
						}
					]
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
						name: 'expression'
					}
				},
				{
					type: 'STRING',
					value: ')'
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
					type: 'CHOICE',
					members: [
						{
							type: 'CHOICE',
							members: [
								{
									type: 'STRING',
									value: 'case',
									annotations: {
										variantOf: 'goto_statement',
										definedBy: 'enrich'
									}
								},
								{
									type: 'STRING',
									value: 'default',
									annotations: {
										variantOf: 'goto_statement',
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
						type: 'STRING',
						value: '('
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
						value: ')'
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
					type: 'STRING',
					value: '('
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
		local_declaration_statement: {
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
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'modifier'
					}
				},
				{
					type: 'FIELD',
					name: 'variable_declaration',
					content: {
						type: 'SYMBOL',
						name: 'variable_declaration'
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
		local_function_statement: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: '_local_function_declaration'
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'type_parameter_constraints_clause'
					}
				},
				{
					type: 'SYMBOL',
					name: '_function_body'
				}
			]
		},
		_local_function_declaration: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'attribute_lists',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_attribute_list'
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'REPEAT',
					content: {
						type: 'SYMBOL',
						name: 'modifier'
					}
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
				}
			]
		},
		pattern: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'constant_pattern',
					annotations: {
						variant: 'constant',
						variantOf: 'pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'declaration_pattern',
					annotations: {
						variant: 'declaration',
						variantOf: 'pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'discard',
					annotations: {
						variant: 'discard',
						variantOf: 'pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'recursive_pattern',
					annotations: {
						variant: 'recursive',
						variantOf: 'pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'var_pattern',
					annotations: {
						variant: 'var',
						variantOf: 'pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'negated_pattern',
					annotations: {
						variant: 'negated',
						variantOf: 'pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'PREC_DYNAMIC',
					content: {
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: '_parenthesized_pattern_with_designation',
							annotations: {
								variant: 'parenthesized_with_designation',
								variantOf: 'pattern',
								definedBy: 'enrich'
							}
						},
						named: true,
						value: 'parenthesized_pattern_with_designation'
					},
					value: 1
				},
				{
					type: 'SYMBOL',
					name: 'parenthesized_pattern',
					annotations: {
						variant: 'parenthesized',
						variantOf: 'pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'relational_pattern',
					annotations: {
						variant: 'relational',
						variantOf: 'pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'or_pattern',
					annotations: {
						variant: 'or',
						variantOf: 'pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'and_pattern',
					annotations: {
						variant: 'and',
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
				},
				{
					type: 'SYMBOL',
					name: 'type_pattern',
					annotations: {
						variant: 'type',
						variantOf: 'pattern',
						definedBy: 'enrich'
					}
				}
			]
		},
		_parenthesized_pattern_with_designation: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'SYMBOL',
					name: 'pattern'
				},
				{
					type: 'STRING',
					value: ')'
				},
				{
					type: 'SYMBOL',
					name: '_variable_designation'
				}
			]
		},
		constant_pattern: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'binary_expression',
					annotations: {
						variant: 'binary_expression',
						variantOf: 'constant_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'default_expression',
					annotations: {
						variant: 'default_expression',
						variantOf: 'constant_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'interpolated_string_expression',
					annotations: {
						variant: 'interpolated_string_expression',
						variantOf: 'constant_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'parenthesized_expression',
					annotations: {
						variant: 'parenthesized_expression',
						variantOf: 'constant_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'postfix_unary_expression',
					annotations: {
						variant: 'postfix_unary_expression',
						variantOf: 'constant_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'prefix_unary_expression',
					annotations: {
						variant: 'prefix_unary_expression',
						variantOf: 'constant_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'sizeof_expression',
					annotations: {
						variant: 'sizeof_expression',
						variantOf: 'constant_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'tuple_expression',
					annotations: {
						variant: 'tuple_expression',
						variantOf: 'constant_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'typeof_expression',
					annotations: {
						variant: 'typeof_expression',
						variantOf: 'constant_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'member_access_expression',
					annotations: {
						variant: 'member_access_expression',
						variantOf: 'constant_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_name_invocation_pattern',
						annotations: {
							variant: 'name_invocation_pattern',
							variantOf: 'constant_pattern',
							definedBy: 'enrich'
						}
					},
					named: true,
					value: 'name_invocation_pattern'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_complex_invocation_expression',
						annotations: {
							variant: 'complex_invocation_expression',
							variantOf: 'constant_pattern',
							definedBy: 'enrich'
						}
					},
					named: true,
					value: 'complex_invocation_expression'
				},
				{
					type: 'SYMBOL',
					name: 'cast_expression',
					annotations: {
						variant: 'cast_expression',
						variantOf: 'constant_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: '_simple_name',
					annotations: {
						variant: 'simple_name',
						variantOf: 'constant_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'literal',
					annotations: {
						variant: 'literal',
						variantOf: 'constant_pattern',
						definedBy: 'enrich'
					}
				}
			]
		},
		_name_invocation_pattern: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'function',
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
						name: 'argument_list'
					}
				}
			]
		},
		_complex_invocation_expression: {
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
									name: 'member_access_expression'
								},
								{
									type: 'SYMBOL',
									name: 'element_access_expression'
								},
								{
									type: 'SYMBOL',
									name: 'invocation_expression'
								},
								{
									type: 'SYMBOL',
									name: 'parenthesized_expression'
								},
								{
									type: 'SYMBOL',
									name: 'conditional_access_expression'
								},
								{
									type: 'SYMBOL',
									name: 'cast_expression'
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
			value: 18
		},
		discard: {
			type: 'STRING',
			value: '_'
		},
		parenthesized_pattern: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'FIELD',
					name: 'pattern',
					content: {
						type: 'SYMBOL',
						name: 'pattern'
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
		var_pattern: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'var'
				},
				{
					type: 'SYMBOL',
					name: '_variable_designation'
				}
			]
		},
		type_pattern: {
			type: 'PREC_RIGHT',
			content: {
				type: 'FIELD',
				name: 'type',
				content: {
					type: 'SYMBOL',
					name: 'type'
				}
			},
			value: 0
		},
		list_pattern: {
			type: 'PREC_RIGHT',
			content: {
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
									name: 'list_pattern_elements',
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
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_variable_designation'
								},
								named: true,
								value: 'variable_designation',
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
			value: 0
		},
		recursive_pattern: {
			type: 'PREC_LEFT',
			content: {
				type: 'CHOICE',
				members: [
					{
						type: 'PREC_DYNAMIC',
						content: {
							type: 'SEQ',
							members: [
								{
									type: 'FIELD',
									name: 'type',
									content: {
										type: 'SYMBOL',
										name: '_name'
									}
								},
								{
									type: 'FIELD',
									name: 'positional_pattern_clause',
									content: {
										type: 'SYMBOL',
										name: 'positional_pattern_clause'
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
											name: 'property_pattern_clause'
										},
										{
											type: 'BLANK'
										}
									]
								},
								{
									type: 'SYMBOL',
									name: '_variable_designation'
								}
							],
							annotations: {
								variantOf: 'recursive_pattern',
								definedBy: 'enrich'
							}
						},
						value: 1
					},
					{
						type: 'PREC_DYNAMIC',
						content: {
							type: 'SEQ',
							members: [
								{
									type: 'FIELD',
									name: 'type',
									content: {
										type: 'SYMBOL',
										name: '_name'
									}
								},
								{
									type: 'FIELD',
									name: 'positional_pattern_clause',
									content: {
										type: 'SYMBOL',
										name: 'positional_pattern_clause'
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
											name: 'property_pattern_clause'
										},
										{
											type: 'BLANK'
										}
									]
								}
							],
							annotations: {
								variantOf: 'recursive_pattern',
								definedBy: 'enrich'
							}
						},
						value: -1
					},
					{
						type: 'PREC_DYNAMIC',
						content: {
							type: 'SEQ',
							members: [
								{
									type: 'FIELD',
									name: 'positional_pattern_clause',
									content: {
										type: 'SYMBOL',
										name: 'positional_pattern_clause'
									},
									annotations: {
										fieldSource: 'enriched'
									}
								},
								{
									type: 'SYMBOL',
									name: '_variable_designation'
								}
							],
							annotations: {
								variantOf: 'recursive_pattern',
								definedBy: 'enrich'
							}
						},
						value: 1
					},
					{
						type: 'SYMBOL',
						name: 'positional_pattern_clause',
						annotations: {
							variant: 'positional_pattern_clause',
							variantOf: 'recursive_pattern',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'recursive_pattern_arm2',
						annotations: {
							symbolSource: 'group-lift',
							variant: 'arm2',
							variantOf: 'recursive_pattern',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'recursive_pattern_arm4',
						annotations: {
							symbolSource: 'group-lift',
							variant: 'arm4',
							variantOf: 'recursive_pattern',
							definedBy: 'enrich'
						}
					}
				]
			},
			value: 0
		},
		positional_pattern_clause: {
			type: 'PREC',
			content: {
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
								type: 'CHOICE',
								members: [
									{
										type: 'SYMBOL',
										name: '_positional_pattern_clause_optional1',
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
			value: 1
		},
		property_pattern_clause: {
			type: 'PREC',
			content: {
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
								name: 'subpatterns',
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
			value: 1
		},
		subpattern: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'subpattern_arm',
								annotations: {
									symbolSource: 'group-lift',
									variant: 'arm',
									variantOf: 'subpattern',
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
						name: 'pattern',
						content: {
							type: 'SYMBOL',
							name: 'pattern'
						},
						annotations: {
							fieldSource: 'enriched'
						}
					}
				]
			},
			value: 0
		},
		relational_pattern: {
			type: 'CHOICE',
			members: [
				{
					type: 'SEQ',
					members: [
						{
							type: 'STRING',
							value: '<'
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
						variantOf: 'relational_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'STRING',
							value: '<='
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
						variantOf: 'relational_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'STRING',
							value: '>'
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
						variantOf: 'relational_pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'STRING',
							value: '>='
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
						variantOf: 'relational_pattern',
						definedBy: 'enrich'
					}
				}
			]
		},
		negated_pattern: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'not'
				},
				{
					type: 'FIELD',
					name: 'pattern',
					content: {
						type: 'SYMBOL',
						name: 'pattern'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		and_pattern: {
			type: 'PREC_LEFT',
			content: {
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
							name: 'pattern'
						}
					}
				]
			},
			value: 8
		},
		or_pattern: {
			type: 'PREC_LEFT',
			content: {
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
							name: 'pattern'
						}
					}
				]
			},
			value: 6
		},
		declaration_pattern: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: 'type'
					}
				},
				{
					type: 'SYMBOL',
					name: '_variable_designation'
				}
			]
		},
		_variable_designation: {
			type: 'PREC',
			content: {
				type: 'CHOICE',
				members: [
					{
						type: 'SYMBOL',
						name: 'discard',
						annotations: {
							variant: 'discard',
							variantOf: '_variable_designation',
							definedBy: 'enrich'
						}
					},
					{
						type: 'SYMBOL',
						name: 'parenthesized_variable_designation',
						annotations: {
							variant: 'parenthesized_variable_designation',
							variantOf: '_variable_designation',
							definedBy: 'enrich'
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
							variantOf: '_variable_designation',
							definedBy: 'enrich'
						}
					}
				]
			},
			value: 1
		},
		parenthesized_variable_designation: {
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
							name: '_parenthesized_variable_designation_optional1',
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
		expression: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'non_lvalue_expression',
					annotations: {
						variant: 'non_lvalue',
						variantOf: 'expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'lvalue_expression',
					annotations: {
						variant: 'lvalue',
						variantOf: 'expression',
						definedBy: 'enrich'
					}
				}
			]
		},
		non_lvalue_expression: {
			type: 'CHOICE',
			members: [
				{
					type: 'STRING',
					value: 'base',
					annotations: {
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'binary_expression',
					annotations: {
						variant: 'binary',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'interpolated_string_expression',
					annotations: {
						variant: 'interpolated_string',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'conditional_expression',
					annotations: {
						variant: 'conditional',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'conditional_access_expression',
					annotations: {
						variant: 'conditional_access',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'literal',
					annotations: {
						variant: 'literal',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: '_expression_statement_expression',
					annotations: {
						variant: 'statement',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'is_expression',
					annotations: {
						variant: 'is',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'is_pattern_expression',
					annotations: {
						variant: 'is_pattern',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'as_expression',
					annotations: {
						variant: 'as',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'cast_expression',
					annotations: {
						variant: 'cast',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'checked_expression',
					annotations: {
						variant: 'checked',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'collection_expression',
					annotations: {
						variant: 'collection',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'switch_expression',
					annotations: {
						variant: 'switch',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'throw_expression',
					annotations: {
						variant: 'throw',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'default_expression',
					annotations: {
						variant: 'default',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'lambda_expression',
					annotations: {
						variant: 'lambda',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'with_expression',
					annotations: {
						variant: 'with',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'sizeof_expression',
					annotations: {
						variant: 'sizeof',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'typeof_expression',
					annotations: {
						variant: 'typeof',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'makeref_expression',
					annotations: {
						variant: 'makeref',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'ref_expression',
					annotations: {
						variant: 'ref',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'reftype_expression',
					annotations: {
						variant: 'reftype',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'refvalue_expression',
					annotations: {
						variant: 'refvalue',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'stackalloc_expression',
					annotations: {
						variant: 'stackalloc',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'range_expression',
					annotations: {
						variant: 'range',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'array_creation_expression',
					annotations: {
						variant: 'array_creation',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'anonymous_method_expression',
					annotations: {
						variant: 'anonymous_method',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'anonymous_object_creation_expression',
					annotations: {
						variant: 'anonymous_object_creation',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'implicit_array_creation_expression',
					annotations: {
						variant: 'implicit_array_creation',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'implicit_object_creation_expression',
					annotations: {
						variant: 'implicit_object_creation',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'implicit_stackalloc_expression',
					annotations: {
						variant: 'implicit_stackalloc',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'initializer_expression',
					annotations: {
						variant: 'initializer',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'query_expression',
					annotations: {
						variant: 'query',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'preproc_if_in_expression',
					annotations: {
						variant: 'preproc_if_in',
						variantOf: 'non_lvalue_expression',
						definedBy: 'enrich'
					}
				}
			]
		},
		lvalue_expression: {
			type: 'CHOICE',
			members: [
				{
					type: 'STRING',
					value: 'this',
					annotations: {
						variantOf: 'lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'member_access_expression',
					annotations: {
						variant: 'member_access',
						variantOf: 'lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'tuple_expression',
					annotations: {
						variant: 'tuple',
						variantOf: 'lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: '_simple_name',
					annotations: {
						variant: 'simple_name',
						variantOf: 'lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'element_access_expression',
					annotations: {
						variant: 'element_access',
						variantOf: 'lvalue_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: 'bracketed_argument_list',
						annotations: {
							variant: 'element_binding',
							variantOf: 'lvalue_expression',
							definedBy: 'enrich'
						}
					},
					named: true,
					value: 'element_binding_expression'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_pointer_indirection_expression',
						annotations: {
							variant: 'pointer_indirection',
							variantOf: 'lvalue_expression',
							definedBy: 'enrich'
						}
					},
					named: true,
					value: 'pointer_indirection_expression'
				},
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_parenthesized_lvalue_expression',
						annotations: {
							variant: 'parenthesized',
							variantOf: 'lvalue_expression',
							definedBy: 'enrich'
						}
					},
					named: true,
					value: 'parenthesized_lvalue_expression'
				}
			]
		},
		_expression_statement_expression: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'assignment_expression',
					annotations: {
						variant: 'assignment',
						variantOf: '_expression_statement_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'invocation_expression',
					annotations: {
						variant: 'invocation',
						variantOf: '_expression_statement_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'postfix_unary_expression',
					annotations: {
						variant: 'postfix_unary',
						variantOf: '_expression_statement_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'prefix_unary_expression',
					annotations: {
						variant: 'prefix_unary',
						variantOf: '_expression_statement_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'await_expression',
					annotations: {
						variant: 'await',
						variantOf: '_expression_statement_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'object_creation_expression',
					annotations: {
						variant: 'object_creation',
						variantOf: '_expression_statement_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'parenthesized_expression',
					annotations: {
						variant: 'parenthesized',
						variantOf: '_expression_statement_expression',
						definedBy: 'enrich'
					}
				}
			]
		},
		assignment_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'left',
					content: {
						type: 'SYMBOL',
						name: 'lvalue_expression'
					}
				},
				{
					type: 'FIELD',
					name: 'operator',
					content: {
						type: 'SYMBOL',
						name: '_assignment_expression_operator'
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
					value: 3
				}
			]
		},
		postfix_unary_expression: {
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
						type: 'CHOICE',
						members: [
							{
								type: 'STRING',
								value: '++',
								annotations: {
									variantOf: 'postfix_unary_expression',
									definedBy: 'enrich'
								}
							},
							{
								type: 'STRING',
								value: '--',
								annotations: {
									variantOf: 'postfix_unary_expression',
									definedBy: 'enrich'
								}
							},
							{
								type: 'STRING',
								value: '!',
								annotations: {
									variantOf: 'postfix_unary_expression',
									definedBy: 'enrich'
								}
							}
						]
					}
				]
			},
			value: 18
		},
		prefix_unary_expression: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'STRING',
								value: '++',
								annotations: {
									variantOf: 'prefix_unary_expression',
									definedBy: 'enrich'
								}
							},
							{
								type: 'STRING',
								value: '--',
								annotations: {
									variantOf: 'prefix_unary_expression',
									definedBy: 'enrich'
								}
							},
							{
								type: 'STRING',
								value: '+',
								annotations: {
									variantOf: 'prefix_unary_expression',
									definedBy: 'enrich'
								}
							},
							{
								type: 'STRING',
								value: '-',
								annotations: {
									variantOf: 'prefix_unary_expression',
									definedBy: 'enrich'
								}
							},
							{
								type: 'STRING',
								value: '!',
								annotations: {
									variantOf: 'prefix_unary_expression',
									definedBy: 'enrich'
								}
							},
							{
								type: 'STRING',
								value: '~',
								annotations: {
									variantOf: 'prefix_unary_expression',
									definedBy: 'enrich'
								}
							},
							{
								type: 'STRING',
								value: '&',
								annotations: {
									variantOf: 'prefix_unary_expression',
									definedBy: 'enrich'
								}
							},
							{
								type: 'STRING',
								value: '^',
								annotations: {
									variantOf: 'prefix_unary_expression',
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
							name: 'expression'
						},
						annotations: {
							fieldSource: 'enriched'
						}
					}
				]
			},
			value: 17
		},
		_pointer_indirection_expression: {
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
						name: 'lvalue_expression'
					}
				]
			},
			value: 17
		},
		query_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'from_clause',
					content: {
						type: 'SYMBOL',
						name: 'from_clause'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'SYMBOL',
					name: '_query_body'
				}
			]
		},
		from_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'from'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'type',
							content: {
								type: 'SYMBOL',
								name: 'type'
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
					value: 'in'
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
		_query_body: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'query_clauses',
								content: {
									type: 'REPEAT',
									content: {
										type: 'SYMBOL',
										name: '_query_clause'
									}
								},
								annotations: {
									fieldSource: 'enriched'
								}
							},
							{
								type: 'SYMBOL',
								name: '_select_or_group_clause'
							}
						]
					},
					{
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: 'query_body_group',
							annotations: {
								symbolSource: 'group-lift'
							}
						}
					}
				]
			},
			value: 0
		},
		_query_clause: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'from_clause',
					annotations: {
						variant: 'from',
						variantOf: '_query_clause',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'join_clause',
					annotations: {
						variant: 'join',
						variantOf: '_query_clause',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'let_clause',
					annotations: {
						variant: 'let',
						variantOf: '_query_clause',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'order_by_clause',
					annotations: {
						variant: 'order_by',
						variantOf: '_query_clause',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'where_clause',
					annotations: {
						variant: 'where',
						variantOf: '_query_clause',
						definedBy: 'enrich'
					}
				}
			]
		},
		join_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'join'
				},
				{
					type: 'SYMBOL',
					name: '_join_header'
				},
				{
					type: 'SYMBOL',
					name: '_join_body'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'join_into_clause',
							content: {
								type: 'SYMBOL',
								name: 'join_into_clause'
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
		_join_header: {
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
								name: 'type'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'SYMBOL',
					name: 'identifier'
				},
				{
					type: 'STRING',
					value: 'in'
				},
				{
					type: 'SYMBOL',
					name: 'expression'
				}
			]
		},
		_join_body: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'on'
				},
				{
					type: 'SYMBOL',
					name: 'expression'
				},
				{
					type: 'STRING',
					value: 'equals'
				},
				{
					type: 'SYMBOL',
					name: 'expression'
				}
			]
		},
		join_into_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'into'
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
		let_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'let'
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
		order_by_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'orderby'
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'ordering',
							content: {
								type: 'SYMBOL',
								name: '_ordering'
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
										name: 'ordering',
										content: {
											type: 'SYMBOL',
											name: '_ordering'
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
		_ordering: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: 'expression'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'CHOICE',
							members: [
								{
									type: 'STRING',
									value: 'ascending',
									annotations: {
										variantOf: 'order_by_clause',
										definedBy: 'enrich'
									}
								},
								{
									type: 'STRING',
									value: 'descending',
									annotations: {
										variantOf: 'order_by_clause',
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
			]
		},
		where_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'where'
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
		_select_or_group_clause: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'group_clause',
					annotations: {
						variant: 'group_clause',
						variantOf: '_select_or_group_clause',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'select_clause',
					annotations: {
						variant: 'select_clause',
						variantOf: '_select_or_group_clause',
						definedBy: 'enrich'
					}
				}
			]
		},
		group_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'group'
				},
				{
					type: 'FIELD',
					name: 'expression1',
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
					value: 'by'
				},
				{
					type: 'FIELD',
					name: 'expression2',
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
		select_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'select'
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
		conditional_expression: {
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
			value: 2
		},
		conditional_access_expression: {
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
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'member_binding_expression',
								annotations: {
									variant: 'member_binding_expression',
									variantOf: 'conditional_access_expression',
									definedBy: 'enrich'
								}
							},
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: 'bracketed_argument_list',
									annotations: {
										variant: 'element_binding_expression',
										variantOf: 'conditional_access_expression',
										definedBy: 'enrich'
									}
								},
								named: true,
								value: 'element_binding_expression'
							}
						]
					}
				]
			},
			value: 2
		},
		as_expression: {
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
						type: 'FIELD',
						name: 'operator',
						content: {
							type: 'STRING',
							value: 'as'
						}
					},
					{
						type: 'FIELD',
						name: 'right',
						content: {
							type: 'SYMBOL',
							name: 'type'
						}
					}
				]
			},
			value: 10
		},
		is_expression: {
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
						type: 'FIELD',
						name: 'operator',
						content: {
							type: 'STRING',
							value: 'is'
						}
					},
					{
						type: 'FIELD',
						name: 'right',
						content: {
							type: 'SYMBOL',
							name: 'type'
						}
					}
				]
			},
			value: 10
		},
		is_pattern_expression: {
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
						}
					},
					{
						type: 'STRING',
						value: 'is'
					},
					{
						type: 'FIELD',
						name: 'pattern',
						content: {
							type: 'SYMBOL',
							name: 'pattern'
						}
					}
				]
			},
			value: 10
		},
		cast_expression: {
			type: 'PREC',
			content: {
				type: 'PREC_DYNAMIC',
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
								name: 'type'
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
				value: 1
			},
			value: 17
		},
		checked_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: 'checked',
							annotations: {
								variantOf: 'checked_expression',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: 'unchecked',
							annotations: {
								variantOf: 'checked_expression',
								definedBy: 'enrich'
							}
						}
					]
				},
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
		invocation_expression: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'function',
						content: {
							type: 'SYMBOL',
							name: 'expression'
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
			value: 18
		},
		switch_expression: {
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
						type: 'STRING',
						value: 'switch'
					},
					{
						type: 'SYMBOL',
						name: '_switch_expression_body'
					}
				]
			},
			value: 15
		},
		_switch_expression_body: {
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
							name: 'switch_expression_arms',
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
		switch_expression_arm: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'pattern',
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
							type: 'FIELD',
							name: 'when_clause',
							content: {
								type: 'SYMBOL',
								name: 'when_clause'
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
					value: '=>'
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
		when_clause: {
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
		await_expression: {
			type: 'PREC_RIGHT',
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
			value: 17
		},
		throw_expression: {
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
				}
			]
		},
		element_access_expression: {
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
						}
					},
					{
						type: 'FIELD',
						name: 'subscript',
						content: {
							type: 'SYMBOL',
							name: 'bracketed_argument_list'
						}
					}
				]
			},
			value: 18
		},
		interpolated_string_expression: {
			type: 'CHOICE',
			members: [
				{
					type: 'SEQ',
					members: [
						{
							type: 'ALIAS',
							content: {
								type: 'SYMBOL',
								name: 'interpolation_regular_start'
							},
							named: true,
							value: 'interpolation_start'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'SYMBOL',
								name: 'interpolation_start_quote'
							},
							named: false,
							value: '"'
						},
						{
							type: 'FIELD',
							name: 'interpolated_string_contents',
							content: {
								type: 'REPEAT',
								content: {
									type: 'SYMBOL',
									name: '_interpolated_string_content'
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
								name: 'interpolation_end_quote'
							},
							named: false,
							value: '"'
						}
					],
					annotations: {
						variantOf: 'interpolated_string_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'ALIAS',
							content: {
								type: 'SYMBOL',
								name: 'interpolation_verbatim_start'
							},
							named: true,
							value: 'interpolation_start'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'SYMBOL',
								name: 'interpolation_start_quote'
							},
							named: false,
							value: '"'
						},
						{
							type: 'FIELD',
							name: 'interpolated_verbatim_string_contents',
							content: {
								type: 'REPEAT',
								content: {
									type: 'SYMBOL',
									name: '_interpolated_verbatim_string_content'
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
								name: 'interpolation_end_quote'
							},
							named: false,
							value: '"'
						}
					],
					annotations: {
						variantOf: 'interpolated_string_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'ALIAS',
							content: {
								type: 'SYMBOL',
								name: 'interpolation_raw_start'
							},
							named: true,
							value: 'interpolation_start'
						},
						{
							type: 'ALIAS',
							content: {
								type: 'SYMBOL',
								name: 'interpolation_start_quote'
							},
							named: true,
							value: 'interpolation_quote'
						},
						{
							type: 'FIELD',
							name: 'interpolated_raw_string_contents',
							content: {
								type: 'REPEAT',
								content: {
									type: 'SYMBOL',
									name: '_interpolated_raw_string_content'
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
								name: 'interpolation_end_quote'
							},
							named: true,
							value: 'interpolation_quote'
						}
					],
					annotations: {
						variantOf: 'interpolated_string_expression',
						definedBy: 'enrich'
					}
				}
			]
		},
		_interpolated_string_content: {
			type: 'CHOICE',
			members: [
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: 'interpolation_string_content',
						annotations: {
							variant: 'string_content',
							variantOf: '_interpolated_string_content',
							definedBy: 'enrich'
						}
					},
					named: true,
					value: 'string_content'
				},
				{
					type: 'SYMBOL',
					name: 'escape_sequence',
					annotations: {
						variant: 'escape_sequence',
						variantOf: '_interpolated_string_content',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'interpolation',
					annotations: {
						variant: 'interpolation',
						variantOf: '_interpolated_string_content',
						definedBy: 'enrich'
					}
				}
			]
		},
		_interpolated_verbatim_string_content: {
			type: 'CHOICE',
			members: [
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: 'interpolation_string_content',
						annotations: {
							variant: 'string_content',
							variantOf: '_interpolated_verbatim_string_content',
							definedBy: 'enrich'
						}
					},
					named: true,
					value: 'string_content'
				},
				{
					type: 'SYMBOL',
					name: 'interpolation',
					annotations: {
						variant: 'interpolation',
						variantOf: '_interpolated_verbatim_string_content',
						definedBy: 'enrich'
					}
				}
			]
		},
		_interpolated_raw_string_content: {
			type: 'CHOICE',
			members: [
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: 'interpolation_string_content',
						annotations: {
							variant: 'string_content',
							variantOf: '_interpolated_raw_string_content',
							definedBy: 'enrich'
						}
					},
					named: true,
					value: 'string_content'
				},
				{
					type: 'SYMBOL',
					name: 'interpolation',
					annotations: {
						variant: 'interpolation',
						variantOf: '_interpolated_raw_string_content',
						definedBy: 'enrich'
					}
				}
			]
		},
		interpolation: {
			type: 'SEQ',
			members: [
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: 'interpolation_open_brace'
					},
					named: true,
					value: 'interpolation_brace'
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
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'interpolation_alignment_clause',
							content: {
								type: 'SYMBOL',
								name: 'interpolation_alignment_clause'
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
							name: 'interpolation_format_clause',
							content: {
								type: 'SYMBOL',
								name: 'interpolation_format_clause'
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
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: 'interpolation_close_brace'
					},
					named: true,
					value: 'interpolation_brace'
				}
			]
		},
		interpolation_alignment_clause: {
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
		},
		interpolation_format_clause: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: ':'
				},
				{
					type: 'SYMBOL',
					name: 'interpolation_format_clause_text'
				}
			]
		},
		interpolation_format_clause_text: {
			type: 'PATTERN',
			value: '[^}"]+'
		},
		member_access_expression: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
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
									name: 'predefined_type'
								},
								{
									type: 'SYMBOL',
									name: '_name'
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
									variantOf: 'member_access_expression',
									definedBy: 'enrich'
								}
							},
							{
								type: 'STRING',
								value: '->',
								annotations: {
									variantOf: 'member_access_expression',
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
							name: '_simple_name'
						}
					}
				]
			},
			value: 18
		},
		member_binding_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '.'
				},
				{
					type: 'FIELD',
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: '_simple_name'
					}
				}
			]
		},
		object_creation_expression: {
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
						name: 'type',
						content: {
							type: 'SYMBOL',
							name: 'type'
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
						name: 'initializer',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'SYMBOL',
									name: 'initializer_expression'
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
		_object_creation_type: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: '_name',
					annotations: {
						variant: 'name',
						variantOf: '_object_creation_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'nullable_type',
					annotations: {
						variant: 'nullable_type',
						variantOf: '_object_creation_type',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'predefined_type',
					annotations: {
						variant: 'predefined_type',
						variantOf: '_object_creation_type',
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
					name: 'non_lvalue_expression',
					content: {
						type: 'SYMBOL',
						name: 'non_lvalue_expression'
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
		_parenthesized_lvalue_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'SYMBOL',
					name: 'lvalue_expression'
				},
				{
					type: 'STRING',
					value: ')'
				}
			]
		},
		lambda_expression: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'SYMBOL',
						name: '_lambda_expression_init'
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
									name: 'block'
								},
								{
									type: 'SYMBOL',
									name: 'expression'
								}
							]
						}
					}
				]
			},
			value: -1
		},
		_lambda_expression_init: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'attribute_lists',
						content: {
							type: 'REPEAT',
							content: {
								type: 'SYMBOL',
								name: '_attribute_list'
							}
						},
						annotations: {
							fieldSource: 'enriched'
						}
					},
					{
						type: 'FIELD',
						name: 'elements',
						content: {
							type: 'REPEAT',
							content: {
								type: 'PREC',
								content: {
									type: 'CHOICE',
									members: [
										{
											type: 'ALIAS',
											content: {
												type: 'STRING',
												value: 'static'
											},
											named: true,
											value: 'modifier'
										},
										{
											type: 'ALIAS',
											content: {
												type: 'STRING',
												value: 'async'
											},
											named: true,
											value: 'modifier'
										}
									]
								},
								value: -1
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
								name: 'type',
								content: {
									type: 'SYMBOL',
									name: 'type'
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
							name: '_lambda_parameters'
						}
					}
				]
			},
			value: -1
		},
		_lambda_parameters: {
			type: 'PREC',
			content: {
				type: 'CHOICE',
				members: [
					{
						type: 'SYMBOL',
						name: 'parameter_list',
						annotations: {
							variant: 'parameter_list',
							variantOf: '_lambda_parameters',
							definedBy: 'enrich'
						}
					},
					{
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: 'identifier',
							annotations: {
								variant: 'implicit_parameter',
								variantOf: '_lambda_parameters',
								definedBy: 'enrich'
							}
						},
						named: true,
						value: 'implicit_parameter'
					}
				]
			},
			value: -1
		},
		array_creation_expression: {
			type: 'PREC_DYNAMIC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: 'new'
					},
					{
						type: 'FIELD',
						name: 'type',
						content: {
							type: 'SYMBOL',
							name: 'array_type'
						}
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'initializer_expression',
								content: {
									type: 'SYMBOL',
									name: 'initializer_expression'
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
			value: 17
		},
		anonymous_method_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'elements',
					content: {
						type: 'REPEAT',
						content: {
							type: 'PREC',
							content: {
								type: 'CHOICE',
								members: [
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'static'
										},
										named: true,
										value: 'modifier'
									},
									{
										type: 'ALIAS',
										content: {
											type: 'STRING',
											value: 'async'
										},
										named: true,
										value: 'modifier'
									}
								]
							},
							value: -1
						}
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'STRING',
					value: 'delegate'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'parameters',
							content: {
								type: 'SYMBOL',
								name: 'parameter_list'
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
		anonymous_object_creation_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'new'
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
							name: 'anonymous_object_member_declarators',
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
		_anonymous_object_member_declarator: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'anonymous_object_member_declarator_arm',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm',
						variantOf: '_anonymous_object_member_declarator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'expression',
					annotations: {
						variant: 'expression',
						variantOf: '_anonymous_object_member_declarator',
						definedBy: 'enrich'
					}
				}
			]
		},
		implicit_array_creation_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'new'
				},
				{
					type: 'STRING',
					value: '['
				},
				{
					type: 'REPEAT',
					content: {
						type: 'STRING',
						value: ','
					}
				},
				{
					type: 'STRING',
					value: ']'
				},
				{
					type: 'FIELD',
					name: 'initializer_expression',
					content: {
						type: 'SYMBOL',
						name: 'initializer_expression'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		implicit_object_creation_expression: {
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
						name: 'argument_list',
						content: {
							type: 'SYMBOL',
							name: 'argument_list'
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
								name: 'initializer_expression',
								content: {
									type: 'SYMBOL',
									name: 'initializer_expression'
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
		implicit_stackalloc_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'stackalloc'
				},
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
					name: 'initializer_expression',
					content: {
						type: 'SYMBOL',
						name: 'initializer_expression'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				}
			]
		},
		collection_expression: {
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
							name: 'collection_elements',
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
		collection_element: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'expression_element',
					annotations: {
						variant: 'expression_element',
						variantOf: 'collection_element',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'spread_element',
					annotations: {
						variant: 'spread_element',
						variantOf: 'collection_element',
						definedBy: 'enrich'
					}
				}
			]
		},
		expression_element: {
			type: 'PREC',
			content: {
				type: 'SYMBOL',
				name: 'expression'
			},
			value: 1
		},
		spread_element: {
			type: 'PREC_DYNAMIC',
			content: {
				type: 'PREC',
				content: {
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
								name: 'expression'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						}
					]
				},
				value: 16
			},
			value: 1
		},
		initializer_expression: {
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
							name: 'expressions',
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
		declaration_expression: {
			type: 'PREC_DYNAMIC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'type',
						content: {
							type: 'SYMBOL',
							name: 'type'
						}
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
			value: 1
		},
		default_expression: {
			type: 'PREC_RIGHT',
			content: {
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
								name: '_default_expression_optional1',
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
		with_expression: {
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
						value: 'with'
					},
					{
						type: 'SYMBOL',
						name: '_with_body'
					}
				]
			},
			value: 14
		},
		_with_body: {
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
							name: 'with_initializers',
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
		with_initializer: {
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
		sizeof_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'sizeof'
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
						name: 'type'
					}
				},
				{
					type: 'STRING',
					value: ')'
				}
			]
		},
		typeof_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'typeof'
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
						name: 'type'
					}
				},
				{
					type: 'STRING',
					value: ')'
				}
			]
		},
		makeref_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '__makeref'
				},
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
		ref_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'ref'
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
		reftype_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '__reftype'
				},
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
		refvalue_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '__refvalue'
				},
				{
					type: 'STRING',
					value: '('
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
					value: ','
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
					value: ')'
				}
			]
		},
		stackalloc_expression: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: 'stackalloc'
					},
					{
						type: 'FIELD',
						name: 'type',
						content: {
							type: 'SYMBOL',
							name: 'array_type'
						}
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'initializer_expression',
								content: {
									type: 'SYMBOL',
									name: 'initializer_expression'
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
		range_expression: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'expression1',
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
						value: '..'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'expression2',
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
					}
				]
			},
			value: 16
		},
		tuple_expression: {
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
							name: 'argument',
							content: {
								type: 'SYMBOL',
								name: 'argument'
							},
							annotations: {
								fieldSource: 'enriched'
							}
						},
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
										name: 'argument',
										content: {
											type: 'SYMBOL',
											name: 'argument'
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
		literal: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'null_literal',
					annotations: {
						variant: 'null',
						variantOf: 'literal',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'character_literal',
					annotations: {
						variant: 'character',
						variantOf: 'literal',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'integer_literal',
					annotations: {
						variant: 'integer',
						variantOf: 'literal',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'real_literal',
					annotations: {
						variant: 'real',
						variantOf: 'literal',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'boolean_literal',
					annotations: {
						variant: 'boolean',
						variantOf: 'literal',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'string_literal',
					annotations: {
						variant: 'string',
						variantOf: 'literal',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'verbatim_string_literal',
					annotations: {
						variant: 'verbatim_string',
						variantOf: 'literal',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'raw_string_literal',
					annotations: {
						variant: 'raw_string',
						variantOf: 'literal',
						definedBy: 'enrich'
					}
				}
			]
		},
		null_literal: {
			type: 'STRING',
			value: 'null'
		},
		character_literal: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: "'"
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'character_literal_content',
							annotations: {
								variant: 'content',
								variantOf: 'character_literal',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'escape_sequence',
							annotations: {
								variant: 'escape_sequence',
								variantOf: 'character_literal',
								definedBy: 'enrich'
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
		character_literal_content: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'PATTERN',
				value: "[^'\\\\]"
			}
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
				}
			]
		},
		real_literal: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'real_literal_arm1',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm1',
						variantOf: 'real_literal'
					}
				},
				{
					type: 'SYMBOL',
					name: 'real_literal_arm2',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm2',
						variantOf: 'real_literal'
					}
				},
				{
					type: 'SYMBOL',
					name: 'real_literal_arm3',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm3',
						variantOf: 'real_literal'
					}
				},
				{
					type: 'SYMBOL',
					name: 'real_literal_arm4',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm4',
						variantOf: 'real_literal',
						default: true
					}
				}
			]
		},
		string_literal: {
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
									name: 'string_literal_content'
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
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'string_literal_encoding',
							content: {
								type: 'SYMBOL',
								name: 'string_literal_encoding'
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
		string_literal_content: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'PREC',
				content: {
					type: 'PATTERN',
					value: '[^"\\\\\\n]+'
				},
				value: 1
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
				}
			]
		},
		string_literal_encoding: {
			type: 'IMMEDIATE_TOKEN',
			content: {
				type: 'PATTERN',
				value: '(u|U)8'
			}
		},
		verbatim_string_literal: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'verbatim_string_literal_arm1',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm1',
						variantOf: 'verbatim_string_literal'
					}
				},
				{
					type: 'SYMBOL',
					name: 'verbatim_string_literal_arm2',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm2',
						variantOf: 'verbatim_string_literal',
						default: true
					}
				}
			]
		},
		raw_string_literal: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'raw_string_start',
					content: {
						type: 'SYMBOL',
						name: 'raw_string_start'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'FIELD',
					name: 'raw_string_content',
					content: {
						type: 'SYMBOL',
						name: 'raw_string_content'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'FIELD',
					name: 'raw_string_end',
					content: {
						type: 'SYMBOL',
						name: 'raw_string_end'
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
							name: 'raw_string_literal_text'
						},
						{
							type: 'BLANK'
						}
					]
				}
			]
		},
		raw_string_literal_text: {
			type: 'PATTERN',
			value: '(u|U)8'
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
		_identifier_token: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'STRING',
								value: '@'
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'PATTERN',
						value:
							'(\\p{XID_Start}|_|\\\\u[0-9A-Fa-f]{4}|\\\\U[0-9A-Fa-f]{8})(\\p{XID_Continue}|\\\\u[0-9A-Fa-f]{4}|\\\\U[0-9A-Fa-f]{8})*'
					}
				]
			}
		},
		identifier: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: '_identifier_token',
					annotations: {
						variant: 'token',
						variantOf: 'identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: '_reserved_identifier',
					annotations: {
						variant: 'reserved_identifier',
						variantOf: 'identifier',
						definedBy: 'enrich'
					}
				}
			]
		},
		_reserved_identifier: {
			type: 'CHOICE',
			members: [
				{
					type: 'STRING',
					value: 'alias',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'ascending',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'by',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'descending',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'equals',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'file',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'from',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'global',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'group',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'into',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'join',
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
				},
				{
					type: 'STRING',
					value: 'notnull',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'on',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'orderby',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'scoped',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'select',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'unmanaged',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'var',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'when',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'where',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'yield',
					annotations: {
						variantOf: '_reserved_identifier',
						definedBy: 'enrich'
					}
				}
			]
		},
		preproc_if: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: 'preproc_if_text1'
						},
						named: false,
						value: '#if'
					},
					{
						type: 'FIELD',
						name: 'condition',
						content: {
							type: 'SYMBOL',
							name: '_preproc_expression'
						}
					},
					{
						type: 'SYMBOL',
						name: 'preproc_if_text2'
					},
					{
						type: 'FIELD',
						name: 'declarations',
						content: {
							type: 'REPEAT',
							content: {
								type: 'SYMBOL',
								name: 'declaration'
							}
						},
						annotations: {
							fieldSource: 'enriched'
						}
					},
					{
						type: 'FIELD',
						name: 'alternative',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'CHOICE',
									members: [
										{
											type: 'SYMBOL',
											name: 'preproc_else'
										},
										{
											type: 'SYMBOL',
											name: 'preproc_elif'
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
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: 'preproc_if_text3'
						},
						named: false,
						value: '#endif'
					}
				]
			},
			value: 0
		},
		preproc_if_text1: {
			type: 'PATTERN',
			value: '#[ \t]*if'
		},
		preproc_if_text2: {
			type: 'PATTERN',
			value: '\\n'
		},
		preproc_if_text3: {
			type: 'PATTERN',
			value: '#[ \t]*endif'
		},
		preproc_else: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: 'preproc_else_text'
						},
						named: false,
						value: '#else'
					},
					{
						type: 'FIELD',
						name: 'declarations',
						content: {
							type: 'REPEAT',
							content: {
								type: 'SYMBOL',
								name: 'declaration'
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
		preproc_else_text: {
			type: 'PATTERN',
			value: '#[ \t]*else'
		},
		preproc_elif: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: 'preproc_elif_text'
						},
						named: false,
						value: '#elif'
					},
					{
						type: 'FIELD',
						name: 'condition',
						content: {
							type: 'SYMBOL',
							name: '_preproc_expression'
						}
					},
					{
						type: 'SYMBOL',
						name: 'preproc_if_text2'
					},
					{
						type: 'FIELD',
						name: 'declarations',
						content: {
							type: 'REPEAT',
							content: {
								type: 'SYMBOL',
								name: 'declaration'
							}
						},
						annotations: {
							fieldSource: 'enriched'
						}
					},
					{
						type: 'FIELD',
						name: 'alternative',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'CHOICE',
									members: [
										{
											type: 'SYMBOL',
											name: 'preproc_else'
										},
										{
											type: 'SYMBOL',
											name: 'preproc_elif'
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
		preproc_elif_text: {
			type: 'PATTERN',
			value: '#[ \t]*elif'
		},
		preproc_if_in_top_level: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: 'preproc_if_text1'
						},
						named: false,
						value: '#if'
					},
					{
						type: 'FIELD',
						name: 'condition',
						content: {
							type: 'SYMBOL',
							name: '_preproc_expression'
						}
					},
					{
						type: 'SYMBOL',
						name: 'preproc_if_text2'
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
										name: '_top_level_item_no_statement'
									},
									{
										type: 'SYMBOL',
										name: 'statement'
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
						name: 'alternative',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'CHOICE',
									members: [
										{
											type: 'SYMBOL',
											name: 'preproc_else_in_top_level'
										},
										{
											type: 'SYMBOL',
											name: 'preproc_elif_in_top_level'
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
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: 'preproc_if_text3'
						},
						named: false,
						value: '#endif'
					}
				]
			},
			value: 0
		},
		preproc_else_in_top_level: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: 'preproc_else_text'
						},
						named: false,
						value: '#else'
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
										name: '_top_level_item_no_statement'
									},
									{
										type: 'SYMBOL',
										name: 'statement'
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
			value: 0
		},
		preproc_elif_in_top_level: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: 'preproc_elif_text'
						},
						named: false,
						value: '#elif'
					},
					{
						type: 'FIELD',
						name: 'condition',
						content: {
							type: 'SYMBOL',
							name: '_preproc_expression'
						}
					},
					{
						type: 'SYMBOL',
						name: 'preproc_if_text2'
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
										name: '_top_level_item_no_statement'
									},
									{
										type: 'SYMBOL',
										name: 'statement'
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
						name: 'alternative',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'CHOICE',
									members: [
										{
											type: 'SYMBOL',
											name: 'preproc_else_in_top_level'
										},
										{
											type: 'SYMBOL',
											name: 'preproc_elif_in_top_level'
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
		preproc_if_in_expression: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: 'preproc_if_text1'
						},
						named: false,
						value: '#if'
					},
					{
						type: 'FIELD',
						name: 'condition',
						content: {
							type: 'SYMBOL',
							name: '_preproc_expression'
						}
					},
					{
						type: 'SYMBOL',
						name: 'preproc_if_text2'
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
						type: 'FIELD',
						name: 'alternative',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'CHOICE',
									members: [
										{
											type: 'SYMBOL',
											name: 'preproc_else_in_expression'
										},
										{
											type: 'SYMBOL',
											name: 'preproc_elif_in_expression'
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
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: 'preproc_if_text3'
						},
						named: false,
						value: '#endif'
					}
				]
			},
			value: -2
		},
		preproc_else_in_expression: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: 'preproc_else_text'
						},
						named: false,
						value: '#else'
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
					}
				]
			},
			value: -2
		},
		preproc_elif_in_expression: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: 'preproc_elif_text'
						},
						named: false,
						value: '#elif'
					},
					{
						type: 'FIELD',
						name: 'condition',
						content: {
							type: 'SYMBOL',
							name: '_preproc_expression'
						}
					},
					{
						type: 'SYMBOL',
						name: 'preproc_if_text2'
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
						type: 'FIELD',
						name: 'alternative',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'CHOICE',
									members: [
										{
											type: 'SYMBOL',
											name: 'preproc_else_in_expression'
										},
										{
											type: 'SYMBOL',
											name: 'preproc_elif_in_expression'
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
			value: -2
		},
		preproc_if_in_enum_member_declaration: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: 'preproc_if_text1'
						},
						named: false,
						value: '#if'
					},
					{
						type: 'FIELD',
						name: 'condition',
						content: {
							type: 'SYMBOL',
							name: '_preproc_expression'
						}
					},
					{
						type: 'SYMBOL',
						name: 'preproc_if_text2'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'enum_member_declaration',
								content: {
									type: 'SYMBOL',
									name: 'enum_member_declaration'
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
						name: 'alternative',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'CHOICE',
									members: [
										{
											type: 'SYMBOL',
											name: 'preproc_else_in_enum_member_declaration'
										},
										{
											type: 'SYMBOL',
											name: 'preproc_elif_in_enum_member_declaration'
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
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: 'preproc_if_text3'
						},
						named: false,
						value: '#endif'
					}
				]
			},
			value: 0
		},
		preproc_else_in_enum_member_declaration: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: 'preproc_else_text'
						},
						named: false,
						value: '#else'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'enum_member_declaration',
								content: {
									type: 'SYMBOL',
									name: 'enum_member_declaration'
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
		preproc_elif_in_enum_member_declaration: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: 'preproc_elif_text'
						},
						named: false,
						value: '#elif'
					},
					{
						type: 'FIELD',
						name: 'condition',
						content: {
							type: 'SYMBOL',
							name: '_preproc_expression'
						}
					},
					{
						type: 'SYMBOL',
						name: 'preproc_if_text2'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'enum_member_declaration',
								content: {
									type: 'SYMBOL',
									name: 'enum_member_declaration'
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
						name: 'alternative',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'CHOICE',
									members: [
										{
											type: 'SYMBOL',
											name: 'preproc_else_in_enum_member_declaration'
										},
										{
											type: 'SYMBOL',
											name: 'preproc_elif_in_enum_member_declaration'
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
		preproc_if_in_attribute_list: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: 'preproc_if_text1'
						},
						named: false,
						value: '#if'
					},
					{
						type: 'FIELD',
						name: 'condition',
						content: {
							type: 'SYMBOL',
							name: '_preproc_expression'
						}
					},
					{
						type: 'SYMBOL',
						name: 'preproc_if_text2'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'attribute_list',
								content: {
									type: 'SYMBOL',
									name: 'attribute_list'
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
						name: 'alternative',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'CHOICE',
									members: [
										{
											type: 'SYMBOL',
											name: 'preproc_else_in_attribute_list'
										},
										{
											type: 'SYMBOL',
											name: 'preproc_elif_in_attribute_list'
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
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: 'preproc_if_text3'
						},
						named: false,
						value: '#endif'
					}
				]
			},
			value: -1
		},
		preproc_else_in_attribute_list: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: 'preproc_else_text'
						},
						named: false,
						value: '#else'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'attribute_list',
								content: {
									type: 'SYMBOL',
									name: 'attribute_list'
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
			value: -1
		},
		preproc_elif_in_attribute_list: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'ALIAS',
						content: {
							type: 'SYMBOL',
							name: 'preproc_elif_text'
						},
						named: false,
						value: '#elif'
					},
					{
						type: 'FIELD',
						name: 'condition',
						content: {
							type: 'SYMBOL',
							name: '_preproc_expression'
						}
					},
					{
						type: 'SYMBOL',
						name: 'preproc_if_text2'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'FIELD',
								name: 'attribute_list',
								content: {
									type: 'SYMBOL',
									name: 'attribute_list'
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
						name: 'alternative',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'CHOICE',
									members: [
										{
											type: 'SYMBOL',
											name: 'preproc_else_in_attribute_list'
										},
										{
											type: 'SYMBOL',
											name: 'preproc_elif_in_attribute_list'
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
			value: -1
		},
		preproc_arg: {
			type: 'TOKEN',
			content: {
				type: 'PREC',
				content: {
					type: 'PATTERN',
					value: '\\S([^/\\n]|\\/[^*]|\\\\\\r?\\n)*'
				},
				value: -1
			}
		},
		preproc_directive: {
			type: 'PATTERN',
			value: '#[ \\t]*[a-zA-Z0-9]\\w*'
		},
		_preproc_expression: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'identifier',
					annotations: {
						variant: 'identifier',
						variantOf: '_preproc_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'boolean_literal',
					annotations: {
						variant: 'boolean',
						variantOf: '_preproc_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'integer_literal',
					annotations: {
						variant: 'integer',
						variantOf: '_preproc_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'character_literal',
					annotations: {
						variant: 'character',
						variantOf: '_preproc_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: 'preproc_unary_expression',
						annotations: {
							variant: 'unary',
							variantOf: '_preproc_expression',
							definedBy: 'enrich'
						}
					},
					named: true,
					value: 'unary_expression'
				},
				{
					type: 'SYMBOL',
					name: 'preproc_binary_expression',
					annotations: {
						variant: 'binary',
						variantOf: '_preproc_expression',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'preproc_parenthesized_expression',
					annotations: {
						variant: 'parenthesized',
						variantOf: '_preproc_expression',
						definedBy: 'enrich'
					}
				}
			]
		},
		preproc_parenthesized_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'SYMBOL',
					name: '_preproc_expression'
				},
				{
					type: 'STRING',
					value: ')'
				}
			]
		},
		preproc_unary_expression: {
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
						name: 'argument',
						content: {
							type: 'SYMBOL',
							name: '_preproc_expression'
						}
					}
				]
			},
			value: 17
		},
		preproc_binary_expression: {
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
									name: '_preproc_expression'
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
									name: '_preproc_expression'
								}
							}
						],
						annotations: {
							variantOf: 'preproc_binary_expression',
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
									name: '_preproc_expression'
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
									name: '_preproc_expression'
								}
							}
						],
						annotations: {
							variantOf: 'preproc_binary_expression',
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
									name: '_preproc_expression'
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
									name: '_preproc_expression'
								}
							}
						],
						annotations: {
							variantOf: 'preproc_binary_expression',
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
									name: '_preproc_expression'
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
									name: '_preproc_expression'
								}
							}
						],
						annotations: {
							variantOf: 'preproc_binary_expression',
							definedBy: 'enrich'
						}
					},
					value: 9
				}
			]
		},
		preproc_region: {
			type: 'SEQ',
			members: [
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: 'preproc_region_text'
					},
					named: false,
					value: '#region'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'content',
							content: {
								type: 'SYMBOL',
								name: 'preproc_arg'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'SYMBOL',
					name: 'preproc_if_text2'
				}
			]
		},
		preproc_region_text: {
			type: 'PATTERN',
			value: '#[ \t]*region'
		},
		preproc_endregion: {
			type: 'SEQ',
			members: [
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: 'preproc_endregion_text'
					},
					named: false,
					value: '#endregion'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'FIELD',
							name: 'content',
							content: {
								type: 'SYMBOL',
								name: 'preproc_arg'
							}
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'SYMBOL',
					name: 'preproc_if_text2'
				}
			]
		},
		preproc_endregion_text: {
			type: 'PATTERN',
			value: '#[ \t]*endregion'
		},
		preproc_line: {
			type: 'SEQ',
			members: [
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: 'preproc_line_text'
					},
					named: false,
					value: '#line'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: 'default',
							annotations: {
								variantOf: 'preproc_line',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: 'hidden',
							annotations: {
								variantOf: 'preproc_line',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'preproc_line_arm1',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm1',
								variantOf: 'preproc_line',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'preproc_line_arm2',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm2',
								variantOf: 'preproc_line',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'SYMBOL',
					name: 'preproc_if_text2'
				}
			]
		},
		preproc_line_text: {
			type: 'PATTERN',
			value: '#[ \t]*line'
		},
		preproc_pragma: {
			type: 'SEQ',
			members: [
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: 'preproc_pragma_text'
					},
					named: false,
					value: '#pragma'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'preproc_pragma_arm1',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm1',
								variantOf: 'preproc_pragma',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'preproc_pragma_arm2',
							annotations: {
								symbolSource: 'group-lift',
								variant: 'arm2',
								variantOf: 'preproc_pragma',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'SYMBOL',
					name: 'preproc_if_text2'
				}
			]
		},
		preproc_pragma_text: {
			type: 'PATTERN',
			value: '#[ \t]*pragma'
		},
		preproc_nullable: {
			type: 'SEQ',
			members: [
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: 'preproc_nullable_text'
					},
					named: false,
					value: '#nullable'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: 'enable',
							annotations: {
								variantOf: 'preproc_nullable',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: 'disable',
							annotations: {
								variantOf: 'preproc_nullable',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: 'restore',
							annotations: {
								variantOf: 'preproc_nullable',
								definedBy: 'enrich'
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
									value: 'annotations',
									annotations: {
										variantOf: 'preproc_nullable',
										definedBy: 'enrich'
									}
								},
								{
									type: 'STRING',
									value: 'warnings',
									annotations: {
										variantOf: 'preproc_nullable',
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
					type: 'SYMBOL',
					name: 'preproc_if_text2'
				}
			]
		},
		preproc_nullable_text: {
			type: 'PATTERN',
			value: '#[ \t]*nullable'
		},
		preproc_error: {
			type: 'SEQ',
			members: [
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: 'preproc_error_text'
					},
					named: false,
					value: '#error'
				},
				{
					type: 'FIELD',
					name: 'preproc_arg',
					content: {
						type: 'SYMBOL',
						name: 'preproc_arg'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'SYMBOL',
					name: 'preproc_if_text2'
				}
			]
		},
		preproc_error_text: {
			type: 'PATTERN',
			value: '#[ \t]*error'
		},
		preproc_warning: {
			type: 'SEQ',
			members: [
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: 'preproc_warning_text'
					},
					named: false,
					value: '#warning'
				},
				{
					type: 'FIELD',
					name: 'preproc_arg',
					content: {
						type: 'SYMBOL',
						name: 'preproc_arg'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'SYMBOL',
					name: 'preproc_if_text2'
				}
			]
		},
		preproc_warning_text: {
			type: 'PATTERN',
			value: '#[ \t]*warning'
		},
		preproc_define: {
			type: 'SEQ',
			members: [
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: 'preproc_define_text'
					},
					named: false,
					value: '#define'
				},
				{
					type: 'FIELD',
					name: 'preproc_arg',
					content: {
						type: 'SYMBOL',
						name: 'preproc_arg'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'SYMBOL',
					name: 'preproc_if_text2'
				}
			]
		},
		preproc_define_text: {
			type: 'PATTERN',
			value: '#[ \t]*define'
		},
		preproc_undef: {
			type: 'SEQ',
			members: [
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: 'preproc_undef_text'
					},
					named: false,
					value: '#undef'
				},
				{
					type: 'FIELD',
					name: 'preproc_arg',
					content: {
						type: 'SYMBOL',
						name: 'preproc_arg'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'SYMBOL',
					name: 'preproc_if_text2'
				}
			]
		},
		preproc_undef_text: {
			type: 'PATTERN',
			value: '#[ \t]*undef'
		},
		shebang_directive: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '#!'
					},
					{
						type: 'PATTERN',
						value: '.*'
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
		_kw_global: {
			type: 'STRING',
			value: 'global'
		},
		_kw_unsafe: {
			type: 'STRING',
			value: 'unsafe'
		},
		_kw_ref: {
			type: 'STRING',
			value: 'ref'
		},
		_kw_checked: {
			type: 'STRING',
			value: 'checked'
		},
		_kw_extern: {
			type: 'STRING',
			value: 'extern'
		},
		_kw_readonly: {
			type: 'STRING',
			value: 'readonly'
		},
		_kw_await: {
			type: 'STRING',
			value: 'await'
		},
		_kw_using: {
			type: 'STRING',
			value: 'using'
		},
		integer_literal_arm1: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'PATTERN',
						value: '([0-9][0-9_]*[0-9]|[0-9])'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'PATTERN',
								value: '([uU][lL]?|[lL][uU]?)'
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
						value: '0[xX][0-9a-fA-F_]*[0-9a-fA-F]+'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'PATTERN',
								value: '([uU][lL]?|[lL][uU]?)'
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
						value: '0[bB][01_]*[01]+'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'PATTERN',
								value: '([uU][lL]?|[lL][uU]?)'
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
		real_literal_arm1: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'PATTERN',
						value: '([0-9][0-9_]*[0-9]|[0-9])'
					},
					{
						type: 'STRING',
						value: '.'
					},
					{
						type: 'PATTERN',
						value: '([0-9][0-9_]*[0-9]|[0-9])'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'PATTERN',
								value: '[eE][+-]?[0-9][0-9_]*'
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
								value: '[fFdDmM]'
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
		real_literal_arm2: {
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
						value: '([0-9][0-9_]*[0-9]|[0-9])'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'PATTERN',
								value: '[eE][+-]?[0-9][0-9_]*'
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
								value: '[fFdDmM]'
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
		real_literal_arm3: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'PATTERN',
						value: '([0-9][0-9_]*[0-9]|[0-9])'
					},
					{
						type: 'PATTERN',
						value: '[eE][+-]?[0-9][0-9_]*'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'PATTERN',
								value: '[fFdDmM]'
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
		real_literal_arm4: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'PATTERN',
						value: '([0-9][0-9_]*[0-9]|[0-9])'
					},
					{
						type: 'PATTERN',
						value: '[fFdDmM]'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		escape_sequence_arm1: {
			type: 'TOKEN',
			content: {
				type: 'PATTERN',
				value: '\\\\x[0-9a-fA-F]{1,4}'
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		escape_sequence_arm2: {
			type: 'TOKEN',
			content: {
				type: 'PATTERN',
				value: '\\\\u[0-9a-fA-F]{4}'
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		escape_sequence_arm3: {
			type: 'TOKEN',
			content: {
				type: 'PATTERN',
				value: '\\\\U[0-9a-fA-F]{8}'
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		escape_sequence_arm4: {
			type: 'TOKEN',
			content: {
				type: 'PATTERN',
				value: '\\\\[abefnrtv\'\\"\\\\\\?0]'
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		verbatim_string_literal_arm1: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '@"'
					},
					{
						type: 'REPEAT',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'PATTERN',
									value: '[^"]'
								},
								{
									type: 'STRING',
									value: '""'
								}
							]
						}
					},
					{
						type: 'STRING',
						value: '"'
					},
					{
						type: 'PATTERN',
						value: '(u|U)8'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
		},
		verbatim_string_literal_arm2: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '@"'
					},
					{
						type: 'REPEAT',
						content: {
							type: 'CHOICE',
							members: [
								{
									type: 'PATTERN',
									value: '[^"]'
								},
								{
									type: 'STRING',
									value: '""'
								}
							]
						}
					},
					{
						type: 'STRING',
						value: '"'
					}
				]
			},
			annotations: {
				tokenForm: true,
				hoisted: true
			}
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
						value: '[^\\n\\r]*'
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
		attributes: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: 'attribute'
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
									name: 'attribute'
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
		_attribute_argument_list_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'attribute_argument',
					content: {
						type: 'SYMBOL',
						name: 'attribute_argument'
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
								name: 'attribute_argument',
								content: {
									type: 'SYMBOL',
									name: 'attribute_argument'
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
		enum_member_declaration_list_elements: {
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
								name: 'enum_member_declaration'
							},
							{
								type: 'SYMBOL',
								name: 'preproc_if_in_enum_member_declaration'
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
											name: 'enum_member_declaration'
										},
										{
											type: 'SYMBOL',
											name: 'preproc_if_in_enum_member_declaration'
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
		_enum_member_declaration_optional1: {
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
			],
			annotations: {
				hoisted: true
			}
		},
		_record_base_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: ','
				},
				{
					type: 'SEQ',
					members: [
						{
							type: 'FIELD',
							name: 'name',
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
										name: 'name',
										content: {
											type: 'SYMBOL',
											name: '_name'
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
			],
			annotations: {
				hoisted: true
			}
		},
		_bracketed_parameter_list_optional1: {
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
								name: 'parameter'
							},
							{
								type: 'SYMBOL',
								name: '_parameter_array'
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
											name: 'parameter'
										},
										{
											type: 'SYMBOL',
											name: '_parameter_array'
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
		_property_declaration_optional1: {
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
		_parameter_optional1: {
			type: 'SEQ',
			members: [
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
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_argument_list_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'argument',
					content: {
						type: 'SYMBOL',
						name: 'argument'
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
								name: 'argument',
								content: {
									type: 'SYMBOL',
									name: 'argument'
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
		tuple_pattern_element_name: {
			type: 'FIELD',
			name: 'name',
			content: {
				type: 'SYMBOL',
				name: 'identifier'
			},
			annotations: {
				hoisted: true
			}
		},
		_tuple_pattern_element: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'tuple_pattern_element_name',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'name',
						variantOf: '_tuple_pattern_element',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'discard',
					annotations: {
						variant: 'discard',
						variantOf: '_tuple_pattern_element',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'tuple_pattern',
					annotations: {
						variant: 'tuple_pattern',
						variantOf: '_tuple_pattern_element',
						definedBy: 'enrich'
					}
				}
			]
		},
		_argument_optional1: {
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
				}
			],
			annotations: {
				hoisted: true
			}
		},
		arguments: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: 'argument'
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
									name: 'argument'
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
		_calling_convention_optional1: {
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
								type: 'CHOICE',
								members: [
									{
										type: 'STRING',
										value: 'Cdecl'
									},
									{
										type: 'STRING',
										value: 'Stdcall'
									},
									{
										type: 'STRING',
										value: 'Thiscall'
									},
									{
										type: 'STRING',
										value: 'Fastcall'
									},
									{
										type: 'SYMBOL',
										name: 'identifier'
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
													type: 'STRING',
													value: 'Cdecl'
												},
												{
													type: 'STRING',
													value: 'Stdcall'
												},
												{
													type: 'STRING',
													value: 'Thiscall'
												},
												{
													type: 'STRING',
													value: 'Fastcall'
												},
												{
													type: 'SYMBOL',
													name: 'identifier'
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
					value: ']'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		for_statement_conditions_initializer: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'variable_declaration',
					annotations: {
						variant: 'variable_declaration',
						variantOf: 'for_statement_conditions_initializer',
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
						variantOf: 'for_statement_conditions_initializer',
						definedBy: 'enrich'
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		__for_statement_conditions_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: 'expression'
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
								name: 'expression'
							}
						]
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		switch_section_arm1: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'SYMBOL',
						name: 'pattern'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'when_clause'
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
		switch_section_arm2: {
			type: 'PREC_LEFT',
			content: {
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
								name: 'expression',
								annotations: {
									variant: 'expression',
									variantOf: 'switch_section_arm2',
									definedBy: 'enrich'
								}
							},
							{
								type: 'SYMBOL',
								name: 'switch_section_arm1',
								annotations: {
									symbolSource: 'group-lift',
									variant: 'switch_section_arm1',
									variantOf: 'switch_section_arm2',
									definedBy: 'enrich'
								}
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
		list_pattern_elements: {
			type: 'PREC_RIGHT',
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
									name: 'pattern'
								},
								{
									type: 'STRING',
									value: '..'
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
												name: 'pattern'
											},
											{
												type: 'STRING',
												value: '..'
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
			value: 0,
			annotations: {
				hoisted: true
			}
		},
		recursive_pattern_arm1: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'SYMBOL',
						name: 'positional_pattern_clause'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'property_pattern_clause'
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
		recursive_pattern_arm2: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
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
								name: 'recursive_pattern_arm1',
								annotations: {
									symbolSource: 'group-lift',
									variant: 'recursive_pattern_arm1',
									variantOf: 'recursive_pattern_arm2',
									definedBy: 'enrich'
								}
							},
							{
								type: 'SYMBOL',
								name: 'property_pattern_clause',
								annotations: {
									variant: 'property_pattern_clause',
									variantOf: 'recursive_pattern_arm2',
									definedBy: 'enrich'
								}
							}
						]
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_variable_designation'
								},
								named: true,
								value: 'variable_designation',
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
			value: 0,
			annotations: {
				hoisted: true
			}
		},
		recursive_pattern_arm3: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'SYMBOL',
						name: 'positional_pattern_clause'
					},
					{
						type: 'SYMBOL',
						name: 'property_pattern_clause'
					}
				]
			},
			value: 0,
			annotations: {
				hoisted: true
			}
		},
		recursive_pattern_arm4: {
			type: 'PREC_LEFT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'recursive_pattern_arm3',
								annotations: {
									symbolSource: 'group-lift',
									variant: 'recursive_pattern_arm3',
									variantOf: 'recursive_pattern_arm4',
									definedBy: 'enrich'
								}
							},
							{
								type: 'SYMBOL',
								name: 'property_pattern_clause',
								annotations: {
									variant: 'property_pattern_clause',
									variantOf: 'recursive_pattern_arm4',
									definedBy: 'enrich'
								}
							}
						]
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'ALIAS',
								content: {
									type: 'SYMBOL',
									name: '_variable_designation'
								},
								named: true,
								value: 'variable_designation',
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
			value: 0,
			annotations: {
				hoisted: true
			}
		},
		_positional_pattern_clause_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'subpattern',
					content: {
						type: 'SYMBOL',
						name: 'subpattern'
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
								name: 'subpattern',
								content: {
									type: 'SYMBOL',
									name: 'subpattern'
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
		subpatterns: {
			type: 'PREC',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'FIELD',
						name: 'item',
						content: {
							type: 'SYMBOL',
							name: 'subpattern'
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
										name: 'subpattern'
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
		_parenthesized_variable_designation_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'variable_designation',
					content: {
						type: 'SYMBOL',
						name: '_variable_designation'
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
								name: 'variable_designation',
								content: {
									type: 'SYMBOL',
									name: '_variable_designation'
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
		switch_expression_arms: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: 'switch_expression_arm'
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
									name: 'switch_expression_arm'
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
		anonymous_object_member_declarators: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: '_anonymous_object_member_declarator'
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
									name: '_anonymous_object_member_declarator'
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
		collection_elements: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: 'collection_element'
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
									name: 'collection_element'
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
		_default_expression_optional1: {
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
		with_initializers: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'item',
					content: {
						type: 'SYMBOL',
						name: 'with_initializer'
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
									name: 'with_initializer'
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
		preproc_line_arm1: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: 'integer_literal'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'string_literal'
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
		preproc_line_arm2: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'SYMBOL',
					name: 'integer_literal'
				},
				{
					type: 'STRING',
					value: ','
				},
				{
					type: 'SYMBOL',
					name: 'integer_literal'
				},
				{
					type: 'STRING',
					value: ')'
				},
				{
					type: 'STRING',
					value: '-'
				},
				{
					type: 'STRING',
					value: '('
				},
				{
					type: 'SYMBOL',
					name: 'integer_literal'
				},
				{
					type: 'STRING',
					value: ','
				},
				{
					type: 'SYMBOL',
					name: 'integer_literal'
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
							name: 'integer_literal'
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'SYMBOL',
					name: 'string_literal'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		_preproc_pragma_optional1: {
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
								name: 'integer_literal'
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
											name: 'integer_literal'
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
		preproc_pragma_arm1: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'warning'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: 'disable',
							annotations: {
								variantOf: 'preproc_pragma_arm1',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: 'restore',
							annotations: {
								variantOf: 'preproc_pragma_arm1',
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
							name: '_preproc_pragma_optional1',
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
		preproc_pragma_arm2: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'checksum'
				},
				{
					type: 'SYMBOL',
					name: 'string_literal'
				},
				{
					type: 'SYMBOL',
					name: 'string_literal'
				},
				{
					type: 'SYMBOL',
					name: 'string_literal'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		using_directive_arm: {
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
					name: 'name',
					content: {
						type: 'SYMBOL',
						name: 'identifier'
					}
				},
				{
					type: 'STRING',
					value: '='
				},
				{
					type: 'SYMBOL',
					name: 'type'
				}
			],
			annotations: {
				hoisted: true
			}
		},
		attribute_argument_arm: {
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
						type: 'CHOICE',
						members: [
							{
								type: 'STRING',
								value: ':',
								annotations: {
									variantOf: 'attribute_argument_arm',
									definedBy: 'enrich'
								}
							},
							{
								type: 'STRING',
								value: '=',
								annotations: {
									variantOf: 'attribute_argument_arm',
									definedBy: 'enrich'
								}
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
		record_base_arm: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: ':'
				},
				{
					type: 'FIELD',
					name: 'primary_constructor_base_type',
					content: {
						type: 'SYMBOL',
						name: 'primary_constructor_base_type'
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
							name: '_record_base_optional1',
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
		type_parameter_constraint_arm: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'class'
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
				}
			],
			annotations: {
				hoisted: true
			}
		},
		property_declaration_arm: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'accessors',
					content: {
						type: 'SYMBOL',
						name: 'accessor_list'
					}
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_property_declaration_optional1',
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
		calling_convention_arm: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: 'unmanaged'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: '_calling_convention_optional1',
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
		foreach_statement_initializer_arm: {
			type: 'SEQ',
			members: [
				{
					type: 'FIELD',
					name: 'type',
					content: {
						type: 'SYMBOL',
						name: 'type'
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
								type: 'SYMBOL',
								name: 'tuple_pattern'
							}
						]
					}
				}
			],
			annotations: {
				hoisted: true
			}
		},
		subpattern_arm: {
			type: 'PREC_RIGHT',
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
								type: 'STRING',
								value: ':'
							}
						],
						annotations: {
							variantOf: 'subpattern_arm',
							definedBy: 'enrich'
						}
					},
					{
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
							}
						],
						annotations: {
							variantOf: 'subpattern_arm',
							definedBy: 'enrich'
						}
					}
				]
			},
			value: 0,
			annotations: {
				hoisted: true
			}
		},
		query_body_group: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'SEQ',
						members: [
							{
								type: 'STRING',
								value: 'into'
							},
							{
								type: 'SYMBOL',
								name: 'identifier'
							}
						]
					},
					{
						type: 'SEQ',
						members: [
							{
								type: 'FIELD',
								name: 'query_clauses',
								content: {
									type: 'REPEAT',
									content: {
										type: 'SYMBOL',
										name: '_query_clause'
									}
								},
								annotations: {
									fieldSource: 'enriched'
								}
							},
							{
								type: 'SYMBOL',
								name: '_select_or_group_clause'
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
		anonymous_object_member_declarator_arm: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: 'identifier'
				},
				{
					type: 'STRING',
					value: '='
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
		_kw_static: {
			type: 'STRING',
			value: 'static'
		},
		_kw_operator: {
			type: 'STRING',
			value: 'operator'
		},
		_operator_declaration_operator: {
			type: 'CHOICE',
			members: [
				{
					type: 'STRING',
					value: '!',
					annotations: {
						variantOf: '_operator_declaration_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '~',
					annotations: {
						variantOf: '_operator_declaration_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '++',
					annotations: {
						variantOf: '_operator_declaration_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '--',
					annotations: {
						variantOf: '_operator_declaration_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'true',
					annotations: {
						variantOf: '_operator_declaration_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: 'false',
					annotations: {
						variantOf: '_operator_declaration_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '+',
					annotations: {
						variantOf: '_operator_declaration_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '-',
					annotations: {
						variantOf: '_operator_declaration_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '*',
					annotations: {
						variantOf: '_operator_declaration_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '/',
					annotations: {
						variantOf: '_operator_declaration_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '%',
					annotations: {
						variantOf: '_operator_declaration_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '^',
					annotations: {
						variantOf: '_operator_declaration_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '|',
					annotations: {
						variantOf: '_operator_declaration_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '&',
					annotations: {
						variantOf: '_operator_declaration_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '<<',
					annotations: {
						variantOf: '_operator_declaration_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '>>',
					annotations: {
						variantOf: '_operator_declaration_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '>>>',
					annotations: {
						variantOf: '_operator_declaration_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '==',
					annotations: {
						variantOf: '_operator_declaration_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '!=',
					annotations: {
						variantOf: '_operator_declaration_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '>',
					annotations: {
						variantOf: '_operator_declaration_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '<',
					annotations: {
						variantOf: '_operator_declaration_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '>=',
					annotations: {
						variantOf: '_operator_declaration_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '<=',
					annotations: {
						variantOf: '_operator_declaration_operator',
						definedBy: 'enrich'
					}
				}
			]
		},
		_assignment_expression_operator: {
			type: 'CHOICE',
			members: [
				{
					type: 'STRING',
					value: '=',
					annotations: {
						variantOf: '_assignment_expression_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '+=',
					annotations: {
						variantOf: '_assignment_expression_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '-=',
					annotations: {
						variantOf: '_assignment_expression_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '*=',
					annotations: {
						variantOf: '_assignment_expression_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '/=',
					annotations: {
						variantOf: '_assignment_expression_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '%=',
					annotations: {
						variantOf: '_assignment_expression_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '&=',
					annotations: {
						variantOf: '_assignment_expression_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '^=',
					annotations: {
						variantOf: '_assignment_expression_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '|=',
					annotations: {
						variantOf: '_assignment_expression_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '<<=',
					annotations: {
						variantOf: '_assignment_expression_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '>>=',
					annotations: {
						variantOf: '_assignment_expression_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '>>>=',
					annotations: {
						variantOf: '_assignment_expression_operator',
						definedBy: 'enrich'
					}
				},
				{
					type: 'STRING',
					value: '??=',
					annotations: {
						variantOf: '_assignment_expression_operator',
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

export type CsharpEnrichedShape = typeof csharpEnrichedShape;
