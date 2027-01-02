; bindings.scm — go: which go node is which vocabulary kind, and which slot is which member.
; How `semmetree tool bindings-inventory` reads a pattern: docs/glossary/packages-tools-src-inventory.md
; (`readBindings` for the captures, `derive` for the members a claim takes from its slots).
; Names and nesting follow go/ast and the Go spec. Exported names are go's visibility: the compiler
; enforces that an identifier starting with an upper-case letter is visible outside its package.

; ── file ───────────────────────────────────────────────────────────────────────
(source_file) @file
(source_file package: (package_clause name: (_) @package))
(source_file statements: (source_file_statements item: (_) @statements))

; ── declaration: functions and methods ─────────────────────────────────────────
; A function without a body gives the signature of one that is implemented outside Go.
(function_declaration) @declaration.function
((function_declaration name: (identifier) @_n !body) @declaration.function.signature.public (#match? @_n "^[A-Z]"))
((function_declaration name: (identifier) @_n !body) @declaration.function.signature.private (#match? @_n "^[a-z_]"))
((function_declaration !body) @declaration.function.signature)
((function_declaration name: (identifier) @_n) @declaration.function.public (#match? @_n "^[A-Z]"))
((function_declaration name: (identifier) @_n) @declaration.function.private (#match? @_n "^[a-z_]"))
(function_declaration type_parameters: (_) @typeParameters)
(function_declaration parameters: (parameter_list (parameter_list_elements item: (_) @parameters)))
(function_declaration result: (_) @results)
(function_declaration result: (parameter_declaration) @results)
(function_declaration result: (parameter_list (parameter_list_elements item: (_) @results)))
(function_declaration body: (block (statement_list item: (_) @statements)))
(method_declaration) @declaration.member.method
((method_declaration name: (identifier) @_n !body) @declaration.member.method.signature.public (#match? @_n "^[A-Z]"))
((method_declaration name: (identifier) @_n !body) @declaration.member.method.signature.private (#match? @_n "^[a-z_]"))
((method_declaration !body) @declaration.member.method.signature)
((method_declaration name: (identifier) @_n) @declaration.member.method.public (#match? @_n "^[A-Z]"))
((method_declaration name: (identifier) @_n) @declaration.member.method.private (#match? @_n "^[a-z_]"))
(method_declaration receiver: (parameter_list (parameter_list_elements item: (_) @receiver)))
(method_declaration type_parameters: (_) @typeParameters)
(method_declaration parameters: (parameter_list (parameter_list_elements item: (_) @parameters)))
(method_declaration result: (_) @results)
(method_declaration result: (parameter_declaration) @results)
(method_declaration result: (parameter_list (parameter_list_elements item: (_) @results)))
(method_declaration body: (block (statement_list item: (_) @statements)))
(method_elem) @declaration.member.method.signature
((method_elem name: (identifier) @_n) @declaration.member.method.signature.public (#match? @_n "^[A-Z]"))
((method_elem name: (identifier) @_n) @declaration.member.method.signature.private (#match? @_n "^[a-z_]"))
(method_elem parameters: (parameter_list (parameter_list_elements item: (_) @parameters)))
(method_elem result: (_) @results)
(method_elem result: (parameter_declaration) @results)
(method_elem result: (parameter_list (parameter_list_elements item: (_) @results)))
(parameter_declaration) @declaration.parameter
(parameter_declaration type: (_) @type)
(variadic_parameter_declaration) @declaration.parameter.variadic
(variadic_parameter_declaration type: (_) @type)
(type_parameter_declaration) @declaration.type_parameter
(type_parameter_declaration type: (_) @bounds)

; ── declaration: variables, constants, types ───────────────────────────────────
(var_declaration) @declaration.variable
(var_declaration declarators: (var_spec) @declarators)
(var_declaration declarators: (var_spec_list (var_specs item: (_) @declarators)))
(var_spec) @declaration.variable
((var_spec name: (identifier) @_n) @declaration.variable.public (#match? @_n "^[A-Z]"))
((var_spec name: (identifier) @_n) @declaration.variable.private (#match? @_n "^[a-z_]"))
(var_spec values: (_) @values)
(var_spec values: (expression_list expression: (_) @values))
(short_var_declaration) @declaration.variable
(short_var_declaration names: (_) @names)
(short_var_declaration names: (identifier_list identifier: (_) @names))
(short_var_declaration values: (_) @values)
(short_var_declaration values: (expression_list expression: (_) @values))
(const_declaration) @declaration.constant
(const_declaration declarators: (const_spec) @declarators)
(const_declaration declarators: (const_spec_list (const_specs item: (_) @declarators)))
(const_spec) @declaration.constant
((const_spec name: (identifier) @_n) @declaration.constant.public (#match? @_n "^[A-Z]"))
((const_spec name: (identifier) @_n) @declaration.constant.private (#match? @_n "^[a-z_]"))
(const_spec type: (_) @type)
(const_spec values: (_) @values)
(const_spec values: (expression_list expression: (_) @values))
(type_declaration) @declaration.type.list
(type_declaration declarators: (type_spec) @declarators)
(type_declaration declarators: (type_alias) @declarators)
(type_declaration declarators: (type_spec_list (type_specs item: (_) @declarators)))
(type_spec value: (_) @value) @declaration.type.definition
((type_spec name: (identifier) @_n value: (_) @value) @declaration.type.definition.public (#match? @_n "^[A-Z]"))
((type_spec name: (identifier) @_n value: (_) @value) @declaration.type.definition.private (#match? @_n "^[a-z_]"))
(type_spec type_parameters: (_) @typeParameters)
(type_spec value: (struct_type field_declaration_list: (field_declaration_list (field_declarations item: (_)* @fields)?))) @declaration.type.definition.struct
((type_spec name: (identifier) @_n value: (struct_type field_declaration_list: (field_declaration_list (field_declarations item: (_)* @fields)?))) @declaration.type.definition.struct.public (#match? @_n "^[A-Z]"))
((type_spec name: (identifier) @_n value: (struct_type field_declaration_list: (field_declaration_list (field_declarations item: (_)* @fields)?))) @declaration.type.definition.struct.private (#match? @_n "^[a-z_]"))
(type_spec value: (interface_type (interface_elems item: (type_elem)* @extends item: (method_elem)* @members)?)) @declaration.type.definition.interface
((type_spec name: (identifier) @_n value: (interface_type (interface_elems item: (type_elem)* @extends item: (method_elem)* @members)?)) @declaration.type.definition.interface.public (#match? @_n "^[A-Z]"))
((type_spec name: (identifier) @_n value: (interface_type (interface_elems item: (type_elem)* @extends item: (method_elem)* @members)?)) @declaration.type.definition.interface.private (#match? @_n "^[a-z_]"))
(type_alias) @declaration.type.alias
((type_alias name: (identifier) @_n) @declaration.type.alias.public (#match? @_n "^[A-Z]"))
((type_alias name: (identifier) @_n) @declaration.type.alias.private (#match? @_n "^[a-z_]"))
(type_alias type_parameters: (_) @typeParameters)
(type_alias type: (_) @value)
(field_declaration_named) @declaration.member.field
((field_declaration_named name: (identifier) @_n) @declaration.member.field.public (#match? @_n "^[A-Z]"))
((field_declaration_named name: (identifier) @_n) @declaration.member.field.private (#match? @_n "^[a-z_]"))
(field_declaration_named type: (_) @type)
(field_declaration_embedded) @declaration.member.field.embedded
(field_declaration_embedded type: (_) @type)

; ── declaration: imports ───────────────────────────────────────────────────────
(import_spec) @declaration.import
(import_spec) @declaration.import.namespace
(import_spec path: (_) @module)
(import_spec name: (dot)) @declaration.import.wildcard

; ── clause ─────────────────────────────────────────────────────────────────────
(expression_case) @clause.case.switch
(expression_case labels: (_) @labels)
(expression_case labels: (expression_list expression: (_) @labels))
(expression_case statements: (_) @statements)
(expression_case statements: (statement_list item: (_) @statements))
(type_case) @clause.case.switch
(type_case type: (_) @labels)
(type_case statements: (_) @statements)
(type_case statements: (statement_list item: (_) @statements))
(default_case_label) @clause.case.label.default
(default_case) @clause.case.switch
(default_case labels: (_) @labels)
(default_case statements: (_) @statements)
(default_case statements: (statement_list item: (_) @statements))
(communication_case) @clause.case.select
(communication_case statements: (_) @statements)
(communication_case statements: (statement_list item: (_) @statements))
(default_communication_case) @clause.case.select
(default_communication_case statements: (_) @statements)
(default_communication_case statements: (statement_list item: (_) @statements))

; ── statement ──────────────────────────────────────────────────────────────────
(import_declaration) @statement.import
(import_declaration names: (import_spec) @names)
(import_declaration names: (import_spec_list (import_specs item: (_) @names)))
(block) @statement.block
(block statements: (_) @statements)
(block statements: (statement_list item: (_) @statements))
(expression_statement (_) @element)
(empty_statement) @statement.empty
(if_statement) @statement.if
(if_statement consequence: (block (statement_list item: (_) @statements)))
(if_statement alternative: (if_statement) @alternative)
(if_statement alternative: (block statements: (statement_list item: (_) @alternative)))
(for_statement_bare) @statement.loop
(for_statement_condition) @statement.loop.while
(for_statement_condition condition: (_) @condition)
(for_statement_clause) @statement.loop.counted
(for_statement_clause clause: (for_clause initializer: (_) @initializer))
(for_statement_clause clause: (for_clause condition: (_) @condition))
(for_statement_clause clause: (for_clause update: (_) @increment))
(for_statement_range) @statement.loop.for_each
(for_statement_range clause: (range_clause_bare iterable: (_) @iterable))
(for_statement_range clause: (range_clause_assign key: (_) @key))
(for_statement_range clause: (range_clause_assign value: (_) @value))
(for_statement_range clause: (range_clause_assign iterable: (_) @iterable))
(for_statement_range clause: (range_clause_define key: (_) @key))
(for_statement_range clause: (range_clause_define value: (_) @value))
(for_statement_range clause: (range_clause_define iterable: (_) @iterable))
(for_statement_range clause: (range_clause_define) @define)
(for_statement body: (block (statement_list item: (_) @statements)))
(expression_switch_statement) @statement.switch
(expression_switch_statement elements: (_) @cases)
(type_switch_statement) @statement.switch.type
(type_switch_statement name: (_) @name)
(type_switch_statement elements: (_) @cases)
(select_statement) @statement.select
(select_statement elements: (_) @cases)
(return_statement) @statement.return
(return_statement values: (_) @values)
(return_statement values: (expression_list expression: (_) @values))
(break_statement) @statement.break
(break_statement identifier: (_) @label)
(continue_statement) @statement.continue
(continue_statement identifier: (_) @label)
(goto_statement) @statement.goto
(goto_statement identifier: (_) @label)
(fallthrough_statement) @statement.fallthrough
(labeled_statement) @statement.labeled
(labeled_statement statement: (_) @body)
(empty_labeled_statement) @statement.labeled
(go_statement) @statement.go
(go_statement expression: (_) @call)
(defer_statement) @statement.defer
(defer_statement expression: (_) @call)
(send_statement) @statement.send
(inc_statement) @expression.update.increment
(inc_statement expression: (_) @argument)
(dec_statement) @expression.update.decrement
(dec_statement expression: (_) @argument)
(receive_statement_define) @declaration.variable
(receive_statement_define names: (_) @names)
(receive_statement_define names: (identifier_list identifier: (_) @names))
(receive_statement_define values: (_) @values)
(receive_statement_assign) @expression.assignment
(receive_statement_assign targets: (_) @targets)
(receive_statement_assign targets: (expression_list expression: (_) @targets))
(receive_statement_assign values: (_) @values)
(receive_statement_bare right: (_) @element)

; ── expression ─────────────────────────────────────────────────────────────────
(call_expression) @expression.call
(call_expression_call function: (_) @callee)
(call_expression_call function: (selector_expression)) @expression.call.member
(call_expression_call type_arguments: (_) @typeArguments)
(call_expression_call arguments: (argument_list (argument_list_elements item: (_) @arguments)))
(call_expression_allocation function: (_) @callee)
(call_expression_allocation arguments: (special_argument_list (special_argument_list_group type: (_) @arguments sizes: (_)* @arguments)))
((special_argument_list_group trailing_comma: _ @dropped) (#set! reason "a comma after the last argument is layout: go/ast holds the same call without it"))
(selector_expression) @expression.member
(selector_expression operand: (_) @object)
(selector_expression field: (_) @property)
(index_expression) @expression.subscript
(index_expression operand: (_) @object)
(slice_expression) @expression.slice
(slice_expression operand: (_) @object)
(slice_expression end: (_) @stop)
(parenthesized_expression) @expression.parenthesized
(func_literal) @expression.function
(func_literal parameters: (parameter_list (parameter_list_elements item: (_) @parameters)))
(func_literal result: (_) @results)
(func_literal result: (parameter_declaration) @results)
(func_literal result: (parameter_list (parameter_list_elements item: (_) @results)))
(func_literal body: (block (statement_list item: (_) @statements)))
(type_assertion_expression) @expression.cast.assertion
(type_assertion_expression operand: (_) @expression)
(type_conversion_expression) @expression.cast.conversion
(type_conversion_expression operand: (_) @expression)
((type_conversion_expression trailing_comma: _ @dropped) (#set! reason "a comma after the operand is layout: go/ast holds the same conversion without it"))
(type_instantiation_expression) @expression.instantiation
(type_instantiation_expression type: (_) @function)
(type_instantiation_expression type_arguments: (_) @typeArguments)
(type_instantiation_expression type_arguments: (types item: (_) @typeArguments))
(variadic_argument) @element.spread
(keyed_element) @element.pair
(literal_element (_) @element)
(elided_literal_value) @expression.collection.elided
(elided_literal_value (literal_value_elements item: (_) @elements))
(composite_literal) @expression.composite
(composite_literal type: (map_type) body: (literal_value (literal_value_elements item: (_)* @elements)?)) @expression.collection.map
(composite_literal type: (slice_type) body: (literal_value (literal_value_elements item: (_)* @elements)?)) @expression.collection.list
(composite_literal type: (array_type) body: (literal_value (literal_value_elements item: (_)* @elements)?)) @expression.collection.list
(composite_literal type: (implicit_length_array_type) body: (literal_value (literal_value_elements item: (_)* @elements)?)) @expression.collection.list
(composite_literal type: (identifier) body: (literal_value (literal_value_elements item: (_)* @fields)?)) @expression.collection.struct
(composite_literal type: (qualified_type) body: (literal_value (literal_value_elements item: (_)* @fields)?)) @expression.collection.struct
(composite_literal type: (generic_type) body: (literal_value (literal_value_elements item: (_)* @fields)?)) @expression.collection.struct
(composite_literal type: (struct_type) body: (literal_value (literal_value_elements item: (_)* @fields)?)) @expression.collection.struct
(binary_expression) @expression.binary
(binary_expression operator: "+") @expression.binary.arithmetic.add
(binary_expression operator: "-") @expression.binary.arithmetic.subtract
(binary_expression operator: "*") @expression.binary.arithmetic.multiply
(binary_expression operator: "/") @expression.binary.arithmetic.divide
(binary_expression operator: "%") @expression.binary.arithmetic.modulo
(binary_expression operator: "==") @expression.binary.comparison.equal
(binary_expression operator: "!=") @expression.binary.comparison.not_equal
(binary_expression operator: "<") @expression.binary.comparison.less
(binary_expression operator: ">") @expression.binary.comparison.greater
(binary_expression operator: "<=") @expression.binary.comparison.less_equal
(binary_expression operator: ">=") @expression.binary.comparison.greater_equal
(binary_expression operator: "&") @expression.binary.bitwise.and
(binary_expression operator: "&^") @expression.binary.bitwise.and_not
(binary_expression operator: "|") @expression.binary.bitwise.or
(binary_expression operator: "^") @expression.binary.bitwise.xor
(binary_expression left: (_) @operand operator: "<<" right: (_) @count) @expression.binary.shift.left
(binary_expression left: (_) @operand operator: ">>" right: (_) @count) @expression.binary.shift.right
(binary_expression operator: "&&") @expression.binary.logical.and
(binary_expression operator: "||") @expression.binary.logical.or
(unary_expression) @expression.unary
(unary_expression operand: (_) @argument)
(unary_expression operator: "-") @expression.unary.negation
(unary_expression operator: "+") @expression.unary.plus
(unary_expression operator: "!") @expression.unary.not
(unary_expression operator: "^") @expression.unary.bitwise_not
(unary_expression operator: "*") @expression.unary.deref
(unary_expression operator: "&") @expression.reference
(unary_expression operator: "<-") @expression.unary.receive
(assignment_statement_plain) @expression.assignment
(assignment_statement_plain targets: (_) @targets)
(assignment_statement_plain targets: (expression_list expression: (_) @targets))
(assignment_statement_plain values: (_) @values)
(assignment_statement_plain values: (expression_list expression: (_) @values))
(assignment_statement_compound operator: "+=") @expression.assignment.compound.add
(assignment_statement_compound operator: "-=") @expression.assignment.compound.subtract
(assignment_statement_compound operator: "*=") @expression.assignment.compound.multiply
(assignment_statement_compound operator: "/=") @expression.assignment.compound.divide
(assignment_statement_compound operator: "%=") @expression.assignment.compound.modulo
(assignment_statement_compound operator: "&=") @expression.assignment.compound.bitwise_and
(assignment_statement_compound operator: "&^=") @expression.assignment.compound.bitwise_and_not
(assignment_statement_compound operator: "|=") @expression.assignment.compound.bitwise_or
(assignment_statement_compound operator: "^=") @expression.assignment.compound.bitwise_xor
(assignment_statement_compound operator: "<<=") @expression.assignment.compound.shift_left
(assignment_statement_compound operator: ">>=") @expression.assignment.compound.shift_right

; ── pattern ────────────────────────────────────────────────────────────────────
(blank_identifier) @pattern.wildcard

; ── type ───────────────────────────────────────────────────────────────────────
(pointer_type) @type.expression.reference
(array_type) @type.expression.collection.list.sized
(slice_type) @type.expression.collection.list
(implicit_length_array_type) @type.expression.collection.list.sized
(map_type) @type.expression.collection.map
(channel_type_bidirectional) @type.channel
(channel_type_send_only) @type.channel.send_only
(channel_type_receive_only) @type.channel.receive_only
(function_type) @type.expression.function
(function_type parameters: (parameter_list (parameter_list_elements item: (_) @parameters)))
(function_type result: (_) @results)
(function_type result: (parameter_declaration) @results)
(function_type result: (parameter_list (parameter_list_elements item: (_) @results)))
(generic_type) @type.expression.instantiation
(struct_type) @type.expression.collection.object
(struct_type field_declaration_list: (_) @members)
(struct_type field_declaration_list: (field_declaration_list (field_declarations item: (_) @members)))
(interface_type) @type.declaration.interface
(interface_type (interface_elems item: (type_elem)* @extends item: (method_elem)* @members))
(parenthesized_type) @type.expression.parenthesized
; `byte`, `complex64`, `complex128`, `any`, `error` and `comparable` stay identifiers: an alias, or a type with no path of its own
(primitive_type) @type.primitive
((primitive_type) @type.primitive.boolean (#eq? @type.primitive.boolean "bool"))
((primitive_type) @type.primitive.string (#eq? @type.primitive.string "string"))
((primitive_type) @type.primitive.character (#eq? @type.primitive.character "rune"))
((primitive_type) @type.primitive.integral (#eq? @type.primitive.integral "int"))
((primitive_type) @type.primitive.integral.int8 (#eq? @type.primitive.integral.int8 "int8"))
((primitive_type) @type.primitive.integral.int16 (#eq? @type.primitive.integral.int16 "int16"))
((primitive_type) @type.primitive.integral.int32 (#eq? @type.primitive.integral.int32 "int32"))
((primitive_type) @type.primitive.integral.int64 (#eq? @type.primitive.integral.int64 "int64"))
((primitive_type) @type.primitive.integral.unsigned (#eq? @type.primitive.integral.unsigned "uint"))
((primitive_type) @type.primitive.integral.int8.unsigned (#eq? @type.primitive.integral.int8.unsigned "uint8"))
((primitive_type) @type.primitive.integral.int16.unsigned (#eq? @type.primitive.integral.int16.unsigned "uint16"))
((primitive_type) @type.primitive.integral.int32.unsigned (#eq? @type.primitive.integral.int32.unsigned "uint32"))
((primitive_type) @type.primitive.integral.int64.unsigned (#eq? @type.primitive.integral.int64.unsigned "uint64"))
((primitive_type) @type.primitive.integral.size.unsigned (#eq? @type.primitive.integral.size.unsigned "uintptr"))
((primitive_type) @type.primitive.floating.float32 (#eq? @type.primitive.floating.float32 "float32"))
((primitive_type) @type.primitive.floating.float64 (#eq? @type.primitive.floating.float64 "float64"))
(negated_type) @type.expression.unary.underlying
(type_elem_union) @type.expression.binary.logical.or
(type_elem_union type: (_) @types)

; ── literal ────────────────────────────────────────────────────────────────────
; a Go constant is exact, whatever a float64 can hold, so a float that a number can't spell stays a node
(int_literal_decimal) @literal.number.integer
(int_literal_binary) @literal.number.integer.binary
(int_literal_octal) @literal.number.integer.octal
(int_literal_hex) @literal.number.integer.hex
((float_literal_point) @literal.number.float (#set! value exact))
((float_literal_leading_point) @literal.number.float.leading_point (#set! value exact))
((float_literal_scientific) @literal.number.float.scientific (#set! value exact))
((float_literal_hex) @literal.number.float.hex (#set! value exact))
(imaginary_literal_decimal) @literal.number.integer.imaginary
(imaginary_literal_binary) @literal.number.integer.imaginary.binary
(imaginary_literal_octal) @literal.number.integer.imaginary.octal
(imaginary_literal_hex) @literal.number.integer.imaginary.hex
((imaginary_literal_float_point) @literal.number.float (#set! value exact))
(imaginary_literal_float_point "i" @imaginary)
((imaginary_literal_float_leading_point) @literal.number.float.leading_point (#set! value exact))
(imaginary_literal_float_leading_point "i" @imaginary)
((imaginary_literal_float_scientific) @literal.number.float.scientific (#set! value exact))
(imaginary_literal_float_scientific "i" @imaginary)
((imaginary_literal_float_hex) @literal.number.float.hex (#set! value exact))
(imaginary_literal_float_hex "i" @imaginary)
(rune_literal) @literal.character
((rune_literal_escaped) @literal.character (#set! part "literal.string.escape"))
(interpreted_string_literal) @literal.string
(raw_string_literal) @literal.string.raw
(escape_sequence) @literal.string.escape
(interpreted_string_literal_content) @literal.string.text
(raw_string_literal_content) @literal.string.text
((true) @literal.boolean.true (#set! value true))
((false) @literal.boolean.false (#set! value false))
(nil) @literal.null

; ── identifier ─────────────────────────────────────────────────────────────────
(identifier) @identifier.simple
(iota) @identifier.simple
(qualified_type) @identifier.qualified
(qualified_type package: (_) @qualifier)

; ── comment ────────────────────────────────────────────────────────────────────
(comment_line) @comment.line
(comment_block) @comment.block
