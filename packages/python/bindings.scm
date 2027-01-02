; bindings.scm — python: which python node is which vocabulary kind, and which slot is which member.
; How `semmetree tool bindings-inventory` reads a pattern: docs/glossary/packages-tools-src-inventory.md
; (`readBindings` for the captures, `derive` for the members a claim takes from its slots).

; ── file ───────────────────────────────────────────────────────────────────────
(module) @file

; ── declaration ────────────────────────────────────────────────────────────────
(function_definition) @declaration.function
(function_definition type_parameters: (type_params (_) @typeParameters))
(function_definition body: (suite_block (block statements: (_) @statements)))
(function_definition body: (suite_inline elements: (_) @statements))
(function_definition body: (_) @dropped)
(constructor_declaration body: (suite_block (block statements: (_) @statements)))
(constructor_declaration body: (suite_inline elements: (_) @statements))
(constructor_declaration body: (_) @dropped)
(constructor_declaration body: (suite_block (block . (simple_statements (simple_statements_elements . item: (expression_statement (string) @doc))))))
(function_definition body: (suite_block (block . (simple_statements (simple_statements_elements . item: (expression_statement (string) @doc))))))
(class_definition) @declaration.type.class
(class_definition superclasses: (argument_list (argument_list_elements item: [(expression) (list_splat) (parenthesized_list_splat)]* @extends item: [(keyword_argument) (dictionary_splat)]* @keywords)))
(class_definition type_parameters: (type_params (_) @typeParameters))
(class_definition body: (suite_block (block statements: (_) @members)))
(class_definition body: (suite_inline elements: (_) @members))
(class_definition body: (_) @dropped)
(class_definition body: (suite_block (block . (simple_statements (simple_statements_elements . item: (expression_statement (string) @doc))))))
((class_definition body: (suite_block (block (function_definition parameters: (parameters (parameters_elements . (identifier) @_self (_)* @parameters))) @declaration.member.method))) (#eq? @_self "self"))
(method_declaration) @declaration.function
(constructor_declaration) @declaration.function
(constructor_declaration name: _ @name)
((class_definition body: (suite_block (block (decorated_definition definition: (function_definition parameters: (parameters (parameters_elements . (identifier) @_self (_)* @parameters))) @declaration.member.method)))) (#eq? @_self "self"))
((decorated_definition_class_declaration (decorator_plain path: (identifier) @_fact) definition: (method_declaration parameters: (parameters (parameters_elements . (identifier) @_self .)) return_type: (_) @type) @declaration.member.accessor.getter) (#eq? @_fact "property") (#eq? @_self "self"))
((decorated_definition_class_declaration (decorator_plain path: (dotted_name qualifier: (dotted_name !qualifier name: (identifier) @_object) name: (identifier) @_fact)) definition: (method_declaration name: (identifier) @name parameters: (parameters (parameters_elements . (identifier) @_self . (_) @parameter .)) return_type: (_) @returnType) @declaration.member.accessor.setter) (#eq? @_object @name) (#eq? @_fact "setter") (#eq? @_self "self"))
((decorated_definition_class_declaration (decorator_plain path: (identifier) @_fact) definition: (method_declaration name: (identifier) @name parameters: (parameters) @parameters) @declaration.member.method.static.private_name) (#eq? @_fact "staticmethod") (#match? @name "^__(?<name>.*[^_]_?)$"))
((decorated_definition_class_declaration (decorator_plain path: (identifier) @_fact) definition: (method_declaration parameters: (parameters) @parameters) @declaration.member.method.static) (#eq? @_fact "staticmethod"))
((decorated_definition_class_declaration (decorator_plain path: (identifier) @_fact) definition: (method_declaration name: (identifier) @name parameters: (parameters (parameters_elements . (identifier) @_cls (_)* @parameters))) @declaration.member.method.class.private_name) (#eq? @_fact "classmethod") (#eq? @_cls "cls") (#match? @name "^__(?<name>.*[^_]_?)$"))
((decorated_definition_class_declaration (decorator_plain path: (identifier) @_fact) definition: (method_declaration parameters: (parameters (parameters_elements . (identifier) @_cls (_)* @parameters))) @declaration.member.method.class) (#eq? @_fact "classmethod") (#eq? @_cls "cls"))
((decorated_definition_class_declaration (decorator_plain path: (identifier) @_fact) definition: (method_declaration) @declaration.member.method.override) (#eq? @_fact "override"))
((decorated_definition_class_declaration (decorator_plain path: (dotted_name qualifier: (dotted_name !qualifier name: (identifier) @_module) name: (identifier) @_fact)) definition: (method_declaration) @declaration.member.method.override) (#eq? @_module "typing") (#eq? @_fact "override"))
((method_declaration name: (identifier) @_name) @declaration.member.constructor (#eq? @_name "__init__"))
((constructor_declaration parameters: (parameters (parameters_elements . (identifier) @_self (_)* @parameters))) @declaration.member.constructor (#eq? @_self "self"))
((method_declaration name: (identifier) @name parameters: (parameters (parameters_elements . (identifier) @_self (_)* @parameters))) @declaration.member.method.special (#match? @name "^__.*__$") (#eq? @_self "self"))
((method_declaration name: (identifier) @name parameters: (parameters) @parameters) @declaration.member.method.special (#eq? @name "__new__"))
((method_declaration name: (identifier) @name parameters: (parameters) @parameters) @declaration.member.method.special (#eq? @name "__init_subclass__"))
((method_declaration name: (identifier) @name parameters: (parameters) @parameters) @declaration.member.method.special (#eq? @name "__class_getitem__"))
((method_declaration name: (identifier) @name) @declaration.member.method.private_name (#match? @name "^__(?<name>.*[^_]_?)$"))
(decorated_definition decorators: (_) @attributes definition: (_) @element)
(typed_parameter) @declaration.parameter
(default_parameter value: (_)? @default) @declaration.parameter
(typed_default_parameter value: (_)? @default) @declaration.parameter
(type_param_type_var) @declaration.type_parameter
(type_param_type_var bound: (_) @bounds)
(type_param_type_var default: (_) @default)
(type_param_type_var_tuple) @declaration.type_parameter.variadic
(type_param_type_var_tuple default: (_) @default)
(type_param_param_spec) @declaration.type_parameter.parameters
(type_param_param_spec default: (_) @default)
(assignment_untyped left: (_) @name right: (_) @value) @declaration.variable
(assignment_typed left: (_) @name right: (_) @value) @declaration.variable
(assignment_uninitialized left: (_) @name) @declaration.variable
((assignment_untyped left: (identifier) @name) @declaration.constant (#match? @name "^[A-Z][A-Z_0-9]*$"))
((assignment_typed left: (identifier) @name) @declaration.constant (#match? @name "^[A-Z][A-Z_0-9]*$"))
((assignment_uninitialized left: (identifier) @name) @declaration.constant (#match? @name "^[A-Z][A-Z_0-9]*$"))
(type_alias_statement) @declaration.type.alias
(type_alias_statement type_parameters: (type_params (_) @typeParameters))

; ── statement ──────────────────────────────────────────────────────────────────
(block) @statement.block
(suite_inline) @statement.block
(suite_inline elements: (_) @statements)
(if_statement) @statement.if
(if_statement consequence: (suite_block (block statements: (_) @statements)))
(if_statement consequence: (suite_inline elements: (_) @statements))
(if_statement consequence: (_) @dropped)
(if_statement alternative: (elif_clause) @alternative)
(if_statement alternative: (else_clause body: (suite_block (block statements: (_) @alternative))))
(if_statement alternative: (else_clause body: (suite_inline elements: (_) @alternative)))
(if_statement alternative: (else_clause body: (_) @dropped))
(for_statement left: (_) @target right: (_) @iterable) @statement.loop.for_each
(for_statement body: (suite_block (block statements: (_) @statements)))
(for_statement body: (suite_inline elements: (_) @statements))
(for_statement body: (_) @dropped)
(for_statement alternative: (else_clause body: (suite_block (block statements: (_) @alternative))))
(for_statement alternative: (else_clause body: (suite_inline elements: (_) @alternative)))
(for_statement alternative: (else_clause body: (_) @dropped))
(while_statement) @statement.loop.while
(while_statement body: (suite_block (block statements: (_) @statements)))
(while_statement body: (suite_inline elements: (_) @statements))
(while_statement body: (_) @dropped)
(while_statement alternative: (else_clause body: (suite_block (block statements: (_) @alternative))))
(while_statement alternative: (else_clause body: (suite_inline elements: (_) @alternative)))
(while_statement alternative: (else_clause body: (_) @dropped))
(return_statement (_)? @expression) @statement.return
(try_statement (except_clause)* @handlers) @statement.try
(try_statement (else_clause body: (suite_block (block statements: (_) @alternative))))
(try_statement (else_clause body: (suite_inline elements: (_) @alternative)))
(try_statement (else_clause body: (_) @dropped))
(try_statement (finally_clause body: (suite_block (block statements: (_) @finalizer))))
(try_statement (finally_clause body: (suite_inline elements: (_) @finalizer)))
(try_statement (finally_clause body: (_) @dropped))
(try_statement body: (suite_block (block statements: (_) @statements)))
(try_statement body: (suite_inline elements: (_) @statements))
(try_statement body: (_) @dropped)
(raise_statement (_)? @expression) @statement.raise
(import_statement) @statement.import
(import_statement lazy: _ @lazy)
(import_from_statement) @statement.import.from
(import_from_statement lazy: _ @lazy)
(import_from_statement module: (dotted_name) @module)
(import_from_statement module: (relative_import module: (_) @module))
(import_from_statement module: (relative_import level: (import_prefix "." @level)))
(import_from_statement [(wildcard_import) (import_list) (parenthesized_import_list)] @names)
(match_statement subject: (_) @subject) @statement.match
(match_statement body: (match_block alternative: (_) @arms))
(with_statement) @statement.resource
(with_statement body: (suite_block (block statements: (_) @statements)))
(with_statement body: (suite_inline elements: (_) @statements))
(with_statement body: (_) @dropped)
(assert_statement) @statement.assert
(delete_statement) @statement.delete
(delete_statement (_) @targets)
(pass_statement) @statement.pass
(break_statement) @statement.break
(continue_statement) @statement.continue
(global_statement) @statement.global
(nonlocal_statement) @statement.nonlocal
(expression_statement (_) @element)
(expression_statement_tuple ",") @expression.collection.tuple.bare
(expression_statement_tuple item: (_) @elements)
(expression_statement_tuple "," @trailingComma .)
(future_import_statement) @statement.import.future
(future_import_statement [(import_list) (parenthesized_import_list)] @names)
(print_statement_plain) @statement.print
(print_statement_plain (print_arguments) @arguments)
(print_statement_plain (print_arguments "," @suppressNewline .))
(print_statement_chevron) @statement.print
(print_statement_chevron chevron: (chevron expression: (_) @destination))
(print_statement_chevron (print_chevron_arguments) @arguments)
(print_statement_chevron (print_chevron_arguments "," @suppressNewline .))
(exec_statement) @statement.exec

; ── clause ─────────────────────────────────────────────────────────────────────
(elif_clause) @statement.if
(elif_clause consequence: (suite_block (block statements: (_) @statements)))
(elif_clause consequence: (suite_inline elements: (_) @statements))
(elif_clause consequence: (_) @dropped)
(elif_clause alternative: (elif_clause) @alternative)
(elif_clause alternative: (else_clause body: (suite_block (block statements: (_) @alternative))))
(elif_clause alternative: (else_clause body: (suite_inline elements: (_) @alternative)))
(elif_clause alternative: (else_clause body: (_) @dropped))
(except_clause) @clause.except
(except_clause (except_clause_exception (except_clause_exception_named value: (_) @type)))
(except_clause (except_clause_exception (except_clause_exception_named alias: (_) @name)))
(except_clause (except_clause_exception (except_clause_exception_list) @type))
(except_clause body: (suite_block (block statements: (_) @statements)))
(except_clause body: (suite_inline elements: (_) @statements))
(except_clause body: (_) @dropped)
(case_clause) @clause.case.match
(case_clause guard: (if_clause condition: _ @guard))
(case_clause body: (suite_block (block statements: (_) @statements)))
(case_clause body: (suite_inline elements: (_) @statements))
(case_clause body: (_) @dropped)
(with_statement with_clause: (_) @resources)
(with_item) @element.resource
(with_item value: (as_pattern expression: (_) @value))
(with_item value: (as_pattern alias: (_) @target))
(for_in_clause left: (_) @target right: (_) @iterable) @clause.comprehension.for
(if_clause) @clause.comprehension.if
(aliased_import) @declaration.import.specifier
(aliased_import name: (_) @export)
(aliased_import alias: (_) @name)
(namespace_import_declaration) @declaration.import.namespace
(wildcard_import) @declaration.import.wildcard
(comprehension_clauses content: (_) @element)

; ── argument (pieces of a call that are not expressions) ───────────────────────
(keyword_argument) @argument.keyword
(keyword_argument name: (_) @parameter)

; ── element (pieces of a composite expression that are not expressions) ────────
(pair) @element.pair
(list_splat) @element.splat
(dictionary_splat) @element.splat.dictionary
(parenthesized_list_splat) @element.splat.parenthesized
(parenthesized_list_splat (_) @expression)

; ── expression ─────────────────────────────────────────────────────────────────
(call) @expression.call
(call function: (_) @callee)
(call function: (attribute) @callee) @expression.call.attribute
(binary_operator) @expression.binary
(binary_operator operator: "+") @expression.binary.arithmetic.add
(binary_operator operator: "-") @expression.binary.arithmetic.subtract
(binary_operator operator: "*") @expression.binary.arithmetic.multiply
(binary_operator operator: "/") @expression.binary.arithmetic.divide
(binary_operator operator: "%") @expression.binary.arithmetic.modulo
(binary_operator operator: "//") @expression.binary.arithmetic.floor_divide
(binary_operator operator: "**") @expression.binary.arithmetic.exponent
(binary_operator operator: "@") @expression.binary.matrix_multiply
(binary_operator operator: "&") @expression.binary.bitwise.and
(binary_operator operator: "|") @expression.binary.bitwise.or
(binary_operator operator: "^") @expression.binary.bitwise.xor
(binary_operator left: (_) @operand operator: "<<" right: (_) @count) @expression.binary.shift.left
(binary_operator left: (_) @operand operator: ">>" right: (_) @count) @expression.binary.shift.right
(boolean_operator) @expression.binary.logical
(boolean_operator operator: "and") @expression.binary.logical.and
(boolean_operator operator: "or") @expression.binary.logical.or
(comparison_operator) @expression.binary
(comparison_operator (comparison_operator_comparator) . (comparison_operator_comparator)) @expression.binary.comparison.chain
(comparison_operator . (_) . (comparison_operator_comparator operators: "==") .) @expression.binary.comparison.equal
(comparison_operator . (_) . (comparison_operator_comparator operators: "!=") .) @expression.binary.comparison.not_equal
(comparison_operator . (_) . (comparison_operator_comparator operators: "<>") .) @expression.binary.comparison.not_equal.legacy
(comparison_operator . (_) . (comparison_operator_comparator operators: "<") .) @expression.binary.comparison.less
(comparison_operator . (_) . (comparison_operator_comparator operators: ">") .) @expression.binary.comparison.greater
(comparison_operator . (_) . (comparison_operator_comparator operators: "<=") .) @expression.binary.comparison.less_equal
(comparison_operator . (_) . (comparison_operator_comparator operators: ">=") .) @expression.binary.comparison.greater_equal
(comparison_operator . (_) . (comparison_operator_comparator operators: "in") .) @expression.binary.membership.in
(comparison_operator . (_) . (comparison_operator_comparator operators: "not in") .) @expression.binary.membership.not_in
(comparison_operator . (_) . (comparison_operator_comparator operators: "is") .) @expression.binary.identity.is
(comparison_operator . (_) . (comparison_operator_comparator operators: "is not") .) @expression.binary.identity.is_not
(comparison_operator . (_) . (comparison_operator_comparator (_) @right) .)
(comparison_operator_comparator) @element.comparator
(comparison_operator_comparator operators: "==") @element.comparator.comparison.equal
(comparison_operator_comparator operators: "!=") @element.comparator.comparison.not_equal
(comparison_operator_comparator operators: "<>") @element.comparator.comparison.not_equal.legacy
(comparison_operator_comparator operators: "<") @element.comparator.comparison.less
(comparison_operator_comparator operators: ">") @element.comparator.comparison.greater
(comparison_operator_comparator operators: "<=") @element.comparator.comparison.less_equal
(comparison_operator_comparator operators: ">=") @element.comparator.comparison.greater_equal
(comparison_operator_comparator operators: "in") @element.comparator.membership.in
(comparison_operator_comparator operators: "not in") @element.comparator.membership.not_in
(comparison_operator_comparator operators: "is") @element.comparator.identity.is
(comparison_operator_comparator operators: "is not") @element.comparator.identity.is_not
(comparison_operator_comparator (_) @right)
(unary_operator) @expression.unary
(unary_operator operator: "-") @expression.unary.negation
(unary_operator operator: "+") @expression.unary.plus
(unary_operator operator: "~") @expression.unary.bitwise_not
(not_operator) @expression.unary.not
(augmented_assignment) @expression.assignment.augmented
(augmented_assignment operator: "+=") @expression.assignment.augmented.add
(augmented_assignment operator: "-=") @expression.assignment.augmented.subtract
(augmented_assignment operator: "*=") @expression.assignment.augmented.multiply
(augmented_assignment operator: "/=") @expression.assignment.augmented.divide
(augmented_assignment operator: "//=") @expression.assignment.augmented.floor_divide
(augmented_assignment operator: "%=") @expression.assignment.augmented.modulo
(augmented_assignment operator: "**=") @expression.assignment.augmented.exponent
(augmented_assignment operator: "@=") @expression.assignment.augmented.matrix_multiply
(augmented_assignment operator: "&=") @expression.assignment.augmented.bitwise_and
(augmented_assignment operator: "|=") @expression.assignment.augmented.bitwise_or
(augmented_assignment operator: "^=") @expression.assignment.augmented.bitwise_xor
(augmented_assignment operator: "<<=") @expression.assignment.augmented.shift_left
(augmented_assignment operator: ">>=") @expression.assignment.augmented.shift_right
(named_expression name: (_) @left value: (_) @right) @expression.assignment
(conditional_expression body: (_)? @consequence) @expression.conditional
(attribute attribute: (_) @property) @expression.attribute
((attribute attribute: (identifier) @property) @expression.attribute.privateName (#match? @property "^__(?<property>.*[^_]_?)$"))
(subscript value: (_) @object (subscripts) @index) @expression.subscript
(subscripts ",") @expression.collection.tuple.bare
(subscripts subscript: (_) @elements)
(subscripts "," @trailingComma .)
((subscripts (_) @element) (#set! reason "a subscript list with a comma reads as a tuple; one subscript without one reads as itself"))
(slice) @expression.slice
(lambda) @expression.lambda
(await (_)? @expression) @expression.await
(yield) @expression.yield
(yield (_) @expression)
(yield_from_clause (_) @expression) @expression.yield.delegate
(interpolation) @expression.interpolation
(format_expression) @expression.interpolation
(interpolation type_conversion: (_) @conversion)
(interpolation format_specifier: (_) @formatSpec)
(list_comprehension) @expression.comprehension.list
(set_comprehension) @expression.comprehension.set
(dictionary_comprehension) @expression.comprehension.dictionary
(generator_expression) @expression.comprehension.generator
(parenthesized_expression) @expression.parenthesized
(list (collection_elements)? @elements) @expression.collection.list
(tuple) @expression.collection.tuple
(expression_list) @expression.collection.tuple.bare
(expression_list item: (_) @elements)
(expression_list "," @trailingComma .)
(set (collection_elements) @elements) @expression.collection.set
(dictionary) @expression.collection.dictionary
(ellipsis) @literal.ellipsis
(format_specifier) @expression.interpolation.format
(type_conversion) @expression.interpolation.conversion

; ── pattern ────────────────────────────────────────────────────────────────────
(tuple_pattern) @pattern.expression.collection.tuple
(parenthesized_pattern) @pattern.expression.parenthesized
(pattern_list) @pattern.expression.collection.tuple.bare.PatternElements
(pattern_list item: (_) @elements)
(pattern_list "," @trailingComma .)
(case_pattern_list) @pattern.expression.collection.tuple.bare.CaseElements
(case_pattern_list item: (_) @elements)
(case_pattern_list "," @trailingComma .)
(list_pattern (patterns)? @elements) @pattern.expression.collection.list
(list_splat_pattern) @pattern.element.splat.Assignable
(list_splat_pattern target: (_) @pattern)
(dictionary_splat_pattern) @pattern.element.splat.dictionary
(dictionary_splat_pattern target: (_) @pattern)
(union_pattern) @pattern.expression.binary.logical.or
(union_pattern simple_pattern: (_) @patterns)
(dict_pattern) @pattern.expression.collection.dict
(key_value_pattern) @pattern.element.pair
(key_value_pattern key: (_) @key value: (_) @value)
(splat_pattern_list) @pattern.element.splat.Case
(splat_pattern_list name: (_) @pattern)
(splat_pattern_dictionary) @pattern.element.splat.dictionary.Case
(splat_pattern_dictionary name: (_) @pattern)
(class_pattern name: (_) @type) @pattern.expression.call.construct
(class_pattern arguments: (class_pattern_arguments item: (_) @arguments item: (case_pattern (keyword_pattern)) @fields))
(keyword_pattern value: (_) @pattern) @pattern.element.struct.field
(keyword_pattern name: (_) @member)
(wildcard_pattern) @pattern.wildcard
(complex_pattern) @pattern.expression.binary.arithmetic
(complex_pattern negative: _ @negative)
(complex_pattern operator: "+") @pattern.expression.binary.arithmetic.add
(complex_pattern operator: "-") @pattern.expression.binary.arithmetic.subtract
(case_tuple_pattern) @pattern.expression.collection.tuple
(case_parenthesized_pattern) @pattern.expression.parenthesized
(case_list_pattern) @pattern.expression.collection.list
(case_as_pattern) @pattern.declaration.variable
(case_as_pattern (case_pattern) @pattern)
(case_as_pattern (identifier) @name)

; ── type ───────────────────────────────────────────────────────────────────────
(type (_) @element)
((type (identifier) @_n) @type.primitive.string (#eq? @_n "str"))
((type (identifier) @_n) @type.primitive.boolean (#eq? @_n "bool"))
((type (identifier) @_n) @type.primitive.floating.float64 (#eq? @_n "float"))
((type (identifier) @_n) @type.primitive.integral (#eq? @_n "int"))
(generic_type) @type.expression.instantiation
(generic_type name: (_) @type)
(generic_type (type_parameter (_) @typeArguments))
((generic_type (identifier) @_n (type_parameter (types . (type) @type .))) @type.expression.instantiation.nullable (#eq? @_n "Optional"))
(union_type) @type.expression.binary.logical.or
(union_type (_) @types)
(constrained_type) @type.constrained
(member_type) @identifier.qualified.TypePath
(member_type base_type: (_) @qualifier)
(splat_type) @type.element.splat
(splat_type type: (_) @type)

; ── literal ────────────────────────────────────────────────────────────────────
(string [(interpolation) (string_content)]* @elements) @literal.string
(escape_sequence) @literal.string.escape
(escape_interpolation) @literal.string.escape
(string_fragment) @literal.string.text
(concatenated_string) @literal.string.concatenated
((string (string_start) @_p) @literal.string.interpolated.deferred.raw.multiline (#match? @_p "^[a-zA-Z]*[tT]") (#match? @_p "^[a-zA-Z]*[rR]") (#match? @_p "\"\"\"|'''"))
((string (string_start) @_p) @literal.string.interpolated.deferred.raw (#match? @_p "^[a-zA-Z]*[tT]") (#match? @_p "^[a-zA-Z]*[rR]"))
((string (string_start) @_p) @literal.string.interpolated.deferred.multiline (#match? @_p "^[a-zA-Z]*[tT]") (#match? @_p "\"\"\"|'''"))
((string (string_start) @_p) @literal.string.interpolated.deferred (#match? @_p "^[a-zA-Z]*[tT]"))
((string (string_start) @_p) @literal.string.interpolated.raw.multiline (#match? @_p "^[a-zA-Z]*[fF]") (#match? @_p "^[a-zA-Z]*[rR]") (#match? @_p "\"\"\"|'''"))
((string (string_start) @_p) @literal.string.bytes.raw.multiline (#match? @_p "^[a-zA-Z]*[bB]") (#match? @_p "^[a-zA-Z]*[rR]") (#match? @_p "\"\"\"|'''"))
((string (string_start) @_p) @literal.string.interpolated.raw (#match? @_p "^[a-zA-Z]*[fF]") (#match? @_p "^[a-zA-Z]*[rR]"))
((string (string_start) @_p) @literal.string.interpolated.multiline (#match? @_p "^[a-zA-Z]*[fF]") (#match? @_p "\"\"\"|'''"))
((string (string_start) @_p) @literal.string.bytes.raw (#match? @_p "^[a-zA-Z]*[bB]") (#match? @_p "^[a-zA-Z]*[rR]"))
((string (string_start) @_p) @literal.string.bytes.multiline (#match? @_p "^[a-zA-Z]*[bB]") (#match? @_p "\"\"\"|'''"))
((string (string_start) @_p) @literal.string.raw.multiline (#match? @_p "^[a-zA-Z]*[rR]") (#match? @_p "\"\"\"|'''"))
((string (string_start) @_p) @literal.string.interpolated (#match? @_p "^[a-zA-Z]*[fF]"))
((string (string_start) @_p) @literal.string.bytes (#match? @_p "^[a-zA-Z]*[bB]"))
((string (string_start) @_p) @literal.string.raw (#match? @_p "^[a-zA-Z]*[rR]"))
((string (string_start) @_p) @literal.string.unicode (#match? @_p "^[a-zA-Z]*[uU]"))
((string (string_start) @_p) @literal.string.multiline (#match? @_p "\"\"\"|'''"))
(integer_decimal_plain) @literal.number.integer
(integer_decimal_long) @literal.number.integer.big
(integer_decimal_imaginary) @literal.number.integer.imaginary
(integer_hex_plain) @literal.number.integer.hex
(integer_binary_plain) @literal.number.integer.binary
(integer_octal_plain) @literal.number.integer.octal
(integer_legacy_octal_plain) @literal.number.integer.octal
(integer_hex_long) @literal.number.integer.big.hex
(integer_binary_long) @literal.number.integer.big.binary
(integer_octal_long) @literal.number.integer.big.octal
(integer_legacy_octal_long) @literal.number.integer.big.octal
(float_point) @literal.number.float
(float_leading_point) @literal.number.float.leading_point
(float_scientific) @literal.number.float.scientific
(simple_pattern_negative) @literal.number.negative
((true) @literal.boolean.true (#set! value true))
((false) @literal.boolean.false (#set! value false))
(none) @literal.none

; ── identifier ─────────────────────────────────────────────────────────────────
(identifier) @identifier.simple
(dotted_name) @identifier.dotted.Path

; none: Python's modifiers are `async` and `lazy` (members) and decorators (attributes)

; ── attribute ──────────────────────────────────────────────────────────────────
(decorator_plain) @attribute
(decorator_plain path: (_) @path)
(decorator_call) @attribute
(decorator_call path: (_) @path)
(decorator_call arguments: (argument_list (_) @arguments))
(decorator_expression) @attribute
(decorator_expression expression: (_) @expression)

; ── comment ────────────────────────────────────────────────────────────────────
(comment) @comment.line

; ── keyword / punctuation ──────────────────────────────────────────────────────
["def" "class" "lambda"] @keyword.declaration
["if" "elif" "else" "match" "case"] @keyword.conditional
["for" "while"] @keyword.repeat
["return" "break" "continue" "pass"] @keyword.return
["import" "from" "as"] @keyword.import
["try" "except" "finally" "raise" "with"] @keyword.exception
["async" "await" "global" "nonlocal"] @keyword.modifier
["and" "or" "not" "in" "is"] @keyword.operator
["(" ")" "[" "]" "{" "}"] @punctuation.bracket
["," ":" "." ";"] @punctuation.delimiter

; ── unclaimed (parser artefacts) ───────────────────────────────────────────────
((line_continuation_newline) @unclaimed (#set! reason "layout token"))
((positional_separator) @unclaimed (#set! reason "parameter-list marker, not a parameter"))
((keyword_separator) @unclaimed (#set! reason "parameter-list marker, not a parameter"))
((string_start) @unclaimed (#set! reason "string delimiter, not content"))
((string_end) @unclaimed (#set! reason "string delimiter, not content"))
