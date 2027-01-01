# The names of the kinds

**Question.** Which name does every grammar kind have once the bindings' names reach the parser, and which word does each form have where several kinds share a path?

**Rules.** [Bindings spec, section 4.5](../../specs/2026-09-13-bindings-and-vocabulary-design.md#45-slots-are-typed-by-kind-sets). **Plan.** [Kind names from the vocabulary](../../plans/2027-01-01-kind-names.md).

**How it was made.** The generator's own derivation (`deriveGrammarBindings`, `resolveRoutes`) ran over the six languages' bindings of 2026-12-31 with the rules of section 4.5, and the words below were added by hand. No grammar was changed, and nothing was generated with these names. The result has no name twice in a language, and none that another kind keeps.

| language | renamed kinds |
| --- | --- |
| C# | 116 |
| Go | 67 |
| Java | 88 |
| Python | 95 |
| Rust | 116 |
| TypeScript | 129 |

611 together. The list is the last section.

## The forms' words

Every kind here shares its path with a kind of another shape. Its claim in `bindings.scm` ends in its word, `(closure_parameter) @declaration.parameter.Closure`. The vocabulary states the default. The default form has the path's name. Every other form puts its word in front of the whole name, which is never shortened.

- A word says what sets the form apart: where it stands (`Target`, `Statement`) or what it is (`Conditional`, `Inline`). The same thing has the same word in every language. `Plain` is used where the default form has nothing of its own to say.
- A word comes from the vocabulary's terms and is no language's jargon: Python's `elif` is `ElseIf`. A name doesn't say the same word twice, so that form is `else_if_statement` and not `else_if_if_statement`. It is the only name this touches.
- "none" means that no form is the main one in every language that has several. All of them then have their word, and the path isn't built on its own.
- Python's three parameters have no `Function` among them. The path is built on its own there today, because the slots tell the three apart, so generation mustn't stop at it.
- Kinds in a row marked `merge()` are one kind. Their words name only what a place allows.

| path | default | language | kinds and their words |
| --- | --- | --- | --- |
| `declaration.variable` | `Statement` | C# | `local_declaration_statement` **Statement** → `variable_declaration`; `variable_declaration` **Declarators** → `declarators_variable_declaration`; `variable_declarator` **Declarator** → `declarator_variable_declaration`; `using_variable_declaration` **Resource** → `resource_variable_declaration`; `using_variable_declarator` **ResourceDeclarator** → `resource_declarator_variable_declaration`; `foreach_variable_declaration` **Target** → `target_variable_declaration` |
|  |  | Go | `var_declaration` **Statement** → `variable_declaration`; `var_spec` **Declarator** → `declarator_variable_declaration`; `short_var_declaration` **Short** → `short_variable_declaration`; `receive_statement_define` **Receive** → `receive_variable_declaration` |
|  |  | Java | `local_variable_declaration` **Statement** → `variable_declaration`; `variable_declarator` **Declarator** → `declarator_variable_declaration`; `resource_declaration` **Resource** → `resource_variable_declaration`; `enhanced_for_variable` **Target** → `target_variable_declaration` |
|  |  | Rust | `let_declaration` **Statement** → `variable_declaration`; `static_item` **Static** → `static_variable_declaration` |
|  |  | TypeScript | `lexical_declaration` **Statement** → `variable_declaration`; `using_declaration` **Disposable** → `disposable_variable_declaration`; `variable_declarator` **Declarator** → `declarator_variable_declaration`; `_for_initializer` **Initializer** → `initializer_variable_declaration`; `for_declaration` **Target** → `target_variable_declaration`; `for_binding` **Binding** → `binding_variable_declaration` |
|  |  | Python | `assignment_typed` **Statement** → `variable_declaration`; `assignment_uninitialized` **Uninitialized** → `uninitialized_variable_declaration` |
| `declaration.constant` | `Statement` | Go | `const_declaration` **Statement** → `constant_declaration`; `const_spec` **Declarator** → `declarator_constant_declaration` |
| `declaration.parameter` | `Function` | C# | `parameter` **Function** → `parameter_declaration`; `function_pointer_parameter` **Unnamed** → `unnamed_parameter_declaration` |
|  |  | Rust | `parameter` **Function** → `parameter_declaration`; `closure_parameter` **Closure** → `closure_parameter_declaration`; `attributed_parameter` **Unnamed** → `unnamed_parameter_declaration` |
|  |  | TypeScript | `required_parameter` **Function** → `parameter_declaration`; `optional_parameter` **Optional** → `optional_parameter_declaration`; `setter_parameter` **Setter** → `setter_parameter_declaration` |
|  |  | Python | `typed_parameter` **Typed** → `typed_parameter_declaration`; `default_parameter` **Default** → `default_parameter_declaration`; `typed_default_parameter` **TypedDefault** → `typed_default_parameter_declaration` |
| `declaration.function` | `Plain` | Python | `function_definition` **Plain** → `function_declaration` |
|  |  | TypeScript | `function_declaration` **Plain** → `function_declaration`; `generator_function_declaration` **Generator** → `generator_function_declaration` |
| `declaration.type.class` | `Plain` | TypeScript | `class_declaration` **Plain** → `class_type_declaration`; `abstract_class_declaration` **Abstract** → `abstract_class_type_declaration` |
| `declaration.member.enum_member` | none | TypeScript | `enum_assignment` **Assigned** → `assigned_enum_member_declaration`; `enum_body_element_name` **Bare** → `bare_enum_member_declaration` |
| `declaration.member.field` | `Named` | Rust | `field_declaration` **Named** → `field_declaration`; `attributed_ordered_field` **Positional** → `positional_field_declaration` |
| `declaration.member.method.signature` | `Interface` | Go | `method_elem` **Interface** → `signature_method_declaration` |
|  |  | Java | `annotation_type_element_declaration` **Annotation** → `annotation_signature_method_declaration` |
| `declaration.export.specifier` | `Local` | TypeScript | `export_specifier` **Local** → `specifier_export_declaration`; `reexport_specifier` **Reexport** → `reexport_specifier_export_declaration` |
| `statement.block` | `Plain` | Python | `block` **Plain** → `block_statement`; `suite_inline` **Inline** → `inline_block_statement` |
|  |  | Rust | `block` **Plain** → `block_statement`; `labeled_block` **Labeled** → `labeled_block_statement` |
| `statement.if` | `Statement` | Python | `if_statement` **Statement** → `if_statement`; `elif_clause` **ElseIf** → `else_if_statement` |
| `statement.labeled` | `Statement` | Go | `labeled_statement` **Statement** → `labeled_statement`; `empty_labeled_statement` **Empty** → `empty_labeled_statement` |
| `clause.case.switch` | `Values` | Go | `expression_case` **Values** → `switch_case_clause`; `type_case` **Types** → `types_switch_case_clause`; `default_case` **Default** → `default_switch_case_clause` |
|  |  | TypeScript | `switch_case` **Values** → `switch_case_clause`; `switch_default` **Default** → `default_switch_case_clause` |
| `clause.case.switch.rule` | none | Java | `switch_statement_rule` **Statement** → `statement_rule_switch_case_clause`; `switch_expression_rule` **Expression** → `expression_rule_switch_case_clause` |
| `clause.case.select` | `Communication` | Go | `communication_case` **Communication** → `select_case_clause`; `default_communication_case` **Default** → `default_select_case_clause` |
| `clause.case.match` | `Arm` | Rust | `match_arm` **Arm** → `match_case_clause`; `last_match_arm` **LastArm** → `last_arm_match_case_clause` |
| `argument.named` | `Call` | C# | `named_argument` **Call** → `named_argument`; `named_attribute_argument` **Attribute** → `attribute_named_argument` |
| `element.struct.field` | `Full` | Rust | `field_initializer` **Full** → `field_struct_element`; `shorthand_field_initializer` **Shorthand** → `shorthand_field_struct_element` |
| `expression.assignment` | `Statement` | Go | `assignment_statement` **Statement** → `assignment_expression`; `receive_statement_assign` **Receive** → `receive_assignment_expression` |
|  |  | Python | `assignment_untyped` **Statement** → `assignment_expression`; `named_expression` **Named** → `named_assignment_expression` |
| `expression.call` | `Method` | Java | `method_invocation` **Method** → `call_expression`; `explicit_constructor_invocation` **Constructor** → `constructor_call_expression` |
| `expression.call.construct` | `Plain` | Java | `unqualified_object_creation_expression` **Plain** → `construct_call_expression`; `object_creation_expression_qualified` **Qualified** → `qualified_construct_call_expression` |
| `expression.member` | `Access` | C# | `member_access_expression` **Access** → `member_expression`; `conditional_access_expression_member` **Conditional** → `conditional_member_expression` |
|  |  | Java | `field_access` **Access** → `member_expression`; `method_invocation_member` **Callee** → `callee_member_expression`; `qualified_super_constructor` **SuperConstructor** → `super_constructor_member_expression`; `qualified_super` **Super** → `super_member_expression`; `qualified_this` **This** → `this_member_expression` |
| `expression.subscript` | `Access` | C# | `element_access_expression` **Access** → `subscript_expression`; `conditional_access_expression_subscript` **Conditional** → `conditional_subscript_expression` |
| `expression.parenthesized` | `Value` | C# | `parenthesized_expression` **Value** → `parenthesized_expression`; `parenthesized_lvalue_expression` **Target** → `target_parenthesized_expression` |
| `expression.collection.list` | `Expression` | C# | `collection_expression` **Expression** → `list_expression`; `array_creation_expression` **Creation** → `creation_list_expression` |
|  |  | Java | `array_creation_expression` **Expression** → `list_expression`; `array_initializer` **Initializer** → `initializer_list_expression`; `element_value_array_initializer` **Annotation** → `annotation_list_expression` |
| `expression.collection.list.stack_allocated` | `Explicit` | C# | `stackalloc_expression` **Explicit** → `stack_allocated_list_expression`; `implicit_stackalloc_expression` **Implicit** → `implicit_stack_allocated_list_expression` |
| `expression.collection.tuple.bare` | `Value` | Python | `expression_list` **Value** → `bare_tuple_expression`; `expression_statement_tuple` **Statement** → `statement_bare_tuple_expression`; `subscripts` **Subscript** → `subscript_bare_tuple_expression` |
| `expression.update` | none | C# | `prefix_unary_expression_update` **Prefix** → `prefix_update_expression`; `postfix_unary_expression_update` **Postfix** → `postfix_update_expression` |
| `expression.binary` | `Operation` | Python | `binary_operator` **Operation** → `binary_expression`; `comparison_operator` **Comparison** → `comparison_binary_expression` |
| `expression.interpolation` | `String` | Python | `interpolation` **String** → `interpolation_expression`; `format_expression` **FormatSpec** → `format_spec_interpolation_expression` |
| `expression.instantiation` | `Value` | TypeScript | `instantiation_expression` **Value** → `instantiation_expression`; `type_query_instantiation_expression` **Typeof** → `typeof_instantiation_expression` |
| `expression.function` | `Plain` | TypeScript | `function_expression` **Plain** → `function_expression`; `generator_function` **Generator** → `generator_function_expression` |
| `pattern.declaration.variable` | none | C# | `declaration_pattern` **Typed** → `typed_variable_pattern`; `var_pattern` **Inferred** → `inferred_variable_pattern` |
|  |  | Rust | `ref_pattern` **Reference** → `reference_variable_pattern`; `mut_pattern` **Mutable** → `mutable_variable_pattern`; `captured_pattern` **Capture** → `capture_variable_pattern` |
| `pattern.expression.call.construct` | none | C# | `recursive_pattern` **Recursive** → `recursive_construct_pattern`; `parenthesized_pattern_with_designation` **Positional** → `positional_construct_pattern` |
|  |  | Rust | `struct_pattern` **Fields** → `fields_construct_pattern`; `tuple_struct_pattern` **Positional** → `positional_construct_pattern` |
| `pattern.expression.collection.tuple` | none | C# | `tuple_pattern` **Assignable** → `assignable_tuple_pattern`; `parenthesized_variable_designation` **Designation** → `designation_tuple_pattern` |
|  |  | Python | `tuple_pattern` **Assignable** → `assignable_tuple_pattern`; `case_tuple_pattern` **Case** → `case_tuple_pattern` |
| `pattern.expression.collection.list` | none | Python | `list_pattern` **Assignable** → `assignable_list_pattern`; `case_list_pattern` **Case** → `case_list_pattern` |
| `pattern.expression.parenthesized` | none | Python | `parenthesized_pattern` **Assignable** → `assignable_parenthesized_pattern`; `case_parenthesized_pattern` **Case** → `case_parenthesized_pattern` |
| `pattern.expression.assignment` | `Element` | TypeScript | `assignment_pattern` **Element** → `assignment_pattern`; `object_assignment_pattern` **Property** → `property_assignment_pattern` |
| `type.expression.collection.list.sized` | `Explicit` | Go | `array_type` **Explicit** → `sized_list_type_expression`; `implicit_length_array_type` **Implicit** → `implicit_sized_list_type_expression` |
| `type.expression.parenthesized` | `Type` | Rust | `parenthesized_type` **Type** → `parenthesized_type_expression`; `parenthesized_trait_bound` **TraitBound** → `trait_bound_parenthesized_type_expression` |
| `type.element.dimension` | none | Java | `dimensions_expr` **Sized** → `sized_dimension_type`; `dimension` **Empty** → `empty_dimension_type` |
| `type.element.tuple.member.optional` | none | TypeScript | `optional_tuple_parameter` **Named** → `named_optional_member_tuple_type`; `optional_type` **Unnamed** → `unnamed_optional_member_tuple_type` |
| `type.declaration.type_parameter` | none | TypeScript | `mapped_type_type_parameter` **Mapped** → `mapped_type_parameter_type`; `infer_type` **Infer** → `infer_type_parameter_type` |
| `type.predicate` | `Is` | TypeScript | `type_predicate` **Is** → `predicate_type`; `asserts` **Asserts** → `asserts_predicate_type` |
| `literal.string.text` | `Quoted` | C# | `string_literal_content` **Quoted** → `text_string_literal`; `raw_string_content` **Raw** → `raw_text_string_literal`; `string_content` **Interpolated** → `interpolated_text_string_literal` |
|  |  | Go | `interpreted_string_literal_content` **Quoted** → `text_string_literal`; `raw_string_literal_content` **Raw** → `raw_text_string_literal` |
|  |  | Java | `string_fragment` **Quoted** → `text_string_literal`; `multiline_string_fragment` **Multiline** → `multiline_text_string_literal` |
| `literal.string.escape` | `Sequence` | Python | `escape_sequence` **Sequence** → `escape_string_literal`; `escape_interpolation` **Brace** → `brace_escape_string_literal` |
| `literal.number.float` | `Real` | Go | `float_literal` **Real** → `float_number_literal`; `imaginary_literal_float_point` **Imaginary** → `imaginary_float_number_literal` |
| `literal.number.float.leading_point` | `Real` | Go | `imaginary_literal_float_leading_point` **Imaginary** → `imaginary_leading_point_float_number_literal` |
| `literal.number.float.scientific` | `Real` | Go | `imaginary_literal_float_scientific` **Imaginary** → `imaginary_scientific_float_number_literal` |
| `literal.number.float.hex` | `Real` | Go | `imaginary_literal_float_hex` **Imaginary** → `imaginary_hex_float_number_literal` |
| `literal.number.integer.octal` | `Prefixed` | Python | `integer_octal_plain` **Prefixed** → `octal_integer_number_literal`; `integer_legacy_octal_plain` **Legacy** → `legacy_octal_integer_number_literal` |
|  |  | TypeScript | `number_octal` **Prefixed** → `octal_integer_number_literal`; `number_legacy_octal` **Legacy** → `legacy_octal_integer_number_literal` |
| `literal.number.integer.big.octal` | `Prefixed` | Python | `integer_octal_long` **Prefixed** → `octal_big_integer_number_literal`; `integer_legacy_octal_long` **Legacy** → `legacy_octal_big_integer_number_literal` |
| `attribute` | `Annotation` | Java | `annotation` **Annotation** → `attribute`; `marker_annotation` **Marker** → `marker_attribute` |
| `attribute.list` | `Member` | C# (one kind, `merge()`) | `attribute_list_targeted` **Member**; `global_attribute` **Global** |
| `macro.token_tree` | none | Rust | `token_tree` **Transcriber** → `transcriber_token_tree_macro`; `token_tree_pattern` **Matcher** → `matcher_token_tree_macro` |
| `macro.repetition` | none | Rust | `token_repetition` **Transcriber** → `transcriber_repetition_macro`; `token_repetition_pattern` **Matcher** → `matcher_repetition_macro` |
| `comment.text` | none | Rust | `doc_comment` **Doc** → `doc_text_comment`; `line_comment_regular` **Line** → `line_text_comment`; `line_comment_extra_slashes` **LineSlashes** → `line_slashes_text_comment`; `block_comment_regular` **Block** → `block_text_comment` |
| `identifier.qualified` | `Path` | Rust (one kind, `merge()`) | `scoped_identifier` **Path**; `scoped_type_identifier` **TypePath**; `scoped_type_identifier_in_expression_position` **StructPath** |
|  |  | TypeScript | `nested_identifier` **Path**; `nested_type_identifier` **TypePath**; `type_query_member_expression` **TypeofPath** → `typeof_path_qualified_identifier` |
|  |  | Java | `scoped_identifier` **Path** → `qualified_identifier`; `scoped_type_identifier` **TypePath** → `type_path_qualified_identifier` |
|  |  | Python | `dotted_name` **Path** → `qualified_identifier`; `member_type` **TypePath** → `type_path_qualified_identifier` |

**Not in the table:** the forms that `variant()` makes of one rule, such as TypeScript's `a++` and `++a`. Where they all lie at one path, the rule has the path's name, and its forms keep their labels. `identifier` and the words that read as `identifier.simple` keep their names.

**Two kinds of C# have no path and keep their names:** `constructor_initializer` and `primary_constructor_base_type`, as TypeScript's `extends_clause`, `extends_type_clause` and `implements_clause` do. Their slots are their holder's ([bindings spec, section 1](../../specs/2026-09-13-bindings-and-vocabulary-design.md#1-two-apis-and-the-map-between-them)).

**One form becomes a path of the vocabulary:** Java's `yield 1;`, as `statement.break.yield`. It gives a value to the `switch` expression around it, where `break` leaves a loop or a switch, and javac has a node for each (`JCYield`, `JCBreak`). That is a language feature and no spelling (the user, 2027-01-01: "Where they have semantic value we add them and correspond to a well-definable feature (not syntax) - but that is done by hand"). The vocabulary shortens its name to `yield_statement`, which is the grammar's.

## Every renamed kind

### C#

| grammar | name |
| --- | --- |
| `_identifier` | `simple_identifier` |
| `_interpolated_string_content` | `escape_string_literal` |
| `_scoped_base_type` | `reference_type_expression` |
| `_simple_name_expression` | `instantiation_type_expression` |
| `alias_qualified_name` | `alias_qualified_identifier` |
| `anonymous_method_expression` | `function_expression` |
| `anonymous_object_creation_expression` | `object_expression` |
| `anonymous_object_member_declarator_arm` | `pair_element` |
| `array_creation_expression` | `creation_list_expression` |
| `array_rank_specifier` | `dimension_type` |
| `array_type` | `list_type_expression` |
| `as_expression` | `conditional_cast_expression` |
| `block` | `block_statement` |
| `class_declaration` | `class_type_declaration` |
| `collection_expression` | `list_expression` |
| `comment_arm1` | `line_comment` |
| `comment_arm2` | `block_comment` |
| `compilation_unit` | `file` |
| `conditional_access_expression_member` | `conditional_member_expression` |
| `conditional_access_expression_subscript` | `conditional_subscript_expression` |
| `constructor_constraint` | `constructor_bounds_clause` |
| `declaration_pattern` | `typed_variable_pattern` |
| `default_expression` | `default_literal` |
| `default_switch_label` | `default_case_clause` |
| `delegate_declaration` | `delegate_type_declaration` |
| `discard` | `wildcard_pattern` |
| `do_statement` | `do_while_loop_statement` |
| `element_access_expression` | `subscript_expression` |
| `enum_declaration` | `enum_type_declaration` |
| `extern_alias_directive` | `package_import_declaration` |
| `file_scoped_namespace_declaration` | `file_scoped_module_declaration` |
| `for_statement` | `counted_loop_statement` |
| `foreach_statement` | `for_each_loop_statement` |
| `foreach_variable_declaration` | `target_variable_declaration` |
| `from_clause` | `for_comprehension_clause` |
| `function_pointer_parameter` | `unnamed_parameter_declaration` |
| `function_pointer_type` | `pointer_function_type_expression` |
| `group_clause` | `group_comprehension_clause` |
| `implicit_array_creation_expression` | `inferred_list_expression` |
| `implicit_object_creation_expression` | `inferred_construct_call_expression` |
| `implicit_stackalloc_expression` | `implicit_stack_allocated_list_expression` |
| `implicit_type` | `inferred_type` |
| `initializer_expression` | `bare_list_expression` |
| `integer_literal` | `integer_number_literal` |
| `interface_declaration` | `interface_type_declaration` |
| `interpolated_string_expression` | `interpolated_string_literal` |
| `interpolation` | `interpolation_expression` |
| `interpolation_format_clause` | `format_interpolation_expression` |
| `invocation_expression` | `call_expression` |
| `is_expression` | `instanceof_membership_binary_expression` |
| `join_clause` | `join_comprehension_clause` |
| `let_clause` | `let_comprehension_clause` |
| `local_declaration_statement` | `variable_declaration` |
| `local_function_statement` | `function_declaration` |
| `member_access_expression` | `member_expression` |
| `named_attribute_argument` | `attribute_named_argument` |
| `namespace_declaration` | `module_declaration` |
| `negated_pattern` | `not_pattern` |
| `nullable_type` | `nullable_instantiation_type_expression` |
| `object_creation_expression` | `construct_call_expression` |
| `order_by_clause` | `sort_comprehension_clause` |
| `ordering` | `ordering_element` |
| `parameter` | `parameter_declaration` |
| `parenthesized_lvalue_expression` | `target_parenthesized_expression` |
| `parenthesized_pattern_with_designation` | `positional_construct_pattern` |
| `parenthesized_variable_designation` | `designation_tuple_pattern` |
| `pointer_type` | `raw_reference_type_expression` |
| `positional_attribute_argument` | `positional_argument` |
| `postfix_unary_expression_non_null` | `non_null_cast_expression` |
| `postfix_unary_expression_update` | `postfix_update_expression` |
| `predefined_type` | `primitive_type` |
| `prefix_unary_expression_update` | `prefix_update_expression` |
| `query_continuation` | `into_comprehension_clause` |
| `query_expression` | `query_comprehension_expression` |
| `range_expression` | `exclusive_range_expression` |
| `raw_string_content` | `raw_text_string_literal` |
| `real_literal` | `float_number_literal` |
| `record_declaration_class` | `record_class_type_declaration` |
| `record_declaration_struct` | `record_struct_type_declaration` |
| `recursive_pattern` | `recursive_construct_pattern` |
| `sizeof_expression` | `sizeof_unary_expression` |
| `slice_pattern` | `spread_pattern` |
| `stackalloc_expression` | `stack_allocated_list_expression` |
| `string_content` | `interpolated_text_string_literal` |
| `string_literal_content` | `text_string_literal` |
| `struct_declaration` | `struct_type_declaration` |
| `subpattern` | `field_struct_pattern` |
| `switch_expression_arm` | `match_case_clause` |
| `switch_section` | `switch_case_clause` |
| `tuple_element` | `member_tuple_type` |
| `tuple_pattern` | `assignable_tuple_pattern` |
| `tuple_type` | `tuple_type_expression` |
| `type_parameter` | `type_parameter_declaration` |
| `type_parameter_constraint_class` | `reference_type_bounds_clause` |
| `type_parameter_constraint_notnull` | `non_null_bounds_clause` |
| `type_parameter_constraint_struct` | `value_type_bounds_clause` |
| `type_parameter_constraint_unmanaged` | `unmanaged_bounds_clause` |
| `type_parameter_constraints_clause` | `predicate_element` |
| `type_pattern` | `instanceof_pattern` |
| `typeof_expression` | `class_literal` |
| `unsafe_statement` | `unsafe_block_statement` |
| `using_directive` | `import_statement` |
| `using_directive_alias` | `specifier_import_declaration` |
| `using_directive_namespace` | `wildcard_import_declaration` |
| `using_statement` | `resource_statement` |
| `using_variable_declaration` | `resource_variable_declaration` |
| `using_variable_declarator` | `resource_declarator_variable_declaration` |
| `var_pattern` | `inferred_variable_pattern` |
| `variable_declaration` | `declarators_variable_declaration` |
| `variable_declarator` | `declarator_variable_declaration` |
| `verbatim_string_literal_bytes` | `verbatim_bytes_string_literal` |
| `where_clause` | `if_comprehension_clause` |
| `while_statement` | `while_loop_statement` |
| `with_initializer` | `field_struct_element` |
| `yield_statement_break` | `generator_return_statement` |
| `yield_statement_return` | `yield_expression` |

### Go

| grammar | name |
| --- | --- |
| `_string_literal` | `string_literal` |
| `array_type` | `sized_list_type_expression` |
| `assignment_statement` | `assignment_expression` |
| `blank_identifier` | `wildcard_pattern` |
| `block` | `block_statement` |
| `comment_block` | `block_comment` |
| `comment_line` | `line_comment` |
| `communication_case` | `select_case_clause` |
| `composite_literal` | `composite_expression` |
| `const_declaration` | `constant_declaration` |
| `const_spec` | `declarator_constant_declaration` |
| `dec_statement` | `decrement_update_expression` |
| `default_case` | `default_switch_case_clause` |
| `default_communication_case` | `default_select_case_clause` |
| `escape_sequence` | `escape_string_literal` |
| `expression_case` | `switch_case_clause` |
| `expression_switch_statement` | `switch_statement` |
| `false` | `false_boolean_literal` |
| `float_literal` | `float_number_literal` |
| `for_statement` | `loop_statement` |
| `func_literal` | `function_expression` |
| `function_type` | `function_type_expression` |
| `generic_type` | `instantiation_type_expression` |
| `imaginary_literal_binary` | `binary_imaginary_integer_number_literal` |
| `imaginary_literal_decimal` | `imaginary_integer_number_literal` |
| `imaginary_literal_float_hex` | `imaginary_hex_float_number_literal` |
| `imaginary_literal_float_leading_point` | `imaginary_leading_point_float_number_literal` |
| `imaginary_literal_float_point` | `imaginary_float_number_literal` |
| `imaginary_literal_float_scientific` | `imaginary_scientific_float_number_literal` |
| `imaginary_literal_hex` | `hex_imaginary_integer_number_literal` |
| `imaginary_literal_octal` | `octal_imaginary_integer_number_literal` |
| `implicit_length_array_type` | `implicit_sized_list_type_expression` |
| `import_declaration` | `import_statement` |
| `import_spec` | `import_declaration` |
| `inc_statement` | `increment_update_expression` |
| `index_expression` | `subscript_expression` |
| `int_literal` | `integer_number_literal` |
| `interpreted_string_literal_content` | `text_string_literal` |
| `keyed_element` | `pair_element` |
| `map_type` | `map_type_expression` |
| `method_elem` | `signature_method_declaration` |
| `negated_type` | `underlying_unary_type_expression` |
| `nil` | `null_literal` |
| `parenthesized_type` | `parenthesized_type_expression` |
| `pointer_type` | `reference_type_expression` |
| `qualified_type` | `qualified_identifier` |
| `raw_string_literal_content` | `raw_text_string_literal` |
| `receive_statement_assign` | `receive_assignment_expression` |
| `receive_statement_define` | `receive_variable_declaration` |
| `rune_literal` | `character_literal` |
| `selector_expression` | `member_expression` |
| `short_var_declaration` | `short_variable_declaration` |
| `slice_type` | `list_type_expression` |
| `source_file` | `file` |
| `struct_type` | `object_type_expression` |
| `true` | `true_boolean_literal` |
| `type_alias` | `alias_type_declaration` |
| `type_assertion_expression` | `assertion_cast_expression` |
| `type_case` | `types_switch_case_clause` |
| `type_conversion_expression` | `conversion_cast_expression` |
| `type_declaration` | `list_type_declaration` |
| `type_elem_union` | `or_type_expression` |
| `type_instantiation_expression` | `instantiation_expression` |
| `type_spec` | `definition_type_declaration` |
| `var_declaration` | `variable_declaration` |
| `var_spec` | `declarator_variable_declaration` |
| `variadic_argument` | `spread_element` |

### Java

| grammar | name |
| --- | --- |
| `annotated_type` | `attributed_type` |
| `annotation` | `attribute` |
| `annotation_type_declaration` | `annotation_interface_type_declaration` |
| `annotation_type_element_declaration` | `annotation_signature_method_declaration` |
| `array_access` | `subscript_expression` |
| `array_creation_expression` | `list_expression` |
| `array_initializer` | `initializer_list_expression` |
| `array_type` | `list_type_expression` |
| `asterisk` | `wildcard_import_declaration` |
| `binary_integer_literal` | `binary_integer_number_literal` |
| `block` | `block_statement` |
| `boolean_type` | `boolean_primitive_type` |
| `catch_type` | `or_type_expression` |
| `class_declaration` | `class_type_declaration` |
| `decimal_floating_point_literal` | `float_number_literal` |
| `decimal_integer_literal` | `integer_number_literal` |
| `default_case_label` | `default_case_clause` |
| `dimension` | `empty_dimension_type` |
| `dimensions_expr` | `sized_dimension_type` |
| `do_statement` | `do_while_loop_statement` |
| `element_value_array_initializer` | `annotation_list_expression` |
| `element_value_pair` | `named_argument` |
| `enhanced_for_statement` | `for_each_loop_statement` |
| `enhanced_for_variable` | `target_variable_declaration` |
| `enum_constant` | `enum_member_declaration` |
| `enum_declaration` | `enum_type_declaration` |
| `escape_sequence` | `escape_string_literal` |
| `explicit_constructor_invocation` | `constructor_call_expression` |
| `exports_module_directive` | `exports_clause` |
| `false` | `false_boolean_literal` |
| `field_access` | `member_expression` |
| `floating_point_type` | `floating_primitive_type` |
| `for_statement` | `counted_loop_statement` |
| `formal_parameter` | `parameter_declaration` |
| `generic_type` | `instantiation_type_expression` |
| `hex_floating_point_literal` | `hex_float_number_literal` |
| `hex_integer_literal` | `hex_integer_number_literal` |
| `import_declaration` | `import_statement` |
| `instanceof_expression` | `instanceof_membership_binary_expression` |
| `integral_type` | `integral_primitive_type` |
| `interface_declaration` | `interface_type_declaration` |
| `intersection_type` | `and_type_expression` |
| `local_variable_declaration` | `variable_declaration` |
| `marker_annotation` | `marker_attribute` |
| `method_invocation` | `call_expression` |
| `method_invocation_member` | `callee_member_expression` |
| `method_reference` | `member_reference_expression` |
| `module_import_declaration` | `module_import_statement` |
| `multiline_string_fragment` | `multiline_text_string_literal` |
| `object_creation_expression_qualified` | `qualified_construct_call_expression` |
| `octal_integer_literal` | `octal_integer_number_literal` |
| `opens_module_directive` | `opens_clause` |
| `pattern` | `construct_pattern` |
| `program` | `file` |
| `provides_module_directive` | `provides_clause` |
| `qualified_super` | `super_member_expression` |
| `qualified_super_constructor` | `super_constructor_member_expression` |
| `qualified_this` | `this_member_expression` |
| `receiver_parameter` | `receiver_parameter_declaration` |
| `record_declaration` | `record_class_type_declaration` |
| `requires_module_directive` | `requires_clause` |
| `resource_declaration` | `resource_variable_declaration` |
| `scoped_identifier` | `qualified_identifier` |
| `scoped_type_identifier` | `type_path_qualified_identifier` |
| `spread_parameter` | `variadic_parameter_declaration` |
| `static_initializer` | `static_block_declaration` |
| `string_fragment` | `text_string_literal` |
| `string_interpolation` | `interpolation_expression` |
| `string_literal_text_block` | `multiline_string_literal` |
| `super` | `super_identifier` |
| `switch_block_statement_group` | `switch_case_clause` |
| `switch_expression_rule` | `expression_rule_switch_case_clause` |
| `switch_statement_rule` | `statement_rule_switch_case_clause` |
| `synchronized_statement` | `lock_statement` |
| `template_expression` | `template_call_expression` |
| `ternary_expression` | `conditional_expression` |
| `this` | `receiver_identifier` |
| `true` | `true_boolean_literal` |
| `try_with_resources_statement` | `resource_statement` |
| `type_parameter` | `type_parameter_declaration` |
| `type_pattern` | `variable_pattern` |
| `underscore_pattern` | `wildcard_pattern` |
| `unqualified_object_creation_expression` | `construct_call_expression` |
| `uses_module_directive` | `uses_clause` |
| `variable_declarator` | `declarator_variable_declaration` |
| `void_type` | `void_primitive_type` |
| `while_statement` | `while_loop_statement` |
| `wildcard` | `wildcard_type` |

### Python

| grammar | name |
| --- | --- |
| `aliased_import` | `specifier_import_declaration` |
| `assignment_typed` | `variable_declaration` |
| `assignment_uninitialized` | `uninitialized_variable_declaration` |
| `assignment_untyped` | `assignment_expression` |
| `attribute` | `member_expression` |
| `augmented_assignment` | `compound_assignment_expression` |
| `await` | `await_expression` |
| `binary_operator` | `binary_expression` |
| `block` | `block_statement` |
| `boolean_operator` | `logical_binary_expression` |
| `call` | `call_expression` |
| `case_clause` | `match_case_clause` |
| `class_definition` | `class_type_declaration` |
| `class_pattern` | `construct_pattern` |
| `comment` | `line_comment` |
| `comparison_operator` | `comparison_binary_expression` |
| `complex_pattern` | `arithmetic_pattern` |
| `concatenated_string` | `concatenated_string_literal` |
| `decorator` | `attribute` |
| `default_parameter` | `default_parameter_declaration` |
| `dict_pattern` | `map_pattern` |
| `dictionary` | `map_expression` |
| `dictionary_comprehension` | `map_comprehension_expression` |
| `dictionary_splat` | `map_spread_element` |
| `dotted_name` | `qualified_identifier` |
| `elif_clause` | `else_if_statement` |
| `ellipsis` | `ellipsis_literal` |
| `escape_interpolation` | `brace_escape_string_literal` |
| `escape_sequence` | `escape_string_literal` |
| `except_clause` | `catch_clause` |
| `expression_list` | `bare_tuple_expression` |
| `expression_statement_tuple` | `statement_bare_tuple_expression` |
| `false` | `false_boolean_literal` |
| `float` | `float_number_literal` |
| `for_in_clause` | `for_comprehension_clause` |
| `for_statement` | `for_each_loop_statement` |
| `format_expression` | `format_spec_interpolation_expression` |
| `format_specifier` | `format_interpolation_expression` |
| `function_definition` | `function_declaration` |
| `generator_expression` | `generator_comprehension_expression` |
| `generic_type` | `instantiation_type_expression` |
| `if_clause` | `if_comprehension_clause` |
| `import_from_statement` | `from_import_statement` |
| `integer_binary_long` | `binary_big_integer_number_literal` |
| `integer_binary_plain` | `binary_integer_number_literal` |
| `integer_decimal` | `integer_number_literal` |
| `integer_hex_long` | `hex_big_integer_number_literal` |
| `integer_hex_plain` | `hex_integer_number_literal` |
| `integer_legacy_octal_long` | `legacy_octal_big_integer_number_literal` |
| `integer_legacy_octal_plain` | `legacy_octal_integer_number_literal` |
| `integer_octal_long` | `octal_big_integer_number_literal` |
| `integer_octal_plain` | `octal_integer_number_literal` |
| `interpolation` | `interpolation_expression` |
| `keyword_argument` | `named_argument` |
| `keyword_pattern` | `field_struct_pattern` |
| `lambda` | `lambda_expression` |
| `list` | `list_expression` |
| `list_comprehension` | `list_comprehension_expression` |
| `list_pattern` | `assignable_list_pattern` |
| `list_splat` | `spread_element` |
| `member_type` | `type_path_qualified_identifier` |
| `module` | `file` |
| `named_expression` | `named_assignment_expression` |
| `none` | `null_literal` |
| `not_operator` | `not_unary_expression` |
| `pair` | `pair_element` |
| `parenthesized_list_splat` | `parenthesized_spread_element` |
| `parenthesized_pattern` | `assignable_parenthesized_pattern` |
| `pass_statement` | `empty_statement` |
| `raise_statement` | `throw_statement` |
| `set` | `set_expression` |
| `set_comprehension` | `set_comprehension_expression` |
| `simple_pattern_negative` | `negative_number_literal` |
| `slice` | `slice_expression` |
| `splat_type` | `spread_type` |
| `string` | `string_literal` |
| `subscript` | `subscript_expression` |
| `subscripts` | `subscript_bare_tuple_expression` |
| `suite_inline` | `inline_block_statement` |
| `true` | `true_boolean_literal` |
| `tuple` | `tuple_expression` |
| `tuple_pattern` | `assignable_tuple_pattern` |
| `type_alias_statement` | `alias_type_declaration` |
| `type_conversion` | `conversion_interpolation_expression` |
| `type_param` | `type_parameter_declaration` |
| `typed_default_parameter` | `typed_default_parameter_declaration` |
| `typed_parameter` | `typed_parameter_declaration` |
| `unary_operator` | `unary_expression` |
| `union_pattern` | `or_pattern` |
| `union_type` | `or_type_expression` |
| `while_statement` | `while_loop_statement` |
| `wildcard_import` | `wildcard_import_declaration` |
| `with_item` | `resource_element` |
| `with_statement` | `resource_statement` |
| `yield` | `yield_expression` |

### Rust

| grammar | name |
| --- | --- |
| `array_expression` | `list_expression` |
| `array_expression_repeat` | `repeat_list_expression` |
| `array_type` | `sized_list_type_expression` |
| `associated_type` | `associated_alias_type_declaration` |
| `async_block` | `async_block_statement` |
| `attributed_ordered_field` | `positional_field_declaration` |
| `attributed_parameter` | `unnamed_parameter_declaration` |
| `base_field_initializer` | `base_struct_element` |
| `block` | `block_statement` |
| `block_comment_regular` | `block_text_comment` |
| `bounded_type` | `bare_dynamic_type` |
| `bracketed_type` | `member_type_expression` |
| `break_expression` | `break_statement` |
| `captured_pattern` | `capture_variable_pattern` |
| `char_literal` | `character_literal` |
| `closure_expression` | `lambda_expression` |
| `closure_parameter` | `closure_parameter_declaration` |
| `compound_assignment_expr` | `compound_assignment_expression` |
| `const_block` | `const_block_statement` |
| `const_item` | `constant_declaration` |
| `continue_expression` | `continue_statement` |
| `delim_token_tree` | `group_macro` |
| `delim_token_tree_brace` | `brace_group_macro` |
| `delim_token_tree_bracket` | `bracket_group_macro` |
| `delim_token_tree_paren` | `paren_group_macro` |
| `doc_comment` | `doc_text_comment` |
| `enum_item` | `enum_type_declaration` |
| `enum_variant` | `enum_member_declaration` |
| `escape_sequence` | `escape_string_literal` |
| `extern_crate_declaration` | `package_import_declaration` |
| `field_expression` | `member_expression` |
| `field_initializer` | `field_struct_element` |
| `field_pattern` | `field_struct_pattern` |
| `float_literal` | `float_number_literal` |
| `for_expression` | `for_each_loop_statement` |
| `foreign_mod_item` | `foreign_module_declaration` |
| `function_item` | `function_declaration` |
| `function_signature_item` | `signature_function_declaration` |
| `function_type` | `function_type_expression` |
| `gen_block` | `generator_block_statement` |
| `generic_function` | `instantiation_expression` |
| `generic_pattern` | `instantiation_pattern` |
| `generic_type` | `instantiation_type_expression` |
| `generic_type_with_turbofish` | `turbofish_instantiation_type_expression` |
| `higher_ranked_trait_bound` | `higher_ranked_bounds_clause` |
| `if_expression` | `if_statement` |
| `impl_item` | `extension_declaration` |
| `index_expression` | `subscript_expression` |
| `integer_literal` | `integer_number_literal` |
| `label` | `label_identifier` |
| `labeled_block` | `labeled_block_statement` |
| `last_match_arm` | `last_arm_match_case_clause` |
| `let_condition` | `let_clause` |
| `let_declaration` | `variable_declaration` |
| `lifetime` | `lifetime_identifier` |
| `line_comment_extra_slashes` | `line_slashes_text_comment` |
| `line_comment_regular` | `line_text_comment` |
| `loop_expression` | `loop_statement` |
| `macro_definition` | `macro_declaration` |
| `macro_definition_brace` | `brace_macro_declaration` |
| `macro_definition_bracket` | `bracket_macro_declaration` |
| `macro_definition_paren` | `paren_macro_declaration` |
| `macro_invocation` | `macro_call_expression` |
| `macro_rule` | `match_case_macro_clause` |
| `match_arm` | `match_case_clause` |
| `match_expression` | `match_statement` |
| `metavariable` | `metavariable_macro` |
| `mod_item` | `module_declaration` |
| `mut_pattern` | `mutable_variable_pattern` |
| `negative_literal` | `negative_number_literal` |
| `never_type` | `never_primitive_type` |
| `parameter` | `parameter_declaration` |
| `parenthesized_trait_bound` | `trait_bound_parenthesized_type_expression` |
| `parenthesized_type` | `parenthesized_type_expression` |
| `pointer_type` | `raw_reference_type_expression` |
| `ref_pattern` | `reference_variable_pattern` |
| `reference_type` | `reference_type_expression` |
| `remaining_field_pattern` | `base_struct_pattern` |
| `removed_trait_bound` | `removed_bounds_clause` |
| `return_expression` | `return_statement` |
| `scoped_use_list` | `scoped_list_import_declaration` |
| `self` | `receiver_identifier` |
| `shorthand_field_initializer` | `shorthand_field_struct_element` |
| `slice_pattern` | `list_pattern` |
| `slice_type` | `list_type_expression` |
| `source_file` | `file` |
| `static_item` | `static_variable_declaration` |
| `string_content` | `text_string_literal` |
| `struct_item` | `struct_type_declaration` |
| `struct_item_tuple` | `tuple_struct_type_declaration` |
| `struct_item_unit` | `unit_struct_type_declaration` |
| `struct_pattern` | `fields_construct_pattern` |
| `token_repetition` | `transcriber_repetition_macro` |
| `token_repetition_pattern` | `matcher_repetition_macro` |
| `token_tree` | `transcriber_token_tree_macro` |
| `token_tree_pattern` | `matcher_token_tree_macro` |
| `trait_item` | `trait_interface_type_declaration` |
| `try_block` | `try_block_statement` |
| `try_expression` | `propagate_expression` |
| `tuple_struct_pattern` | `positional_construct_pattern` |
| `tuple_type` | `tuple_type_expression` |
| `type_binding` | `type_binding_element` |
| `type_cast_expression` | `conversion_cast_expression` |
| `type_item` | `alias_type_declaration` |
| `type_parameters_elements` | `type_parameter_declaration` |
| `union_item` | `union_type_declaration` |
| `unit_type` | `unit_type_expression` |
| `unsafe_block` | `unsafe_block_statement` |
| `use_as_clause` | `specifier_import_declaration` |
| `use_bounds` | `use_bounds_clause` |
| `use_declaration` | `import_statement` |
| `use_list` | `list_import_declaration` |
| `use_wildcard` | `wildcard_import_declaration` |
| `variadic_parameter` | `variadic_parameter_declaration` |
| `where_predicate` | `predicate_element` |
| `while_expression` | `while_loop_statement` |

### TypeScript

| grammar | name |
| --- | --- |
| `_for_initializer` | `initializer_variable_declaration` |
| `abstract_class_declaration` | `abstract_class_type_declaration` |
| `abstract_method_signature_getter` | `abstract_signature_getter_declaration` |
| `abstract_method_signature_plain` | `abstract_signature_method_declaration` |
| `abstract_method_signature_setter` | `abstract_signature_setter_declaration` |
| `array` | `list_expression` |
| `array_pattern` | `list_pattern` |
| `array_type` | `list_type_expression` |
| `arrow_function` | `lambda_expression` |
| `as_expression` | `assertion_cast_expression` |
| `asserts` | `asserts_predicate_type` |
| `augmented_assignment_expression` | `compound_assignment_expression` |
| `call_signature` | `call_signature_declaration` |
| `class` | `class_expression` |
| `class_declaration` | `class_type_declaration` |
| `class_static_block` | `static_block_declaration` |
| `comment_block` | `block_comment` |
| `comment_line` | `line_comment` |
| `computed_property_name` | `computed_identifier` |
| `conditional_type` | `conditional_type_expression` |
| `construct_signature` | `construct_signature_declaration` |
| `constructor_signature` | `signature_constructor_declaration` |
| `constructor_type` | `constructor_function_type_expression` |
| `decorator` | `attribute` |
| `do_statement` | `do_while_loop_statement` |
| `enum_assignment` | `assigned_enum_member_declaration` |
| `enum_body_element_name` | `bare_enum_member_declaration` |
| `enum_declaration` | `enum_type_declaration` |
| `escape_sequence` | `escape_string_literal` |
| `export_assignment` | `assignment_export_statement` |
| `export_specifier` | `specifier_export_declaration` |
| `exported_declaration_default` | `default_export_statement` |
| `false` | `false_boolean_literal` |
| `for_binding` | `binding_variable_declaration` |
| `for_declaration` | `target_variable_declaration` |
| `for_in_statement` | `for_each_loop_statement` |
| `for_statement` | `counted_loop_statement` |
| `function_signature` | `signature_function_declaration` |
| `function_type` | `function_type_expression` |
| `generator_function` | `generator_function_expression` |
| `generic_type` | `instantiation_type_expression` |
| `import_alias` | `alias_import_declaration` |
| `import_clause` | `clause_import_declaration` |
| `import_specifier` | `specifier_import_declaration` |
| `import_type` | `import_type_expression` |
| `index_signature` | `index_signature_declaration` |
| `index_type_query` | `keyof_unary_type_expression` |
| `infer_type` | `infer_type_parameter_type` |
| `interface_declaration` | `interface_type_declaration` |
| `internal_module` | `module_declaration` |
| `lexical_declaration` | `variable_declaration` |
| `literal_type_negative_number` | `negative_number_literal` |
| `lookup_type` | `subscript_type_expression` |
| `mapped_type_type_parameter` | `mapped_type_parameter_type` |
| `meta_property` | `meta_expression` |
| `method_definition_getter` | `getter_declaration` |
| `method_definition_plain` | `method_declaration` |
| `method_definition_setter` | `setter_declaration` |
| `method_signature_getter` | `signature_getter_declaration` |
| `method_signature_plain` | `signature_method_declaration` |
| `method_signature_setter` | `signature_setter_declaration` |
| `module` | `external_module_declaration` |
| `namespace_export` | `namespace_export_declaration` |
| `namespace_import` | `namespace_import_declaration` |
| `new_expression` | `construct_call_expression` |
| `non_null_expression` | `non_null_cast_expression` |
| `null` | `null_literal` |
| `number` | `number_literal` |
| `number_bigint` | `big_integer_number_literal` |
| `number_binary` | `binary_integer_number_literal` |
| `number_decimal` | `integer_number_literal` |
| `number_float_leading_point` | `leading_point_float_number_literal` |
| `number_float_point` | `float_number_literal` |
| `number_float_scientific` | `scientific_float_number_literal` |
| `number_hex` | `hex_integer_number_literal` |
| `number_legacy_octal` | `legacy_octal_integer_number_literal` |
| `number_octal` | `octal_integer_number_literal` |
| `object` | `object_expression` |
| `object_assignment_pattern` | `property_assignment_pattern` |
| `object_type` | `object_type_expression` |
| `optional_parameter` | `optional_parameter_declaration` |
| `optional_tuple_parameter` | `named_optional_member_tuple_type` |
| `optional_type` | `unnamed_optional_member_tuple_type` |
| `pair` | `pair_element` |
| `parenthesized_type` | `parenthesized_type_expression` |
| `predefined_type` | `primitive_type` |
| `program` | `file` |
| `property_signature` | `signature_field_declaration` |
| `public_field_definition_accessor` | `property_declaration` |
| `public_field_definition_accessor_definite` | `definite_property_declaration` |
| `public_field_definition_plain` | `field_declaration` |
| `readonly_type` | `readonly_unary_type_expression` |
| `reexport_specifier` | `reexport_specifier_export_declaration` |
| `regex` | `regex_literal` |
| `regex_flags` | `flags_regex_literal` |
| `regex_pattern` | `pattern_regex_literal` |
| `required_parameter` | `parameter_declaration` |
| `rest_pattern` | `spread_pattern` |
| `rest_type` | `spread_type` |
| `satisfies_expression` | `satisfies_cast_expression` |
| `setter_parameter` | `setter_parameter_declaration` |
| `statement_block` | `block_statement` |
| `string` | `string_literal` |
| `super` | `super_identifier` |
| `switch_case` | `switch_case_clause` |
| `switch_default` | `default_switch_case_clause` |
| `template_literal_type` | `template_type` |
| `template_string` | `interpolated_string_literal` |
| `template_substitution` | `interpolation_expression` |
| `template_type` | `substitution_template_element` |
| `ternary_expression` | `conditional_expression` |
| `this` | `receiver_identifier` |
| `true` | `true_boolean_literal` |
| `tuple_parameter` | `member_tuple_type` |
| `tuple_type` | `tuple_type_expression` |
| `type_alias_declaration` | `alias_type_declaration` |
| `type_assertion` | `angle_bracket_assertion_cast_expression` |
| `type_parameter` | `type_parameter_declaration` |
| `type_predicate` | `predicate_type` |
| `type_query` | `typeof_unary_type_expression` |
| `type_query_instantiation_expression` | `typeof_instantiation_expression` |
| `type_query_member_expression` | `typeof_path_qualified_identifier` |
| `undefined` | `undefined_null_literal` |
| `using_declaration` | `disposable_variable_declaration` |
| `variable_declaration` | `function_scoped_reassignable_variable_declaration` |
| `variable_declarator` | `declarator_variable_declaration` |
| `while_statement` | `while_loop_statement` |
| `with_statement` | `scope_statement` |
| `yield_expression` | `delegate_yield_expression` |
