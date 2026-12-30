; bindings.scm — typescript: which typescript node is which vocabulary kind, and which slot is which member.
; How `sittir tool bindings-inventory` reads a pattern: docs/glossary/packages-tools-src-inventory.md
; (`readBindings` for the captures, `derive` for the members a claim takes from its slots).

; ── file ───────────────────────────────────────────────────────────────────────
(program) @file
(program hash_bang_line: (_) @shebang)

; ── declaration ────────────────────────────────────────────────────────────────
(function_declaration) @declaration.function
(generator_function_declaration) @declaration.function
(generator_function_declaration "*" @generator)
(class_declaration) @declaration.type.class
(class_declaration body: (class_body members: (_) @members))
(class_declaration (class_heritage (class_heritage_extends_clause extends_clause: (_) @extends)))
(class_declaration (class_heritage (class_heritage_extends_clause (implements_clause type: (_) @implements))))
(class_declaration (class_heritage (implements_clause type: (_) @implements)))
(abstract_class_declaration) @declaration.type.class
(abstract_class_declaration body: (class_body members: (_) @members))
(abstract_class_declaration "abstract" @abstract)
(abstract_class_declaration (class_heritage (class_heritage_extends_clause extends_clause: (_) @extends)))
(abstract_class_declaration (class_heritage (class_heritage_extends_clause (implements_clause type: (_) @implements))))
(abstract_class_declaration (class_heritage (implements_clause type: (_) @implements)))
(interface_declaration) @declaration.type.interface
(interface_declaration (extends_type_clause type: (_) @extends)? body: (interface_body (object_type_content (_) @members)?)) @declaration.type.interface
(enum_declaration) @declaration.type.enum
(enum_assignment) @declaration.member.enum_member
(enum_body_element_name name: (_) @name) @declaration.member.enum_member
(type_alias_declaration) @declaration.type.type_alias
(method_definition_plain) @declaration.member.method
(method_definition_plain accessor_kind: "*" @generator)
(method_definition_plain "?" @optional)
(method_definition_plain name: (private_property_identifier) @name) @declaration.member.method.private_name
(method_definition_plain name: (computed_property_name) @name @computed)
(method_definition_plain (accessibility_modifier "private")) @declaration.member.method.private
(method_definition_plain (accessibility_modifier "protected")) @declaration.member.method.protected
(method_definition_plain (accessibility_modifier "public")) @declaration.member.method.public
(method_definition_plain static: "static") @declaration.member.method.static
(method_definition_plain static: "static" name: (private_property_identifier) @name) @declaration.member.method.static.private_name
(method_definition_plain (accessibility_modifier "private") static: "static") @declaration.member.method.static.private
(method_definition_plain (accessibility_modifier "protected") static: "static") @declaration.member.method.static.protected
(method_definition_plain (accessibility_modifier "public") static: "static") @declaration.member.method.static.public
(method_definition_getter) @declaration.member.accessor.getter
(method_definition_getter return_type: (_)? @type)
(method_definition_getter name: (private_property_identifier) @name) @declaration.member.accessor.getter.private_name
(method_definition_getter name: (computed_property_name) @name @computed)
(method_definition_getter (accessibility_modifier "private")) @declaration.member.accessor.getter.private
(method_definition_getter (accessibility_modifier "protected")) @declaration.member.accessor.getter.protected
(method_definition_getter (accessibility_modifier "public")) @declaration.member.accessor.getter.public
(method_definition_setter) @declaration.member.accessor.setter
(method_definition_setter name: (private_property_identifier) @name) @declaration.member.accessor.setter.private_name
(method_definition_setter name: (computed_property_name) @name @computed)
(method_definition_setter (accessibility_modifier "private")) @declaration.member.accessor.setter.private
(method_definition_setter (accessibility_modifier "protected")) @declaration.member.accessor.setter.protected
(method_definition_setter (accessibility_modifier "public")) @declaration.member.accessor.setter.public
(constructor_declaration) @declaration.member.constructor
((constructor_declaration (accessibility_modifier "private")) @declaration.member.constructor.private)
((constructor_declaration (accessibility_modifier "protected")) @declaration.member.constructor.protected)
((constructor_declaration (accessibility_modifier "public")) @declaration.member.constructor.public)
(constructor_signature) @declaration.member.constructor.signature
((constructor_signature (accessibility_modifier "private")) @declaration.member.constructor.signature.private)
((constructor_signature (accessibility_modifier "protected")) @declaration.member.constructor.signature.protected)
((constructor_signature (accessibility_modifier "public")) @declaration.member.constructor.signature.public)
(method_signature_plain) @declaration.member.method.signature
(method_signature_plain accessor_kind: "*" @generator)
(method_signature_plain name: (private_property_identifier) @name) @declaration.member.method.signature.private_name
(method_signature_plain name: (computed_property_name) @name @computed)
(method_signature_plain (accessibility_modifier "private")) @declaration.member.method.signature.private
(method_signature_plain (accessibility_modifier "protected")) @declaration.member.method.signature.protected
(method_signature_plain (accessibility_modifier "public")) @declaration.member.method.signature.public
(method_signature_plain static: "static") @declaration.member.method.signature.static
(method_signature_plain static: "static" name: (private_property_identifier) @name) @declaration.member.method.signature.static.private_name
(method_signature_plain (accessibility_modifier "private") static: "static") @declaration.member.method.signature.static.private
(method_signature_plain (accessibility_modifier "protected") static: "static") @declaration.member.method.signature.static.protected
(method_signature_plain (accessibility_modifier "public") static: "static") @declaration.member.method.signature.static.public
(method_signature_getter) @declaration.member.accessor.getter.signature
(method_signature_getter return_type: (_)? @type)
(method_signature_getter name: (private_property_identifier) @name) @declaration.member.accessor.getter.signature.private_name
(method_signature_getter name: (computed_property_name) @name @computed)
(method_signature_getter (accessibility_modifier "private")) @declaration.member.accessor.getter.signature.private
(method_signature_getter (accessibility_modifier "protected")) @declaration.member.accessor.getter.signature.protected
(method_signature_getter (accessibility_modifier "public")) @declaration.member.accessor.getter.signature.public
(method_signature_setter) @declaration.member.accessor.setter.signature
(method_signature_setter name: (private_property_identifier) @name) @declaration.member.accessor.setter.signature.private_name
(method_signature_setter name: (computed_property_name) @name @computed)
(method_signature_setter (accessibility_modifier "private")) @declaration.member.accessor.setter.signature.private
(method_signature_setter (accessibility_modifier "protected")) @declaration.member.accessor.setter.signature.protected
(method_signature_setter (accessibility_modifier "public")) @declaration.member.accessor.setter.signature.public
(abstract_method_signature_plain) @declaration.member.method.signature.abstract
(abstract_method_signature_plain accessor_kind: "*" @generator)
(abstract_method_signature_plain name: (computed_property_name) @name @computed)
(abstract_method_signature_plain (accessibility_modifier "private")) @declaration.member.method.signature.abstract.private
(abstract_method_signature_plain (accessibility_modifier "protected")) @declaration.member.method.signature.abstract.protected
(abstract_method_signature_plain (accessibility_modifier "public")) @declaration.member.method.signature.abstract.public
(abstract_method_signature_getter) @declaration.member.accessor.getter.signature.abstract
(abstract_method_signature_getter return_type: (_)? @type)
(abstract_method_signature_getter name: (computed_property_name) @name @computed)
(abstract_method_signature_getter (accessibility_modifier "private")) @declaration.member.accessor.getter.signature.abstract.private
(abstract_method_signature_getter (accessibility_modifier "protected")) @declaration.member.accessor.getter.signature.abstract.protected
(abstract_method_signature_getter (accessibility_modifier "public")) @declaration.member.accessor.getter.signature.abstract.public
(abstract_method_signature_setter) @declaration.member.accessor.setter.signature.abstract
(abstract_method_signature_setter name: (computed_property_name) @name @computed)
(abstract_method_signature_setter (accessibility_modifier "private")) @declaration.member.accessor.setter.signature.abstract.private
(abstract_method_signature_setter (accessibility_modifier "protected")) @declaration.member.accessor.setter.signature.abstract.protected
(abstract_method_signature_setter (accessibility_modifier "public")) @declaration.member.accessor.setter.signature.abstract.public
(property_signature) @declaration.member.field.signature
(property_signature name: (private_property_identifier) @name) @declaration.member.field.signature.private_name
(property_signature name: (computed_property_name) @name @computed)
(property_signature (accessibility_modifier "private")) @declaration.member.field.signature.private
(property_signature (accessibility_modifier "protected")) @declaration.member.field.signature.protected
(property_signature (accessibility_modifier "public")) @declaration.member.field.signature.public
(public_field_definition_plain) @declaration.member.field
(public_field_definition_plain declare: _ @ambient)
(public_field_definition_plain "?") @declaration.member.field.optional
(public_field_definition_plain "!") @declaration.member.field.definite
(public_field_definition_plain name: (private_property_identifier) @name) @declaration.member.field.private_name
(public_field_definition_plain name: (private_property_identifier) @name "?") @declaration.member.field.optional.private_name
(public_field_definition_plain name: (private_property_identifier) @name "!") @declaration.member.field.definite.private_name
(public_field_definition_plain name: (computed_property_name) @name @computed)
(public_field_definition_plain (accessibility_modifier "private")) @declaration.member.field.private
(public_field_definition_plain (accessibility_modifier "protected")) @declaration.member.field.protected
(public_field_definition_plain (accessibility_modifier "public")) @declaration.member.field.public
(public_field_definition_plain (accessibility_modifier "private") "?") @declaration.member.field.optional.private
(public_field_definition_plain (accessibility_modifier "protected") "?") @declaration.member.field.optional.protected
(public_field_definition_plain (accessibility_modifier "public") "?") @declaration.member.field.optional.public
(public_field_definition_plain (accessibility_modifier "private") "!") @declaration.member.field.definite.private
(public_field_definition_plain (accessibility_modifier "protected") "!") @declaration.member.field.definite.protected
(public_field_definition_plain (accessibility_modifier "public") "!") @declaration.member.field.definite.public
(public_field_definition_accessor) @declaration.member.property
(public_field_definition_accessor "abstract") @declaration.member.property.signature.abstract
(public_field_definition_accessor (accessibility_modifier "private") "abstract") @declaration.member.property.signature.abstract.private
(public_field_definition_accessor (accessibility_modifier "protected") "abstract") @declaration.member.property.signature.abstract.protected
(public_field_definition_accessor (accessibility_modifier "public") "abstract") @declaration.member.property.signature.abstract.public
(public_field_definition_accessor name: (private_property_identifier) @name) @declaration.member.property.private_name
(public_field_definition_accessor name: (computed_property_name) @name @computed)
(public_field_definition_accessor (accessibility_modifier "private")) @declaration.member.property.private
(public_field_definition_accessor (accessibility_modifier "protected")) @declaration.member.property.protected
(public_field_definition_accessor (accessibility_modifier "public")) @declaration.member.property.public
(public_field_definition_accessor_definite) @declaration.member.property.definite
(public_field_definition_accessor_definite name: (private_property_identifier) @name) @declaration.member.property.definite.private_name
(public_field_definition_accessor_definite name: (computed_property_name) @name @computed)
(public_field_definition_accessor_definite (accessibility_modifier "private")) @declaration.member.property.definite.private
(public_field_definition_accessor_definite (accessibility_modifier "protected")) @declaration.member.property.definite.protected
(public_field_definition_accessor_definite (accessibility_modifier "public")) @declaration.member.property.definite.public
(class_body_member_declaration (_) @element)
(class_body_member_method (decorator)* @attributes (_) @element)
(class_body_member_method_sig (_) @element)
(lexical_declaration) @declaration.variable
(lexical_declaration kind: "const") @declaration.variable.constant
(lexical_declaration kind: "let") @declaration.variable.reassignable
(variable_declaration) @declaration.variable.reassignable.function_scoped
(using_declaration) @declaration.variable
(using_declaration "using" @disposable)
(using_declaration await: _ @async)
(for_initializer_block_scoped) @declaration.variable
(for_initializer_block_scoped kind: "const") @declaration.variable.constant
(for_initializer_block_scoped kind: "let") @declaration.variable.reassignable
(for_initializer_function_scoped) @declaration.variable.reassignable.function_scoped
(for_initializer_disposable) @declaration.variable
(for_initializer_disposable "using" @disposable)
(for_initializer_disposable await: _ @async)
(variable_declarator_plain) @declaration.variable
(variable_declarator_definite) @declaration.variable
(variable_declarator_definite "!" @definite)
(variable_declarator_plain name: [(array_pattern) (object_pattern)]) @declaration.variable.pattern
(required_parameter pattern: (_) @name value: (_)? @default) @declaration.parameter
(required_parameter pattern: (this)) @declaration.parameter.this
(required_parameter (accessibility_modifier "private")) @declaration.parameter.private
(required_parameter (accessibility_modifier "protected")) @declaration.parameter.protected
(required_parameter (accessibility_modifier "public")) @declaration.parameter.public
(optional_parameter pattern: (_) @name value: (_)? @default) @declaration.parameter
(optional_parameter "?" @optional)
(optional_parameter (accessibility_modifier "private")) @declaration.parameter.private
(optional_parameter (accessibility_modifier "protected")) @declaration.parameter.protected
(optional_parameter (accessibility_modifier "public")) @declaration.parameter.public
(setter_parameter pattern: (_) @name) @declaration.parameter
(setter_parameter (accessibility_modifier "private")) @declaration.parameter.private
(setter_parameter (accessibility_modifier "protected")) @declaration.parameter.protected
(setter_parameter (accessibility_modifier "public")) @declaration.parameter.public
(type_parameter) @declaration.type_parameter
(type_parameter default: (default_type (_) @default))
(type_parameter constraint: (constraint type: (_) @bounds))
(ambient_declaration "declare" @ambient (_) @element)
(global_module_declaration) @declaration.module.global
(global_module_declaration body: (statement_block statements: (_) @statements))
(internal_module) @declaration.module
(internal_module body: (statement_block statements: (_) @statements))
(module) @declaration.module.external
(module body: (module_block statements: (_) @statements))
(class_static_block) @declaration.member.static_block
(class_static_block body: (statement_block statements: (_) @statements))
(function_signature) @declaration.function.signature
(call_signature) @declaration.member.signature.call
(construct_signature) @declaration.member.signature.construct
(index_signature) @declaration.member.signature.index
(index_signature index_type: (_) @indexType)

; Each owner keeps the ordinary list after receiver extraction.
(abstract_method_signature_plain (formal_parameters (formal_parameters_elements item: (_)* @parameters)?))
(abstract_method_signature_setter (setter_parameters parameter: (_) @parameter))
(call_signature (formal_parameters (formal_parameters_elements item: (_)* @parameters)?))
(construct_signature (formal_parameters (formal_parameters_elements item: (_)* @parameters)?))
(constructor_declaration (formal_parameters (formal_parameters_elements item: (_)* @parameters)?))
(constructor_signature (formal_parameters (formal_parameters_elements item: (_)* @parameters)?))
(constructor_type (formal_parameters (formal_parameters_elements item: (_)* @parameters)?))
(function_declaration (formal_parameters (formal_parameters_elements item: (_)* @parameters)?))
(function_expression (formal_parameters (formal_parameters_elements item: (_)* @parameters)?))
(function_signature (formal_parameters (formal_parameters_elements item: (_)* @parameters)?))
(function_type (formal_parameters (formal_parameters_elements item: (_)* @parameters)?))
(generator_function (formal_parameters (formal_parameters_elements item: (_)* @parameters)?))
(generator_function_declaration (formal_parameters (formal_parameters_elements item: (_)* @parameters)?))
(method_definition_plain (formal_parameters (formal_parameters_elements item: (_)* @parameters)?))
(method_definition_setter (setter_parameters parameter: (_) @parameter))
(method_signature_plain (formal_parameters (formal_parameters_elements item: (_)* @parameters)?))
(method_signature_setter (setter_parameters parameter: (_) @parameter))
(abstract_method_signature_plain (formal_parameters (formal_parameters_elements . (required_parameter pattern: (this)) @receiver)))
(call_signature (formal_parameters (formal_parameters_elements . (required_parameter pattern: (this)) @receiver)))
(function_declaration (formal_parameters (formal_parameters_elements . (required_parameter pattern: (this)) @receiver)))
(function_expression (formal_parameters (formal_parameters_elements . (required_parameter pattern: (this)) @receiver)))
(function_signature (formal_parameters (formal_parameters_elements . (required_parameter pattern: (this)) @receiver)))
(function_type (formal_parameters (formal_parameters_elements . (required_parameter pattern: (this)) @receiver)))
(generator_function (formal_parameters (formal_parameters_elements . (required_parameter pattern: (this)) @receiver)))
(generator_function_declaration (formal_parameters (formal_parameters_elements . (required_parameter pattern: (this)) @receiver)))
(method_definition_plain (formal_parameters (formal_parameters_elements . (required_parameter pattern: (this)) @receiver)))
(function_declaration body: (statement_block statements: (_) @statements))
(generator_function_declaration body: (statement_block statements: (_) @statements))
(method_definition_plain body: (statement_block statements: (_) @statements))
(method_definition_getter body: (statement_block statements: (_) @statements))
(method_definition_setter body: (statement_block statements: (_) @statements))
(constructor_declaration body: (statement_block statements: (_) @statements))
(method_signature_plain (formal_parameters (formal_parameters_elements . (required_parameter pattern: (this)) @receiver)))

; ── statement ──────────────────────────────────────────────────────────────────
(statement_block) @statement.block
(if_statement) @statement.if
(if_statement consequence: (statement_block statements: (_) @statements))
(if_statement consequence: (_) @statements)
(if_statement alternative: (else_clause body: (statement_block statements: (_) @alternative)))
(if_statement alternative: (else_clause body: (if_statement) @alternative))
(if_statement alternative: (else_clause body: (_) @alternative))
(for_statement) @statement.loop.counted
(for_statement body: (statement_block statements: (_) @statements))
(for_statement body: (_) @statements)
(for_in_statement) @statement.loop.for_each
((for_in_statement operator: "of") @statement.loop.for_each)
(for_in_statement body: (statement_block statements: (_) @statements))
(for_in_statement body: (_) @statements)
(for_in_statement await: _ @async)
((for_in_statement operator: "in") @statement.loop.for_each.enumerate)
(for_in_statement left: (_) @target)
(for_in_statement right: (_) @iterable)
(for_declaration_function_scoped) @declaration.variable.reassignable.function_scoped
(for_declaration_block_scoped) @declaration.variable
(for_declaration_block_scoped kind: "const") @declaration.variable.constant
(for_declaration_block_scoped kind: "let") @declaration.variable.reassignable
(for_declaration_disposable) @declaration.variable
(for_declaration_disposable "using" @disposable)
(for_declaration_disposable await: _ @async)
(for_declaration_function_scoped (for_binding) @declarators)
(for_declaration_block_scoped (for_binding) @declarators)
(for_declaration_disposable (for_binding) @declarators)
(for_binding) @declaration.variable
(for_binding name: [(array_pattern) (object_pattern)]) @declaration.variable.pattern
(while_statement) @statement.loop.while
(while_statement body: (statement_block statements: (_) @statements))
(while_statement body: (_) @statements)
(do_statement) @statement.loop.do_while
(do_statement body: (statement_block statements: (_) @statements))
(do_statement body: (_) @statements)
(return_statement) @statement.return
(switch_statement) @statement.switch
(switch_statement body: (switch_body cases: (_) @cases))
(enum_declaration body: (enum_body elements: (_) @members))
(class body: (class_body members: (_) @members))
(try_statement handler: (_)? @handlers) @statement.try
(try_statement body: (statement_block statements: (_) @statements))
(try_statement finalizer: (finally_clause body: (statement_block statements: (_) @finalizer)))
(throw_statement) @statement.throw
(import_statement) @statement.import
(import_statement type_keyword: "type" @typeOnly)
(import_statement import_attribute: (_) @attributes)
(import_statement module_specifier: (import_statement_clause source: (_) @module))
(import_statement module_specifier: (import_statement_clause (import_clause) @importClause))
(import_statement module_specifier: (string) @module)
(export_declaration) @statement.export
(export_declaration type: _ @typeOnly)
(export_declaration_named (export_clause (export_specifiers item: (_)* @names)?))
(export_declaration_from (reexport_clause (reexport_specifiers item: (_)* @names)?))
(export_declaration_from source: (_) @module)
(export_declaration_namespace (namespace_export) @names)
(export_declaration_namespace source: (_) @module)
(export_declaration_all source: (_) @module)
(export_statement_namespace_export) @statement.export
(exported_declaration_plain) @statement.export
(exported_declaration_default) @statement.export.default
(export_assignment) @statement.export.assignment
(export_assignment_equals "=" @equals)
(expression_statement expression: (_) @element)
(break_statement) @statement.break
(continue_statement) @statement.continue
(debugger_statement) @statement.debugger
(empty_statement) @statement.empty
(labeled_statement) @statement.labeled
(labeled_statement label: (_) @label body: (for_statement) @element)
(labeled_statement label: (_) @label body: (for_in_statement) @element)
(labeled_statement label: (_) @label body: (while_statement) @element)
(labeled_statement label: (_) @label body: (do_statement) @element)
(labeled_statement label: (_) @label body: (statement_block) @element)
(with_statement) @statement.scope

; ── clause ─────────────────────────────────────────────────────────────────────
(catch_clause) @clause.catch
(catch_clause (catch_clause_group parameter: (_) @name))
(catch_clause (catch_clause_group type: (_) @type))
(catch_clause body: (statement_block statements: (_) @statements))
(switch_case) @clause.case.switch
(switch_default) @clause.case.switch
(switch_case value: (_) @labels)
(default_case_label) @clause.case.label.default
(switch_default labels: (default_case_label) @labels)
(switch_case body: (_) @statements)
(switch_default body: (_) @statements)
(extends_clause) @clause.extends
(extends_type_clause) @clause.extends.type
(implements_clause) @clause.implements
(import_clause) @declaration.import.clause
(import_clause [(namespace_import) (named_imports)] @specifiers)
(import_clause (import_clause_default_import (identifier) @name))
(import_clause (import_clause_default_import (import_clause_group (_) @specifiers)))
(namespace_import) @declaration.import.namespace
(import_specifier) @declaration.import.specifier
(import_specifier type_keyword: "type" @typeOnly)
(import_attribute "with") @clause.import.attributes
(import_attribute "assert") @clause.import.attributes.legacy
(import_attribute (import_attribute_elements item: (_) @elements))
(import_alias) @declaration.import.alias
(import_alias_entity_name value: (_) @path)
(import_alias_external_module_reference source: (_) @module)
(import_alias_external_module_reference type_keyword: "type" @typeOnly)
(namespace_export) @declaration.export.namespace
(namespace_export (_) @name)
(export_specifier) @declaration.export.specifier
(export_specifier type_keyword: "type" @typeOnly)
(reexport_specifier) @declaration.export.specifier
(reexport_specifier type_keyword: "type" @typeOnly)
; type annotations are transparent wrappers: the annotated member takes the type
((constraint ["extends" ":"] @dropped) (#set! reason "the owning grammar rule determines the bounds introducer"))

; ── argument (pieces of a call that are not expressions) ───────────────────────
; none: every TypeScript argument is an expression or a spread element

; ── element (pieces of a composite expression that are not expressions) ────────
(spread_element) @element.spread
(pair) @element.pair
(pair key: (computed_property_name) @key @computed)
(tuple_parameter) @type.element.tuple.member
(optional_tuple_parameter) @type.element.tuple.member.optional
(template_type) @element.template.substitution

; ── expression ─────────────────────────────────────────────────────────────────
(call_expression_call) @expression.call
(call_expression_call function: (_) @callee)
(call_expression_member function: (_) @callee)
(call_expression_template_call function: (_) @callee)
(call_expression_member "?." @optionalChain) @expression.call
(call_expression_call function: (member_expression) @callee) @expression.call.member
(call_expression_template_call) @expression.call.template
(new_expression constructor: (_)? @callee) @expression.call.new
(new_expression !arguments) @expression.call.new.bare
(binary_expression) @expression.binary
(binary_expression_default operator: "+") @expression.binary.arithmetic.add
(binary_expression_default operator: "-") @expression.binary.arithmetic.subtract
(binary_expression_default operator: "*") @expression.binary.arithmetic.multiply
(binary_expression_default operator: "/") @expression.binary.arithmetic.divide
(binary_expression_default operator: "%") @expression.binary.arithmetic.modulo
(binary_expression_default operator: "**") @expression.binary.arithmetic.exponent
(binary_expression_default operator: "==") @expression.binary.comparison.loose_equal
(binary_expression_default operator: "!=") @expression.binary.comparison.loose_not_equal
(binary_expression_default operator: "===") @expression.binary.comparison.equal
(binary_expression_default operator: "!==") @expression.binary.comparison.not_equal
(binary_expression_default operator: "<") @expression.binary.comparison.less
(binary_expression_default operator: ">") @expression.binary.comparison.greater
(binary_expression_default operator: "<=") @expression.binary.comparison.less_equal
(binary_expression_default operator: ">=") @expression.binary.comparison.greater_equal
(binary_expression_default operator: "&") @expression.binary.bitwise.and
(binary_expression_default operator: "|") @expression.binary.bitwise.or
(binary_expression_default operator: "^") @expression.binary.bitwise.xor
(binary_expression_default left: (_) @operand operator: "<<" right: (_) @count) @expression.binary.shift.left
(binary_expression_default left: (_) @operand operator: ">>" right: (_) @count) @expression.binary.shift.right
(binary_expression_default left: (_) @operand operator: ">>>" right: (_) @count) @expression.binary.shift.right_unsigned
(binary_expression_default operator: "&&") @expression.binary.logical.and
(binary_expression_default operator: "||") @expression.binary.logical.or
(binary_expression_default operator: "??") @expression.binary.coalesce
(binary_expression_in left: (_) @left right: (_) @right) @expression.binary.membership.in
(binary_expression_default operator: "instanceof") @expression.binary.membership.instanceof
(unary_expression) @expression.unary
(unary_expression operator: "-") @expression.unary.negation
(unary_expression operator: "+") @expression.unary.plus
(unary_expression operator: "!") @expression.unary.not
(unary_expression operator: "~") @expression.unary.bitwise_not
(unary_expression operator: "typeof") @expression.unary.typeof
(unary_expression operator: "void") @expression.unary.void
(unary_expression operator: "delete") @expression.unary.delete
(update_expression_prefix) @expression.update.prefix
(update_expression_postfix) @expression.update
(update_expression_prefix operator: "++") @expression.update.increment
(update_expression_postfix operator: "++") @expression.update.increment
(update_expression_prefix operator: "--") @expression.update.decrement
(update_expression_postfix operator: "--") @expression.update.decrement
(augmented_assignment_expression) @expression.assignment.augmented
(augmented_assignment_expression operator: "+=") @expression.assignment.augmented.add
(augmented_assignment_expression operator: "-=") @expression.assignment.augmented.subtract
(augmented_assignment_expression operator: "*=") @expression.assignment.augmented.multiply
(augmented_assignment_expression operator: "/=") @expression.assignment.augmented.divide
(augmented_assignment_expression operator: "%=") @expression.assignment.augmented.modulo
(augmented_assignment_expression operator: "**=") @expression.assignment.augmented.exponent
(augmented_assignment_expression operator: "&=") @expression.assignment.augmented.bitwise_and
(augmented_assignment_expression operator: "|=") @expression.assignment.augmented.bitwise_or
(augmented_assignment_expression operator: "^=") @expression.assignment.augmented.bitwise_xor
(augmented_assignment_expression operator: "<<=") @expression.assignment.augmented.shift_left
(augmented_assignment_expression operator: ">>=") @expression.assignment.augmented.shift_right
(augmented_assignment_expression operator: ">>>=") @expression.assignment.compound.shift_right_unsigned
(augmented_assignment_expression operator: "&&=") @expression.assignment.augmented.and
(augmented_assignment_expression operator: "||=") @expression.assignment.augmented.or
(augmented_assignment_expression operator: "??=") @expression.assignment.augmented.coalesce
(assignment_expression) @expression.assignment
(ternary_expression) @expression.ternary
(member_expression) @expression.member
(member_expression (optional_chain) @optionalChain)
(member_expression property: (private_property_identifier) @property @privateName)
(subscript_expression (optional_chain) @optionalChain)
(subscript_expression) @expression.subscript
(arrow_function) @expression.arrow
(arrow_function (arrow_function_parameter parameter: (identifier) @parameters))
(arrow_function (call_signature (formal_parameters (formal_parameters_elements item: (_)* @parameters)?)))
(arrow_function (call_signature type_parameters: (_) @typeParameters))
(arrow_function (call_signature return_type: (_) @returnType))
(arrow_function body: (statement_block statements: (_) @statements))
(arrow_function body: (_) @body)
(function_expression) @expression.function
(generator_function) @expression.function
(function_expression body: (statement_block statements: (_) @statements))
(generator_function body: (statement_block statements: (_) @statements))
(generator_function "*" @generator)
(await_expression) @expression.await
(yield_expression) @expression.yield
(yield_expression_delegate (_) @expression) @expression.yield.delegate
(template_substitution) @expression.interpolation
(parenthesized_expression (_) @expression) @expression.parenthesized
(sequence_expression) @expression.sequence
(object) @expression.collection.object
(object (object_properties item: (_) @properties))
(array) @expression.collection.array
(as_expression) @expression.cast.assertion
(as_expression type_annotation: (_) @type)
(satisfies_expression) @expression.cast.satisfies
(satisfies_expression type_annotation: (_) @type)
(non_null_expression) @expression.cast.non_null
(type_assertion) @expression.cast.assertion.angle_bracket
(instantiation_expression) @expression.instantiation
(instantiation_expression expression: (_) @function)
(import) @expression.call.import
(meta_property) @expression.meta
(class) @expression.class
(class (class_heritage (class_heritage_extends_clause extends_clause: (_) @extends)))
(class (class_heritage (class_heritage_extends_clause (implements_clause type: (_) @implements))))
(class (class_heritage (implements_clause type: (_) @implements)))

; ── pattern ────────────────────────────────────────────────────────────────────
(object_pattern) @pattern.expression.collection.object
(object_pattern (object_pattern_properties item: (_) @properties))
(object_assignment_pattern) @pattern.expression.assignment
(object_assignment_pattern left: (_) @name right: (_) @default)
(pair_pattern) @pattern.element.pair
(pair_pattern key: (computed_property_name) @key @computed)
(array_pattern) @pattern.expression.collection.array
(rest_pattern) @pattern.element.spread
(rest_pattern (_) @pattern)
(assignment_pattern) @pattern.expression.assignment
(assignment_pattern left: (_) @name right: (_) @default)

; ── type ───────────────────────────────────────────────────────────────────────
(this_type) @type.receiver
(predefined_type) @type.primitive
((predefined_type) @type.primitive.unchecked (#eq? @type.primitive.unchecked "any"))
((predefined_type) @type.primitive.floating.float64 (#eq? @type.primitive.floating.float64 "number"))
((predefined_type) @type.primitive.integral.big (#eq? @type.primitive.integral.big "bigint"))
((predefined_type) @type.primitive.boolean (#eq? @type.primitive.boolean "boolean"))
((predefined_type) @type.primitive.string (#eq? @type.primitive.string "string"))
((predefined_type) @type.primitive.symbol (#eq? @type.primitive.symbol "symbol"))
((predefined_type) @type.expression.unary.unique (#match? @type.expression.unary.unique "^unique"))
((predefined_type) @type.primitive.void (#eq? @type.primitive.void "void"))
((predefined_type) @type.primitive.unknown (#eq? @type.primitive.unknown "unknown"))
((predefined_type) @type.primitive.never (#eq? @type.primitive.never "never"))
((predefined_type) @type.primitive.object (#eq? @type.primitive.object "object"))
(generic_type) @type.expression.instantiation
(generic_type name: (_) @type)
(union_type_list) @type.expression.binary.logical.or
(union_type_list type: (_) @types)
(union_type_prefix) @type.expression.binary.logical.or
(union_type_prefix type: (_) @types)
(intersection_type_list) @type.expression.binary.logical.and
(intersection_type_list type: (_) @types)
(intersection_type_prefix) @type.expression.binary.logical.and
(intersection_type_prefix type: (_) @types)
(array_type) @type.expression.collection.list
(tuple_type) @type.expression.collection.tuple
(tuple_type (tuple_type_members item: (_) @elements))
(function_type) @type.expression.function
(constructor_type) @type.expression.function.constructor
(constructor_type "abstract" @abstract)
(object_type) @type.expression.collection.object
(mapped_type !members) @type.expression.comprehension.map
(mapped_type !members question_token: (mapped_type_question_token)) @type.expression.comprehension.map.optional
(mapped_type !members question_token: (mapped_type_question_token sign: "-")) @type.expression.comprehension.map.required
(mapped_type !members readonly_token: (mapped_type_readonly_token)) @type.expression.comprehension.map.readonly
(mapped_type !members readonly_token: (mapped_type_readonly_token) question_token: (mapped_type_question_token)) @type.expression.comprehension.map.readonly.optional
(mapped_type !members readonly_token: (mapped_type_readonly_token) question_token: (mapped_type_question_token sign: "-")) @type.expression.comprehension.map.readonly.required
(mapped_type !members readonly_token: (mapped_type_readonly_token sign: "-")) @type.expression.comprehension.map.mutable
(mapped_type !members readonly_token: (mapped_type_readonly_token sign: "-") question_token: (mapped_type_question_token)) @type.expression.comprehension.map.mutable.optional
(mapped_type !members readonly_token: (mapped_type_readonly_token sign: "-") question_token: (mapped_type_question_token sign: "-")) @type.expression.comprehension.map.mutable.required
((mapped_type readonly_token: (mapped_type_readonly_token) @dropped) (#set! reason "the path tells a mapped type's readonly modifier"))
((mapped_type question_token: (mapped_type_question_token) @dropped) (#set! reason "the path tells a mapped type's optionality modifier"))
(mapped_type type_parameter: (_) @typeParameter)
(mapped_type name_type: (_) @nameType)
(mapped_type type: (_ type: (_) @type))
(mapped_type_type_parameter) @type.declaration.type_parameter
(mapped_type_type_parameter type: (_) @bounds)
(literal_type (_) @element)
(lookup_type) @type.expression.subscript
(conditional_type) @type.expression.conditional
(conditional_type left: (_) @checkType right: (_) @extendsType)
(infer_type) @type.declaration.type_parameter
(infer_type type: (_) @bounds)
(type_query) @type.expression.unary.typeof
(import_type) @type.expression.call.import
(import_type source: (_) @module)
(import_type_attributes) @clause.import.attributes
(import_type_attributes (import_attribute_elements item: (_) @elements))
((import_type_attributes trailing_comma: _ @dropped) (#set! reason "a comma after the attributes is layout: tsc holds the same attributes without it"))
(type_query_member_expression ".") @identifier.qualified
(type_query_member_expression object: (_) @qualifier property: (_) @name)
(type_query_instantiation_expression function: [(identifier) (type_query_member_expression) (type_query_subscript_expression)]) @expression.instantiation
(type_predicate) @type.predicate
(type_predicate name: (_) @parameter)
(readonly_type) @type.expression.unary.readonly
(optional_type) @type.element.tuple.member.optional
(rest_type) @type.element.spread
(parenthesized_type) @type.expression.parenthesized
(template_literal_type) @type.template
(index_type_query) @type.expression.unary.keyof
(asserts) @type.predicate
(asserts "asserts" @asserts)
(asserts (type_predicate name: (_) @parameter))
(asserts (type_predicate type: (_) @type))
(asserts [(identifier) (this)] @parameter)

; ── literal ────────────────────────────────────────────────────────────────────
(string) @literal.string
(escape_sequence) @literal.string.escape
(string_fragment) @literal.string.text
(template_string) @literal.string.template
(regex) @literal.regex
(number) @literal.number
(literal_type_negative_number argument: (_) @value) @literal.number.negative
(number_decimal) @literal.number.integer
(number_hex) @literal.number.integer.hex
(number_binary) @literal.number.integer.binary
(number_octal) @literal.number.integer.octal
(number_legacy_octal) @literal.number.integer.octal
(number_bigint_decimal) @literal.number.integer.big
(number_bigint_hex) @literal.number.integer.big.hex
(number_bigint_binary) @literal.number.integer.big.binary
(number_bigint_octal) @literal.number.integer.big.octal
(number_float_point) @literal.number.float
(number_float_leading_point) @literal.number.float.leading_point
(number_float_scientific) @literal.number.float.scientific
((true) @literal.boolean.true (#set! value true))
((false) @literal.boolean.false (#set! value false))
(null) @literal.null
(undefined) @literal.null.undefined
(regex_pattern) @literal.regex.pattern
(regex_flags) @literal.regex.flags

; ── identifier ─────────────────────────────────────────────────────────────────
(identifier) @identifier.simple
(private_property_identifier) @identifier.simple
(nested_identifier) @identifier.nested
(nested_identifier object: (_) @qualifier property: (_) @name)
(nested_type_identifier) @identifier.nested
(nested_type_identifier module: (_) @qualifier)
(this) @identifier.this
"default" @identifier.simple
(super) @identifier.super



; ── attribute ──────────────────────────────────────────────────────────────────
(decorator) @attribute
(decorator expression: (identifier) @path)
(decorator expression: (nested_identifier) @path)
(decorator expression: (decorator_call_expression function: (_) @path))
(decorator expression: (decorator_call_expression type_arguments: (_) @typeArguments))
(decorator expression: (decorator_call_expression arguments: (arguments (_) @arguments)))
(decorator expression: (parenthesized_expression expression: (_) @expression))
(abstract_class_declaration decorator: (_) @attributes)
(class decorator: (_) @attributes)
(class_declaration decorator: (_) @attributes)
(constructor_declaration decorator: (_) @attributes)
(constructor_signature decorator: (_) @attributes)
(export_assignment_default decorator: (_) @attributes)
(exported_declaration_default decorator: (_) @attributes)
(exported_declaration_plain decorator: (_) @attributes)
(optional_parameter decorator: (_) @attributes)
(public_field_definition_accessor decorator: (_) @attributes)
(public_field_definition_accessor_definite decorator: (_) @attributes)
(public_field_definition_plain decorator: (_) @attributes)
(required_parameter decorator: (_) @attributes)
(setter_parameter decorator: (_) @attributes)

; ── comment ────────────────────────────────────────────────────────────────────
(comment_block) @comment.block
(comment_line) @comment.line
(html_comment) @comment.html
((comment_block) @comment.block.doc (#match? @comment.block.doc "^/\\*\\*[^/]"))

; ── keyword / punctuation ──────────────────────────────────────────────────────
["function" "class" "interface" "type" "enum" "namespace" "let" "const" "var"] @keyword.declaration
["if" "else" "switch" "case" "default"] @keyword.conditional
["for" "while" "do"] @keyword.repeat
["return" "break" "continue"] @keyword.return
["import" "export" "from"] @keyword.import
["try" "catch" "finally" "throw"] @keyword.exception
["async" "static" "readonly" "abstract" "declare" "override"] @keyword.modifier
["public" "private" "protected"] @keyword.visibility
["typeof" "instanceof" "in" "of" "as" "new" "delete" "void"] @keyword.operator
(index_type_query "keyof" @type.keyword.operator)
(readonly_type "readonly" @type.keyword.operator)
(type_query "typeof" @type.keyword.operator)
["(" ")" "[" "]" "{" "}"] @punctuation.bracket
["," ";" ":" "." "?." "=>"] @punctuation.delimiter

; ── unclaimed (parser artefacts) ───────────────────────────────────────────────
