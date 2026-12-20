export const regexEnrichedShape = {
	name: 'regex',
	rules: {
		pattern: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'alternation',
					annotations: {
						variant: 'alternation',
						variantOf: 'pattern',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'term',
					annotations: {
						variant: 'term',
						variantOf: 'pattern',
						definedBy: 'enrich'
					}
				}
			]
		},
		alternation: {
			type: 'FIELD',
			name: 'terms',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'term'
							},
							{
								type: 'BLANK'
							}
						]
					},
					{
						type: 'REPEAT1',
						content: {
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
											name: 'term'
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
			annotations: {
				fieldSource: 'enriched'
			}
		},
		term: {
			type: 'REPEAT1',
			content: {
				type: 'SYMBOL',
				name: 'term_group',
				annotations: {
					symbolSource: 'group-lift',
					variant: 'group',
					variantOf: 'term',
					definedBy: 'enrich'
				}
			}
		},
		any_character: {
			type: 'STRING',
			value: '.'
		},
		start_assertion: {
			type: 'STRING',
			value: '^'
		},
		end_assertion: {
			type: 'STRING',
			value: '$'
		},
		boundary_assertion: {
			type: 'STRING',
			value: '\\b'
		},
		non_boundary_assertion: {
			type: 'STRING',
			value: '\\B'
		},
		lookaround_assertion: {
			type: 'CHOICE',
			members: [
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_lookahead_assertion',
						annotations: {
							variant: 'lookahead_assertion',
							variantOf: 'lookaround_assertion',
							definedBy: 'enrich'
						}
					},
					named: true,
					value: 'lookahead_assertion',
					annotations: {
						aliasSource: 'visible-group'
					}
				},
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: '_lookbehind_assertion',
						annotations: {
							variant: 'lookbehind_assertion',
							variantOf: 'lookaround_assertion',
							definedBy: 'enrich'
						}
					},
					named: true,
					value: 'lookbehind_assertion',
					annotations: {
						aliasSource: 'visible-group'
					}
				}
			]
		},
		_lookahead_assertion: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '(?'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: '=',
							annotations: {
								variantOf: 'lookaround_assertion',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: '!',
							annotations: {
								variantOf: 'lookaround_assertion',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'SYMBOL',
					name: 'pattern'
				},
				{
					type: 'STRING',
					value: ')'
				}
			]
		},
		_lookbehind_assertion: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '(?<'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: '=',
							annotations: {
								variantOf: 'lookaround_assertion',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: '!',
							annotations: {
								variantOf: 'lookaround_assertion',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'SYMBOL',
					name: 'pattern'
				},
				{
					type: 'STRING',
					value: ')'
				}
			]
		},
		pattern_character: {
			type: 'PATTERN',
			value: '[^\\^\\$\\\\\\.\\*\\+\\?\\(\\)\\[\\]\\|\\r?\\n]'
		},
		character_class: {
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
							value: '^'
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
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: '-'
							},
							named: true,
							value: 'class_character'
						},
						{
							type: 'BLANK'
						}
					]
				},
				{
					type: 'FIELD',
					name: 'class_atoms',
					content: {
						type: 'REPEAT',
						content: {
							type: 'SYMBOL',
							name: '_class_atom'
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
							type: 'ALIAS',
							content: {
								type: 'STRING',
								value: '-'
							},
							named: true,
							value: 'class_character'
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
		posix_character_class: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '[:'
				},
				{
					type: 'FIELD',
					name: 'posix_class_name',
					content: {
						type: 'SYMBOL',
						name: 'posix_class_name'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'STRING',
					value: ':]'
				}
			]
		},
		posix_class_name: {
			type: 'PATTERN',
			value: '[a-zA-Z]+'
		},
		class_range: {
			type: 'PREC_RIGHT',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'class_character',
								annotations: {
									variant: 'class_character',
									variantOf: 'class_range',
									definedBy: 'enrich'
								}
							},
							{
								type: 'SYMBOL',
								name: 'character_class_escape',
								annotations: {
									variant: 'character_class_escape',
									variantOf: 'class_range',
									definedBy: 'enrich'
								}
							},
							{
								type: 'SYMBOL',
								name: 'control_escape',
								annotations: {
									variant: 'control_escape',
									variantOf: 'class_range',
									definedBy: 'enrich'
								}
							},
							{
								type: 'ALIAS',
								content: {
									type: 'STRING',
									value: '-'
								},
								named: true,
								value: 'class_character'
							}
						]
					},
					{
						type: 'STRING',
						value: '-'
					},
					{
						type: 'CHOICE',
						members: [
							{
								type: 'SYMBOL',
								name: 'class_character',
								annotations: {
									variant: 'class_character',
									variantOf: 'class_range',
									definedBy: 'enrich'
								}
							},
							{
								type: 'SYMBOL',
								name: 'character_class_escape',
								annotations: {
									variant: 'character_class_escape',
									variantOf: 'class_range',
									definedBy: 'enrich'
								}
							},
							{
								type: 'SYMBOL',
								name: 'control_escape',
								annotations: {
									variant: 'control_escape',
									variantOf: 'class_range',
									definedBy: 'enrich'
								}
							},
							{
								type: 'ALIAS',
								content: {
									type: 'STRING',
									value: '-'
								},
								named: true,
								value: 'class_character'
							}
						]
					}
				]
			},
			value: 0
		},
		_class_atom: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'class_character',
					annotations: {
						variant: 'class_character',
						variantOf: '_class_atom',
						definedBy: 'enrich'
					}
				},
				{
					type: 'ALIAS',
					content: {
						type: 'STRING',
						value: '\\-'
					},
					named: true,
					value: 'identity_escape'
				},
				{
					type: 'SYMBOL',
					name: 'character_class_escape',
					annotations: {
						variant: 'character_class_escape',
						variantOf: '_class_atom',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: '_character_escape',
					annotations: {
						variant: 'character_escape',
						variantOf: '_class_atom',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'posix_character_class',
					annotations: {
						variant: 'posix_character_class',
						variantOf: '_class_atom',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'class_range',
					annotations: {
						variant: 'class_range',
						variantOf: '_class_atom',
						definedBy: 'enrich'
					}
				}
			]
		},
		class_character: {
			type: 'PATTERN',
			value: '[^\\\\\\]\\-]'
		},
		anonymous_capturing_group: {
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
		named_capturing_group: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'STRING',
							value: '(?<',
							annotations: {
								variantOf: 'named_capturing_group',
								definedBy: 'enrich'
							}
						},
						{
							type: 'STRING',
							value: '(?P<',
							annotations: {
								variantOf: 'named_capturing_group',
								definedBy: 'enrich'
							}
						}
					]
				},
				{
					type: 'FIELD',
					name: 'group_name',
					content: {
						type: 'SYMBOL',
						name: 'group_name'
					},
					annotations: {
						fieldSource: 'enriched'
					}
				},
				{
					type: 'STRING',
					value: '>'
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
		non_capturing_group: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '(?:'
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
		inline_flags_group: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '(?'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'flags',
							annotations: {
								variant: 'flags',
								variantOf: 'inline_flags_group',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SEQ',
							members: [
								{
									type: 'SYMBOL',
									name: 'flags'
								},
								{
									type: 'STRING',
									value: '-'
								},
								{
									type: 'SYMBOL',
									name: 'flags'
								}
							],
							annotations: {
								variantOf: 'inline_flags_group',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SEQ',
							members: [
								{
									type: 'STRING',
									value: '-'
								},
								{
									type: 'SYMBOL',
									name: 'flags'
								}
							],
							annotations: {
								variantOf: 'inline_flags_group',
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
							name: '_inline_flags_group_optional1',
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
		flags: {
			type: 'PATTERN',
			value: '[a-zA-Z]+'
		},
		zero_or_more: {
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
							type: 'ALIAS',
							named: true,
							value: 'lazy',
							content: {
								type: 'SYMBOL',
								name: '_lazy'
							}
						},
						{
							type: 'BLANK'
						}
					]
				}
			]
		},
		one_or_more: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '+'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'ALIAS',
							named: true,
							value: 'lazy',
							content: {
								type: 'SYMBOL',
								name: '_lazy'
							}
						},
						{
							type: 'BLANK'
						}
					]
				}
			]
		},
		optional: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '?'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'ALIAS',
							named: true,
							value: 'lazy',
							content: {
								type: 'SYMBOL',
								name: '_lazy'
							}
						},
						{
							type: 'BLANK'
						}
					]
				}
			]
		},
		count_quantifier: {
			type: 'SEQ',
			members: [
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
									name: 'count_quantifier_arm',
									annotations: {
										symbolSource: 'group-lift',
										variant: 'arm',
										variantOf: 'count_quantifier',
										definedBy: 'enrich'
									}
								},
								{
									type: 'SEQ',
									members: [
										{
											type: 'STRING',
											value: ','
										},
										{
											type: 'SYMBOL',
											name: 'decimal_digits'
										}
									],
									annotations: {
										variantOf: 'count_quantifier',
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
				{
					type: 'CHOICE',
					members: [
						{
							type: 'ALIAS',
							named: true,
							value: 'lazy',
							content: {
								type: 'SYMBOL',
								name: '_lazy'
							}
						},
						{
							type: 'BLANK'
						}
					]
				}
			]
		},
		backreference_escape: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '\\k'
				},
				{
					type: 'STRING',
					value: '<'
				},
				{
					type: 'FIELD',
					name: 'group_name',
					content: {
						type: 'SYMBOL',
						name: 'group_name'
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
		named_group_backreference: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: '(?P='
				},
				{
					type: 'FIELD',
					name: 'group_name',
					content: {
						type: 'SYMBOL',
						name: 'group_name'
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
		decimal_escape: {
			type: 'PATTERN',
			value: '\\\\[1-9][0-9]*'
		},
		character_class_escape: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'character_class_escape_text1',
					annotations: {
						variantOf: 'character_class_escape',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'character_class_escape_arm',
					annotations: {
						symbolSource: 'group-lift',
						variant: 'arm',
						variantOf: 'character_class_escape',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'unicode_character_escape',
					annotations: {
						variant: 'unicode_character_escape',
						variantOf: 'character_class_escape',
						definedBy: 'enrich'
					}
				}
			]
		},
		character_class_escape_text1: {
			type: 'PATTERN',
			value: '\\\\[dDsSwW]'
		},
		character_class_escape_text2: {
			type: 'PATTERN',
			value: '\\\\[pP]'
		},
		unicode_character_escape: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'unicode_character_escape_text1',
					annotations: {
						variantOf: 'unicode_character_escape',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'unicode_character_escape_text2',
					annotations: {
						variantOf: 'unicode_character_escape',
						definedBy: 'enrich'
					}
				}
			]
		},
		unicode_character_escape_text1: {
			type: 'PATTERN',
			value: '\\\\u[0-9a-fA-F]{4}'
		},
		unicode_character_escape_text2: {
			type: 'PATTERN',
			value: '\\\\u\\{[0-9a-fA-F]{1,6}\\}'
		},
		unicode_property_value_expression: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'unicode_property_value_expression_group',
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
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: 'unicode_property'
					},
					named: true,
					value: 'unicode_property_value'
				}
			]
		},
		unicode_property: {
			type: 'PATTERN',
			value: '[a-zA-Z_0-9]+'
		},
		_character_escape: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'control_escape',
					annotations: {
						variant: 'control_escape',
						variantOf: '_character_escape',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'control_letter_escape',
					annotations: {
						variant: 'control_letter_escape',
						variantOf: '_character_escape',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'identity_escape',
					annotations: {
						variant: 'identity_escape',
						variantOf: '_character_escape',
						definedBy: 'enrich'
					}
				}
			]
		},
		control_escape: {
			type: 'CHOICE',
			members: [
				{
					type: 'SYMBOL',
					name: 'control_escape_text1',
					annotations: {
						variantOf: 'control_escape',
						definedBy: 'enrich'
					}
				},
				{
					type: 'SYMBOL',
					name: 'control_escape_text2',
					annotations: {
						variantOf: 'control_escape',
						definedBy: 'enrich'
					}
				}
			]
		},
		control_escape_text1: {
			type: 'PATTERN',
			value: '\\\\[bfnrtv0]'
		},
		control_escape_text2: {
			type: 'PATTERN',
			value: '\\\\x[0-9a-fA-F]{2}'
		},
		control_letter_escape: {
			type: 'PATTERN',
			value: '\\\\c[a-zA-Z]'
		},
		identity_escape: {
			type: 'TOKEN',
			content: {
				type: 'SEQ',
				members: [
					{
						type: 'STRING',
						value: '\\'
					},
					{
						type: 'PATTERN',
						value: '[^kdDsSpPwWbfnrtv0-9]'
					}
				]
			}
		},
		group_name: {
			type: 'PATTERN',
			value: '[A-Za-z_][A-Za-z0-9_]*'
		},
		decimal_digits: {
			type: 'PATTERN',
			value: '\\d+'
		},
		_lazy: {
			type: 'STRING',
			value: '?'
		},
		_inline_flags_group_optional1: {
			type: 'SEQ',
			members: [
				{
					type: 'STRING',
					value: ':'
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
			],
			annotations: {
				hoisted: true
			}
		},
		term_group: {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'start_assertion',
							annotations: {
								variant: 'start_assertion',
								variantOf: 'term_group',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'end_assertion',
							annotations: {
								variant: 'end_assertion',
								variantOf: 'term_group',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'boundary_assertion',
							annotations: {
								variant: 'boundary_assertion',
								variantOf: 'term_group',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'non_boundary_assertion',
							annotations: {
								variant: 'non_boundary_assertion',
								variantOf: 'term_group',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'lookaround_assertion',
							annotations: {
								variant: 'lookaround_assertion',
								variantOf: 'term_group',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'pattern_character',
							annotations: {
								variant: 'pattern_character',
								variantOf: 'term_group',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'character_class',
							annotations: {
								variant: 'character_class',
								variantOf: 'term_group',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'posix_character_class',
							annotations: {
								variant: 'posix_character_class',
								variantOf: 'term_group',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'any_character',
							annotations: {
								variant: 'any_character',
								variantOf: 'term_group',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'decimal_escape',
							annotations: {
								variant: 'decimal_escape',
								variantOf: 'term_group',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'character_class_escape',
							annotations: {
								variant: 'character_class_escape',
								variantOf: 'term_group',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: '_character_escape',
							annotations: {
								variant: 'character_escape',
								variantOf: 'term_group',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'backreference_escape',
							annotations: {
								variant: 'backreference_escape',
								variantOf: 'term_group',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'named_group_backreference',
							annotations: {
								variant: 'named_group_backreference',
								variantOf: 'term_group',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'anonymous_capturing_group',
							annotations: {
								variant: 'anonymous_capturing_group',
								variantOf: 'term_group',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'named_capturing_group',
							annotations: {
								variant: 'named_capturing_group',
								variantOf: 'term_group',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'non_capturing_group',
							annotations: {
								variant: 'non_capturing_group',
								variantOf: 'term_group',
								definedBy: 'enrich'
							}
						},
						{
							type: 'SYMBOL',
							name: 'inline_flags_group',
							annotations: {
								variant: 'inline_flags_group',
								variantOf: 'term_group',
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
									type: 'SYMBOL',
									name: 'zero_or_more',
									annotations: {
										variant: 'zero_or_more',
										variantOf: 'term_group',
										definedBy: 'enrich'
									}
								},
								{
									type: 'SYMBOL',
									name: 'one_or_more',
									annotations: {
										variant: 'one_or_more',
										variantOf: 'term_group',
										definedBy: 'enrich'
									}
								},
								{
									type: 'SYMBOL',
									name: 'optional',
									annotations: {
										variant: 'optional',
										variantOf: 'term_group',
										definedBy: 'enrich'
									}
								},
								{
									type: 'SYMBOL',
									name: 'count_quantifier',
									annotations: {
										variant: 'count_quantifier',
										variantOf: 'term_group',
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
		count_quantifier_group: {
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
							name: 'decimal_digits'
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
		count_quantifier_arm: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: 'decimal_digits'
				},
				{
					type: 'CHOICE',
					members: [
						{
							type: 'SYMBOL',
							name: 'count_quantifier_group',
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
		character_class_escape_arm: {
			type: 'SEQ',
			members: [
				{
					type: 'SYMBOL',
					name: 'character_class_escape_text2'
				},
				{
					type: 'STRING',
					value: '{'
				},
				{
					type: 'FIELD',
					name: 'unicode_property_value_expression',
					content: {
						type: 'SYMBOL',
						name: 'unicode_property_value_expression'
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
		unicode_property_value_expression_group: {
			type: 'SEQ',
			members: [
				{
					type: 'ALIAS',
					content: {
						type: 'SYMBOL',
						name: 'unicode_property'
					},
					named: true,
					value: 'unicode_property_name'
				},
				{
					type: 'STRING',
					value: '='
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
					name: '_newline'
				},
				{
					type: 'SYMBOL',
					name: '_blankline'
				},
				{
					type: 'SYMBOL',
					name: '_double_blankline'
				}
			]
		}
	}
} as const;

export type RegexEnrichedShape = typeof regexEnrichedShape;
