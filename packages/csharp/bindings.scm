; bindings.scm — csharp: which csharp node is which vocabulary kind, and which slot is which member.
; How `semmetree tool bindings-inventory` reads a pattern: docs/glossary/packages-tools-src-inventory.md
; (`readBindings` for the captures, `derive` for the members a claim takes from its slots).
; Names and nesting follow Roslyn's syntax nodes and the C# standard.

; ── file ──────────────────────────────────────────────────────────────────────────
(compilation_unit) @file
(compilation_unit shebang_directive: (_) @shebang)
(compilation_unit top_level_items: (_) @statements)
(global_statement (statement) @element)

; A body gives its members to the type that holds it.
(declaration_list declarations: (_) @element)
(declaration_list_body_with_body body: (_) @element)
((declaration_list_body_with_body terminator: _ @dropped) (#set! reason "a semicolon after a body is layout: it ends nothing"))

; ── declaration: types ────────────────────────────────────────────────────────────
(class_declaration) @declaration.type.class
((class_declaration (modifiers "public")) @declaration.type.class.public)
((class_declaration (modifiers "internal")) @declaration.type.class.public.internal)
((class_declaration (modifiers "protected" "internal")) @declaration.type.class.protected.internal)
((class_declaration (modifiers "internal" "protected")) @declaration.type.class.protected.internal)
((class_declaration (modifiers "protected")) @declaration.type.class.protected)
((class_declaration (modifiers "private" "protected")) @declaration.type.class.private.protected)
((class_declaration (modifiers "protected" "private")) @declaration.type.class.private.protected)
((class_declaration (modifiers "file")) @declaration.type.class.private.file)
((class_declaration (modifiers "private")) @declaration.type.class.private)
(class_declaration attribute_lists: (_) @attributes)
(class_declaration type_parameters: (type_parameter_list type_parameter: (_) @typeParameters))
(class_declaration parameters: (parameter_list element: (_) @parameters))
(class_declaration base_list: (base_list_class extends: (primary_constructor_base_type type: (_) @extends)))
(class_declaration base_list: (base_list_class extends: (primary_constructor_base_type argument_list: (argument_list argument: (_) @arguments))))
(class_declaration base_list: (base_list_class extends: [(identifier) (generic_name) (qualified_name) (alias_qualified_name) (predefined_type)] @extends))
(class_declaration base_list: (base_list_class implements: (_) @implements))
(class_declaration base_list: (base_list_interfaces implements: (_) @implements))
(class_declaration (type_parameter_constraints_clause) @bounds)
(class_declaration declaration_list_body: (_) @members)
((class_declaration declaration_list_body: (declaration_list_body_without_body) @dropped) (#set! reason "Roslyn holds a body written `;` as no members"))
(class_declaration (modifiers "abstract" @abstract))
(class_declaration (modifiers "sealed" @final))
(class_declaration (modifiers "static" @static))
(class_declaration (modifiers "new" @hiding))
(class_declaration (modifiers "partial" @partial))
(class_declaration (modifiers "unsafe" @unsafe))
(record_declaration_class) @declaration.type.class.record
((record_declaration_class (modifiers "public")) @declaration.type.class.record.public)
((record_declaration_class (modifiers "internal")) @declaration.type.class.record.public.internal)
((record_declaration_class (modifiers "protected" "internal")) @declaration.type.class.record.protected.internal)
((record_declaration_class (modifiers "internal" "protected")) @declaration.type.class.record.protected.internal)
((record_declaration_class (modifiers "protected")) @declaration.type.class.record.protected)
((record_declaration_class (modifiers "private" "protected")) @declaration.type.class.record.private.protected)
((record_declaration_class (modifiers "protected" "private")) @declaration.type.class.record.private.protected)
((record_declaration_class (modifiers "file")) @declaration.type.class.record.private.file)
((record_declaration_class (modifiers "private")) @declaration.type.class.record.private)
(record_declaration_class attribute_lists: (_) @attributes)
(record_declaration_class type_parameters: (type_parameter_list type_parameter: (_) @typeParameters))
(record_declaration_class parameters: (parameter_list element: (_) @parameters))
(record_declaration_class base_list: (base_list_class extends: (primary_constructor_base_type type: (_) @extends)))
(record_declaration_class base_list: (base_list_class extends: (primary_constructor_base_type argument_list: (argument_list argument: (_) @arguments))))
(record_declaration_class base_list: (base_list_class extends: [(identifier) (generic_name) (qualified_name) (alias_qualified_name) (predefined_type)] @extends))
(record_declaration_class base_list: (base_list_class implements: (_) @implements))
(record_declaration_class base_list: (base_list_interfaces implements: (_) @implements))
((record_declaration_class class: "class" @dropped) (#set! reason "a record is a class whether or not it says so"))
(record_declaration_class (type_parameter_constraints_clause) @bounds)
(record_declaration_class declaration_list_body: (_) @members)
((record_declaration_class declaration_list_body: (declaration_list_body_without_body) @dropped) (#set! reason "Roslyn holds a body written `;` as no members"))
(record_declaration_class (modifiers "abstract" @abstract))
(record_declaration_class (modifiers "sealed" @final))
(record_declaration_class (modifiers "new" @hiding))
(record_declaration_class (modifiers "partial" @partial))
(record_declaration_class (modifiers "unsafe" @unsafe))
((record_declaration_struct) @declaration.type.struct.record)
((record_declaration_struct (modifiers "public")) @declaration.type.struct.record.public)
((record_declaration_struct (modifiers "internal")) @declaration.type.struct.record.public.internal)
((record_declaration_struct (modifiers "protected" "internal")) @declaration.type.struct.record.protected.internal)
((record_declaration_struct (modifiers "internal" "protected")) @declaration.type.struct.record.protected.internal)
((record_declaration_struct (modifiers "protected")) @declaration.type.struct.record.protected)
((record_declaration_struct (modifiers "private" "protected")) @declaration.type.struct.record.private.protected)
((record_declaration_struct (modifiers "protected" "private")) @declaration.type.struct.record.private.protected)
((record_declaration_struct (modifiers "file")) @declaration.type.struct.record.private.file)
((record_declaration_struct (modifiers "private")) @declaration.type.struct.record.private)
(record_declaration_struct attribute_lists: (_) @attributes)
(record_declaration_struct type_parameters: (type_parameter_list type_parameter: (_) @typeParameters))
(record_declaration_struct parameters: (parameter_list element: (_) @parameters))
(record_declaration_struct interface_base: (interface_base types: (_) @implements))
(record_declaration_struct (type_parameter_constraints_clause) @bounds)
(record_declaration_struct declaration_list_body: (_) @members)
((record_declaration_struct declaration_list_body: (declaration_list_body_without_body) @dropped) (#set! reason "Roslyn holds a body written `;` as no members"))
(record_declaration_struct (modifiers "readonly" @readonly))
(record_declaration_struct (modifiers "new" @hiding))
(record_declaration_struct (modifiers "partial" @partial))
(record_declaration_struct (modifiers "unsafe" @unsafe))
(struct_declaration) @declaration.type.struct
((struct_declaration (modifiers "public")) @declaration.type.struct.public)
((struct_declaration (modifiers "internal")) @declaration.type.struct.public.internal)
((struct_declaration (modifiers "protected" "internal")) @declaration.type.struct.protected.internal)
((struct_declaration (modifiers "internal" "protected")) @declaration.type.struct.protected.internal)
((struct_declaration (modifiers "protected")) @declaration.type.struct.protected)
((struct_declaration (modifiers "private" "protected")) @declaration.type.struct.private.protected)
((struct_declaration (modifiers "protected" "private")) @declaration.type.struct.private.protected)
((struct_declaration (modifiers "file")) @declaration.type.struct.private.file)
((struct_declaration (modifiers "private")) @declaration.type.struct.private)
(struct_declaration attribute_lists: (_) @attributes)
(struct_declaration type_parameters: (type_parameter_list type_parameter: (_) @typeParameters))
(struct_declaration parameters: (parameter_list element: (_) @parameters))
(struct_declaration interface_base: (interface_base types: (_) @implements))
(struct_declaration ref: "ref" @byRefLike)
(struct_declaration (type_parameter_constraints_clause) @bounds)
(struct_declaration declaration_list_body: (_) @members)
((struct_declaration declaration_list_body: (declaration_list_body_without_body) @dropped) (#set! reason "Roslyn holds a body written `;` as no members"))
(struct_declaration (modifiers "readonly" @readonly))
(struct_declaration (modifiers "new" @hiding))
(struct_declaration (modifiers "partial" @partial))
(struct_declaration (modifiers "unsafe" @unsafe))
(interface_declaration) @declaration.type.interface
((interface_declaration (modifiers "public")) @declaration.type.interface.public)
((interface_declaration (modifiers "internal")) @declaration.type.interface.public.internal)
((interface_declaration (modifiers "protected" "internal")) @declaration.type.interface.protected.internal)
((interface_declaration (modifiers "internal" "protected")) @declaration.type.interface.protected.internal)
((interface_declaration (modifiers "protected")) @declaration.type.interface.protected)
((interface_declaration (modifiers "private" "protected")) @declaration.type.interface.private.protected)
((interface_declaration (modifiers "protected" "private")) @declaration.type.interface.private.protected)
((interface_declaration (modifiers "file")) @declaration.type.interface.private.file)
((interface_declaration (modifiers "private")) @declaration.type.interface.private)
(interface_declaration attribute_lists: (_) @attributes)
(interface_declaration type_parameters: (type_parameter_list type_parameter: (_) @typeParameters))
(interface_declaration interface_base: (interface_base types: (_) @extends))
(interface_declaration (type_parameter_constraints_clause) @bounds)
(interface_declaration declaration_list_body: (_) @members)
((interface_declaration declaration_list_body: (declaration_list_body_without_body) @dropped) (#set! reason "Roslyn holds a body written `;` as no members"))
(interface_declaration (modifiers "new" @hiding))
(interface_declaration (modifiers "partial" @partial))
(interface_declaration (modifiers "unsafe" @unsafe))
(enum_declaration_with_body) @declaration.type.enum
((enum_declaration_with_body (modifiers "public")) @declaration.type.enum.public)
((enum_declaration_with_body (modifiers "internal")) @declaration.type.enum.public.internal)
((enum_declaration_with_body (modifiers "protected" "internal")) @declaration.type.enum.protected.internal)
((enum_declaration_with_body (modifiers "internal" "protected")) @declaration.type.enum.protected.internal)
((enum_declaration_with_body (modifiers "protected")) @declaration.type.enum.protected)
((enum_declaration_with_body (modifiers "private" "protected")) @declaration.type.enum.private.protected)
((enum_declaration_with_body (modifiers "protected" "private")) @declaration.type.enum.private.protected)
((enum_declaration_with_body (modifiers "file")) @declaration.type.enum.private.file)
((enum_declaration_with_body (modifiers "private")) @declaration.type.enum.private)
((enum_declaration_with_body terminator: _ @dropped) (#set! reason "a semicolon after a body is layout: it ends nothing"))
(enum_declaration_with_body attribute_lists: (_) @attributes)
(enum_declaration_with_body enum_base: (enum_base type: (_) @underlyingType))
(enum_declaration_with_body body: (enum_member_declaration_list elements: (enum_member_declaration_list_elements item: (_) @members)))
(enum_declaration_with_body (modifiers "new" @hiding))
(enum_declaration_without_body) @declaration.type.enum
((enum_declaration_without_body (modifiers "public")) @declaration.type.enum.public)
((enum_declaration_without_body (modifiers "internal")) @declaration.type.enum.public.internal)
((enum_declaration_without_body (modifiers "protected" "internal")) @declaration.type.enum.protected.internal)
((enum_declaration_without_body (modifiers "internal" "protected")) @declaration.type.enum.protected.internal)
((enum_declaration_without_body (modifiers "protected")) @declaration.type.enum.protected)
((enum_declaration_without_body (modifiers "private" "protected")) @declaration.type.enum.private.protected)
((enum_declaration_without_body (modifiers "protected" "private")) @declaration.type.enum.private.protected)
((enum_declaration_without_body (modifiers "file")) @declaration.type.enum.private.file)
((enum_declaration_without_body (modifiers "private")) @declaration.type.enum.private)
((enum_declaration_without_body) (#set! empty members))
(enum_declaration_without_body attribute_lists: (_) @attributes)
(enum_declaration_without_body enum_base: (enum_base type: (_) @underlyingType))
(enum_declaration_without_body (modifiers "new" @hiding))
(enum_member_declaration) @declaration.member.enum_member
(enum_member_declaration attribute_lists: (_) @attributes)
(delegate_declaration) @declaration.type.delegate
((delegate_declaration (modifiers "public")) @declaration.type.delegate.public)
((delegate_declaration (modifiers "internal")) @declaration.type.delegate.public.internal)
((delegate_declaration (modifiers "protected" "internal")) @declaration.type.delegate.protected.internal)
((delegate_declaration (modifiers "internal" "protected")) @declaration.type.delegate.protected.internal)
((delegate_declaration (modifiers "protected")) @declaration.type.delegate.protected)
((delegate_declaration (modifiers "private" "protected")) @declaration.type.delegate.private.protected)
((delegate_declaration (modifiers "protected" "private")) @declaration.type.delegate.private.protected)
((delegate_declaration (modifiers "file")) @declaration.type.delegate.private.file)
((delegate_declaration (modifiers "private")) @declaration.type.delegate.private)
(delegate_declaration attribute_lists: (_) @attributes)
(delegate_declaration type: (_) @returnType)
(delegate_declaration type_parameters: (type_parameter_list type_parameter: (_) @typeParameters))
(delegate_declaration parameters: (parameter_list element: (_) @parameters))
(delegate_declaration (type_parameter_constraints_clause) @bounds)
(delegate_declaration (modifiers "new" @hiding))
(delegate_declaration (modifiers "unsafe" @unsafe))

; ── declaration: methods, constructors and operators ──────────────────────────────
; A method without a body is a signature, an extern one included: its body stands elsewhere.
((method_declaration body: (_)) @declaration.member.method)
((method_declaration (modifiers "public") body: (_)) @declaration.member.method.public)
((method_declaration (modifiers "internal") body: (_)) @declaration.member.method.public.internal)
((method_declaration (modifiers "protected" "internal") body: (_)) @declaration.member.method.protected.internal)
((method_declaration (modifiers "internal" "protected") body: (_)) @declaration.member.method.protected.internal)
((method_declaration (modifiers "protected") body: (_)) @declaration.member.method.protected)
((method_declaration (modifiers "private" "protected") body: (_)) @declaration.member.method.private.protected)
((method_declaration (modifiers "protected" "private") body: (_)) @declaration.member.method.private.protected)
((method_declaration (modifiers "private") body: (_)) @declaration.member.method.private)
((method_declaration (modifiers "static") body: (_)) @declaration.member.method.static)
((method_declaration (modifiers "static" "public") body: (_)) @declaration.member.method.static.public)
((method_declaration (modifiers "static" "internal") body: (_)) @declaration.member.method.static.public.internal)
((method_declaration (modifiers "static" "protected" "internal") body: (_)) @declaration.member.method.static.protected.internal)
((method_declaration (modifiers "static" "internal" "protected") body: (_)) @declaration.member.method.static.protected.internal)
((method_declaration (modifiers "static" "protected") body: (_)) @declaration.member.method.static.protected)
((method_declaration (modifiers "static" "private" "protected") body: (_)) @declaration.member.method.static.private.protected)
((method_declaration (modifiers "static" "protected" "private") body: (_)) @declaration.member.method.static.private.protected)
((method_declaration (modifiers "static" "private") body: (_)) @declaration.member.method.static.private)
((method_declaration !body) @declaration.member.method.signature)
((method_declaration (modifiers "public") !body) @declaration.member.method.signature.public)
((method_declaration (modifiers "internal") !body) @declaration.member.method.signature.public.internal)
((method_declaration (modifiers "protected" "internal") !body) @declaration.member.method.signature.protected.internal)
((method_declaration (modifiers "internal" "protected") !body) @declaration.member.method.signature.protected.internal)
((method_declaration (modifiers "protected") !body) @declaration.member.method.signature.protected)
((method_declaration (modifiers "private" "protected") !body) @declaration.member.method.signature.private.protected)
((method_declaration (modifiers "protected" "private") !body) @declaration.member.method.signature.private.protected)
((method_declaration (modifiers "private") !body) @declaration.member.method.signature.private)
((method_declaration (modifiers "abstract") !body) @declaration.member.method.signature.abstract)
((method_declaration (modifiers "abstract" "public") !body) @declaration.member.method.signature.abstract.public)
((method_declaration (modifiers "abstract" "internal") !body) @declaration.member.method.signature.abstract.public.internal)
((method_declaration (modifiers "abstract" "protected" "internal") !body) @declaration.member.method.signature.abstract.protected.internal)
((method_declaration (modifiers "abstract" "internal" "protected") !body) @declaration.member.method.signature.abstract.protected.internal)
((method_declaration (modifiers "abstract" "protected") !body) @declaration.member.method.signature.abstract.protected)
((method_declaration (modifiers "abstract" "private" "protected") !body) @declaration.member.method.signature.abstract.private.protected)
((method_declaration (modifiers "abstract" "protected" "private") !body) @declaration.member.method.signature.abstract.private.protected)
((method_declaration (modifiers "abstract" "private") !body) @declaration.member.method.signature.abstract.private)
((method_declaration (modifiers "static") !body) @declaration.member.method.signature.static)
((method_declaration (modifiers "static" "public") !body) @declaration.member.method.signature.static.public)
((method_declaration (modifiers "static" "internal") !body) @declaration.member.method.signature.static.public.internal)
((method_declaration (modifiers "static" "protected" "internal") !body) @declaration.member.method.signature.static.protected.internal)
((method_declaration (modifiers "static" "internal" "protected") !body) @declaration.member.method.signature.static.protected.internal)
((method_declaration (modifiers "static" "protected") !body) @declaration.member.method.signature.static.protected)
((method_declaration (modifiers "static" "private" "protected") !body) @declaration.member.method.signature.static.private.protected)
((method_declaration (modifiers "static" "protected" "private") !body) @declaration.member.method.signature.static.private.protected)
((method_declaration (modifiers "static" "private") !body) @declaration.member.method.signature.static.private)
((method_declaration (modifiers "extern") !body) @declaration.member.method.signature.extern)
((method_declaration (modifiers "extern" "public") !body) @declaration.member.method.signature.extern.public)
((method_declaration (modifiers "extern" "internal") !body) @declaration.member.method.signature.extern.public.internal)
((method_declaration (modifiers "extern" "protected" "internal") !body) @declaration.member.method.signature.extern.protected.internal)
((method_declaration (modifiers "extern" "internal" "protected") !body) @declaration.member.method.signature.extern.protected.internal)
((method_declaration (modifiers "extern" "protected") !body) @declaration.member.method.signature.extern.protected)
((method_declaration (modifiers "extern" "private" "protected") !body) @declaration.member.method.signature.extern.private.protected)
((method_declaration (modifiers "extern" "protected" "private") !body) @declaration.member.method.signature.extern.private.protected)
((method_declaration (modifiers "extern" "private") !body) @declaration.member.method.signature.extern.private)
((method_declaration (modifiers "static" "extern") !body) @declaration.member.method.signature.static.extern)
((method_declaration (modifiers "static" "extern" "public") !body) @declaration.member.method.signature.static.extern.public)
((method_declaration (modifiers "static" "extern" "internal") !body) @declaration.member.method.signature.static.extern.public.internal)
((method_declaration (modifiers "static" "extern" "protected" "internal") !body) @declaration.member.method.signature.static.extern.protected.internal)
((method_declaration (modifiers "static" "extern" "internal" "protected") !body) @declaration.member.method.signature.static.extern.protected.internal)
((method_declaration (modifiers "static" "extern" "protected") !body) @declaration.member.method.signature.static.extern.protected)
((method_declaration (modifiers "static" "extern" "private" "protected") !body) @declaration.member.method.signature.static.extern.private.protected)
((method_declaration (modifiers "static" "extern" "protected" "private") !body) @declaration.member.method.signature.static.extern.private.protected)
((method_declaration (modifiers "static" "extern" "private") !body) @declaration.member.method.signature.static.extern.private)
(method_declaration attribute_lists: (_) @attributes)
(method_declaration returns: (_) @returnType)
(method_declaration explicit_interface_specifier: (explicit_interface_specifier (_) @interface))
(method_declaration type_parameters: (type_parameter_list type_parameter: (_) @typeParameters))
(method_declaration parameters: (parameter_list element: (_) @parameters))
(method_declaration (type_parameter_constraints_clause) @bounds)
(method_declaration body: (block statements: (_) @statements))
(method_declaration body: (arrow_expression_clause expression: (_) @body))
(method_declaration (modifiers "async" @async))
(method_declaration (modifiers "new" @hiding))
(method_declaration (modifiers "override" @override))
(method_declaration (modifiers "partial" @partial))
(method_declaration (modifiers "readonly" @readonly))
(method_declaration (modifiers "sealed" @final))
(method_declaration (modifiers "unsafe" @unsafe))
(method_declaration (modifiers "virtual" @virtual))
((constructor_declaration body: (_)) @declaration.member.constructor)
((constructor_declaration (modifiers "public") body: (_)) @declaration.member.constructor.public)
((constructor_declaration (modifiers "internal") body: (_)) @declaration.member.constructor.public.internal)
((constructor_declaration (modifiers "protected" "internal") body: (_)) @declaration.member.constructor.protected.internal)
((constructor_declaration (modifiers "internal" "protected") body: (_)) @declaration.member.constructor.protected.internal)
((constructor_declaration (modifiers "protected") body: (_)) @declaration.member.constructor.protected)
((constructor_declaration (modifiers "private" "protected") body: (_)) @declaration.member.constructor.private.protected)
((constructor_declaration (modifiers "protected" "private") body: (_)) @declaration.member.constructor.private.protected)
((constructor_declaration (modifiers "private") body: (_)) @declaration.member.constructor.private)
((constructor_declaration !body) @declaration.member.constructor.signature)
((constructor_declaration (modifiers "public") !body) @declaration.member.constructor.signature.public)
((constructor_declaration (modifiers "internal") !body) @declaration.member.constructor.signature.public.internal)
((constructor_declaration (modifiers "protected" "internal") !body) @declaration.member.constructor.signature.protected.internal)
((constructor_declaration (modifiers "internal" "protected") !body) @declaration.member.constructor.signature.protected.internal)
((constructor_declaration (modifiers "protected") !body) @declaration.member.constructor.signature.protected)
((constructor_declaration (modifiers "private" "protected") !body) @declaration.member.constructor.signature.private.protected)
((constructor_declaration (modifiers "protected" "private") !body) @declaration.member.constructor.signature.private.protected)
((constructor_declaration (modifiers "private") !body) @declaration.member.constructor.signature.private)
((constructor_declaration (modifiers "extern") !body) @declaration.member.constructor.signature.extern)
((constructor_declaration (modifiers "extern" "public") !body) @declaration.member.constructor.signature.extern.public)
((constructor_declaration (modifiers "extern" "internal") !body) @declaration.member.constructor.signature.extern.public.internal)
((constructor_declaration (modifiers "extern" "protected" "internal") !body) @declaration.member.constructor.signature.extern.protected.internal)
((constructor_declaration (modifiers "extern" "internal" "protected") !body) @declaration.member.constructor.signature.extern.protected.internal)
((constructor_declaration (modifiers "extern" "protected") !body) @declaration.member.constructor.signature.extern.protected)
((constructor_declaration (modifiers "extern" "private" "protected") !body) @declaration.member.constructor.signature.extern.private.protected)
((constructor_declaration (modifiers "extern" "protected" "private") !body) @declaration.member.constructor.signature.extern.private.protected)
((constructor_declaration (modifiers "extern" "private") !body) @declaration.member.constructor.signature.extern.private)
(constructor_declaration attribute_lists: (_) @attributes)
(constructor_declaration parameters: (parameter_list element: (_) @parameters))
(constructor_declaration (constructor_initializer operator: _ @initializer))
(constructor_declaration (constructor_initializer argument_list: (argument_list argument: (_) @arguments)))
(constructor_declaration body: (block statements: (_) @statements))
(constructor_declaration body: (arrow_expression_clause expression: (_) @body))
(constructor_declaration (modifiers "static" @static))
(constructor_declaration (modifiers "unsafe" @unsafe))
(destructor_declaration) @declaration.member.destructor
((destructor_declaration extern: "extern") @declaration.member.destructor.extern)
(destructor_declaration attribute_lists: (_) @attributes)
(destructor_declaration body: (block statements: (_) @statements))
(destructor_declaration body: (arrow_expression_clause expression: (_) @body))
((destructor_declaration parameters: (_) @dropped) (#set! reason "a destructor takes no parameters"))
(operator_declaration) @declaration.member.operator
(operator_declaration operator: "!") @declaration.member.operator.unary.not
((operator_declaration (modifiers "public") operator: "!") @declaration.member.operator.unary.not.public)
(operator_declaration operator: "~") @declaration.member.operator.unary.bitwise_not
((operator_declaration (modifiers "public") operator: "~") @declaration.member.operator.unary.bitwise_not.public)
(operator_declaration operator: "++") @declaration.member.operator.update.increment
((operator_declaration (modifiers "public") operator: "++") @declaration.member.operator.update.increment.public)
(operator_declaration operator: "--") @declaration.member.operator.update.decrement
((operator_declaration (modifiers "public") operator: "--") @declaration.member.operator.update.decrement.public)
(operator_declaration operator: "true") @declaration.member.operator.boolean.true
((operator_declaration (modifiers "public") operator: "true") @declaration.member.operator.boolean.true.public)
(operator_declaration operator: "false") @declaration.member.operator.boolean.false
((operator_declaration (modifiers "public") operator: "false") @declaration.member.operator.boolean.false.public)
(operator_declaration operator: "+") @declaration.member.operator.arithmetic.add
((operator_declaration (modifiers "public") operator: "+") @declaration.member.operator.arithmetic.add.public)
(operator_declaration operator: "-") @declaration.member.operator.arithmetic.subtract
((operator_declaration (modifiers "public") operator: "-") @declaration.member.operator.arithmetic.subtract.public)
(operator_declaration operator: "*") @declaration.member.operator.arithmetic.multiply
((operator_declaration (modifiers "public") operator: "*") @declaration.member.operator.arithmetic.multiply.public)
(operator_declaration operator: "/") @declaration.member.operator.arithmetic.divide
((operator_declaration (modifiers "public") operator: "/") @declaration.member.operator.arithmetic.divide.public)
(operator_declaration operator: "%") @declaration.member.operator.arithmetic.modulo
((operator_declaration (modifiers "public") operator: "%") @declaration.member.operator.arithmetic.modulo.public)
(operator_declaration operator: "^") @declaration.member.operator.bitwise.xor
((operator_declaration (modifiers "public") operator: "^") @declaration.member.operator.bitwise.xor.public)
(operator_declaration operator: "|") @declaration.member.operator.bitwise.or
((operator_declaration (modifiers "public") operator: "|") @declaration.member.operator.bitwise.or.public)
(operator_declaration operator: "&") @declaration.member.operator.bitwise.and
((operator_declaration (modifiers "public") operator: "&") @declaration.member.operator.bitwise.and.public)
(operator_declaration operator: "<<") @declaration.member.operator.shift.left
((operator_declaration (modifiers "public") operator: "<<") @declaration.member.operator.shift.left.public)
(operator_declaration operator: ">>") @declaration.member.operator.shift.right
((operator_declaration (modifiers "public") operator: ">>") @declaration.member.operator.shift.right.public)
(operator_declaration operator: ">>>") @declaration.member.operator.shift.right_unsigned
((operator_declaration (modifiers "public") operator: ">>>") @declaration.member.operator.shift.right_unsigned.public)
(operator_declaration operator: "==") @declaration.member.operator.comparison.equal
((operator_declaration (modifiers "public") operator: "==") @declaration.member.operator.comparison.equal.public)
(operator_declaration operator: "!=") @declaration.member.operator.comparison.not_equal
((operator_declaration (modifiers "public") operator: "!=") @declaration.member.operator.comparison.not_equal.public)
(operator_declaration operator: ">") @declaration.member.operator.comparison.greater
((operator_declaration (modifiers "public") operator: ">") @declaration.member.operator.comparison.greater.public)
(operator_declaration operator: "<") @declaration.member.operator.comparison.less
((operator_declaration (modifiers "public") operator: "<") @declaration.member.operator.comparison.less.public)
(operator_declaration operator: ">=") @declaration.member.operator.comparison.greater_equal
((operator_declaration (modifiers "public") operator: ">=") @declaration.member.operator.comparison.greater_equal.public)
(operator_declaration operator: "<=") @declaration.member.operator.comparison.less_equal
((operator_declaration (modifiers "public") operator: "<=") @declaration.member.operator.comparison.less_equal.public)
(operator_declaration attribute_lists: (_) @attributes)
(operator_declaration (modifiers "static" @static))
(operator_declaration (modifiers "abstract" @abstract))
(operator_declaration (modifiers "override" @override))
(operator_declaration (modifiers "sealed" @final))
(operator_declaration (modifiers "unsafe" @unsafe))
(operator_declaration (modifiers "virtual" @virtual))
(operator_declaration type: (_) @returnType)
(operator_declaration explicit_interface_specifier: (explicit_interface_specifier (_) @interface))
(operator_declaration checked: "checked" @checked)
(operator_declaration parameters: (parameter_list element: (_) @parameters))
(operator_declaration body: (block statements: (_) @statements))
(operator_declaration body: (arrow_expression_clause expression: (_) @body))
(conversion_operator_declaration) @declaration.member.operator.conversion
(conversion_operator_declaration "implicit") @declaration.member.operator.conversion.implicit
((conversion_operator_declaration (modifiers "public") "implicit") @declaration.member.operator.conversion.implicit.public)
(conversion_operator_declaration "explicit") @declaration.member.operator.conversion.explicit
((conversion_operator_declaration (modifiers "public") "explicit") @declaration.member.operator.conversion.explicit.public)
(conversion_operator_declaration attribute_lists: (_) @attributes)
(conversion_operator_declaration (modifiers "static" @static))
(conversion_operator_declaration (modifiers "abstract" @abstract))
(conversion_operator_declaration (modifiers "override" @override))
(conversion_operator_declaration (modifiers "sealed" @final))
(conversion_operator_declaration (modifiers "unsafe" @unsafe))
(conversion_operator_declaration (modifiers "virtual" @virtual))
(conversion_operator_declaration type: (_) @returnType)
(conversion_operator_declaration explicit_interface_specifier: (explicit_interface_specifier (_) @interface))
(conversion_operator_declaration checked: "checked" @checked)
(conversion_operator_declaration parameters: (parameter_list element: (_) @parameters))
(conversion_operator_declaration body: (block statements: (_) @statements))
(conversion_operator_declaration body: (arrow_expression_clause expression: (_) @body))

; ── declaration: properties, events and accessors ─────────────────────────────────
(property_declaration) @declaration.member.property
((property_declaration (modifiers "public")) @declaration.member.property.public)
((property_declaration (modifiers "internal")) @declaration.member.property.public.internal)
((property_declaration (modifiers "protected" "internal")) @declaration.member.property.protected.internal)
((property_declaration (modifiers "internal" "protected")) @declaration.member.property.protected.internal)
((property_declaration (modifiers "protected")) @declaration.member.property.protected)
((property_declaration (modifiers "private" "protected")) @declaration.member.property.private.protected)
((property_declaration (modifiers "protected" "private")) @declaration.member.property.private.protected)
((property_declaration (modifiers "private")) @declaration.member.property.private)
((property_declaration (modifiers "abstract")) @declaration.member.property.signature.abstract)
((property_declaration (modifiers "abstract" "public")) @declaration.member.property.signature.abstract.public)
((property_declaration (modifiers "abstract" "internal")) @declaration.member.property.signature.abstract.public.internal)
((property_declaration (modifiers "abstract" "protected" "internal")) @declaration.member.property.signature.abstract.protected.internal)
((property_declaration (modifiers "abstract" "internal" "protected")) @declaration.member.property.signature.abstract.protected.internal)
((property_declaration (modifiers "abstract" "protected")) @declaration.member.property.signature.abstract.protected)
((property_declaration (modifiers "abstract" "private" "protected")) @declaration.member.property.signature.abstract.private.protected)
((property_declaration (modifiers "abstract" "protected" "private")) @declaration.member.property.signature.abstract.private.protected)
((property_declaration (modifiers "abstract" "private")) @declaration.member.property.signature.abstract.private)
((property_declaration (modifiers "extern")) @declaration.member.property.extern)
((property_declaration (modifiers "extern" "public")) @declaration.member.property.extern.public)
((property_declaration (modifiers "extern" "internal")) @declaration.member.property.extern.public.internal)
((property_declaration (modifiers "extern" "protected" "internal")) @declaration.member.property.extern.protected.internal)
((property_declaration (modifiers "extern" "internal" "protected")) @declaration.member.property.extern.protected.internal)
((property_declaration (modifiers "extern" "protected")) @declaration.member.property.extern.protected)
((property_declaration (modifiers "extern" "private" "protected")) @declaration.member.property.extern.private.protected)
((property_declaration (modifiers "extern" "protected" "private")) @declaration.member.property.extern.private.protected)
((property_declaration (modifiers "extern" "private")) @declaration.member.property.extern.private)
(property_declaration attribute_lists: (_) @attributes)
(property_declaration explicit_interface_specifier: (explicit_interface_specifier (_) @interface))
(property_declaration (modifiers "new" @hiding))
(property_declaration (modifiers "override" @override))
(property_declaration (modifiers "partial" @partial))
(property_declaration (modifiers "readonly" @readonly))
(property_declaration (modifiers "required" @required))
(property_declaration (modifiers "sealed" @final))
(property_declaration (modifiers "static" @static))
(property_declaration (modifiers "unsafe" @unsafe))
(property_declaration (modifiers "virtual" @virtual))
(property_declaration (property_declaration_arm accessors: (accessor_list (accessor_declaration) @accessors)))
(property_declaration (property_declaration_arm value: (_) @value))
(property_declaration (arrow_expression_clause expression: (_) @body))
((indexer_declaration accessors: (_) !value) @declaration.member.index)
((indexer_declaration !accessors value: (_)) @declaration.member.index)
((indexer_declaration (modifiers "public") accessors: (_) !value) @declaration.member.index.public)
((indexer_declaration (modifiers "public") !accessors value: (_)) @declaration.member.index.public)
((indexer_declaration (modifiers "internal") accessors: (_) !value) @declaration.member.index.public.internal)
((indexer_declaration (modifiers "internal") !accessors value: (_)) @declaration.member.index.public.internal)
((indexer_declaration (modifiers "protected" "internal") accessors: (_) !value) @declaration.member.index.protected.internal)
((indexer_declaration (modifiers "protected" "internal") !accessors value: (_)) @declaration.member.index.protected.internal)
((indexer_declaration (modifiers "internal" "protected") accessors: (_) !value) @declaration.member.index.protected.internal)
((indexer_declaration (modifiers "internal" "protected") !accessors value: (_)) @declaration.member.index.protected.internal)
((indexer_declaration (modifiers "protected") accessors: (_) !value) @declaration.member.index.protected)
((indexer_declaration (modifiers "protected") !accessors value: (_)) @declaration.member.index.protected)
((indexer_declaration (modifiers "private" "protected") accessors: (_) !value) @declaration.member.index.private.protected)
((indexer_declaration (modifiers "private" "protected") !accessors value: (_)) @declaration.member.index.private.protected)
((indexer_declaration (modifiers "protected" "private") accessors: (_) !value) @declaration.member.index.private.protected)
((indexer_declaration (modifiers "protected" "private") !accessors value: (_)) @declaration.member.index.private.protected)
((indexer_declaration (modifiers "private") accessors: (_) !value) @declaration.member.index.private)
((indexer_declaration (modifiers "private") !accessors value: (_)) @declaration.member.index.private)
((indexer_declaration (modifiers "abstract") accessors: (_) !value) @declaration.member.index.signature.abstract)
((indexer_declaration (modifiers "abstract") !accessors value: (_)) @declaration.member.index.signature.abstract)
((indexer_declaration (modifiers "abstract" "public") accessors: (_) !value) @declaration.member.index.signature.abstract.public)
((indexer_declaration (modifiers "abstract" "public") !accessors value: (_)) @declaration.member.index.signature.abstract.public)
((indexer_declaration (modifiers "abstract" "internal") accessors: (_) !value) @declaration.member.index.signature.abstract.public.internal)
((indexer_declaration (modifiers "abstract" "internal") !accessors value: (_)) @declaration.member.index.signature.abstract.public.internal)
((indexer_declaration (modifiers "abstract" "protected" "internal") accessors: (_) !value) @declaration.member.index.signature.abstract.protected.internal)
((indexer_declaration (modifiers "abstract" "protected" "internal") !accessors value: (_)) @declaration.member.index.signature.abstract.protected.internal)
((indexer_declaration (modifiers "abstract" "internal" "protected") accessors: (_) !value) @declaration.member.index.signature.abstract.protected.internal)
((indexer_declaration (modifiers "abstract" "internal" "protected") !accessors value: (_)) @declaration.member.index.signature.abstract.protected.internal)
((indexer_declaration (modifiers "abstract" "protected") accessors: (_) !value) @declaration.member.index.signature.abstract.protected)
((indexer_declaration (modifiers "abstract" "protected") !accessors value: (_)) @declaration.member.index.signature.abstract.protected)
((indexer_declaration (modifiers "abstract" "private" "protected") accessors: (_) !value) @declaration.member.index.signature.abstract.private.protected)
((indexer_declaration (modifiers "abstract" "private" "protected") !accessors value: (_)) @declaration.member.index.signature.abstract.private.protected)
((indexer_declaration (modifiers "abstract" "protected" "private") accessors: (_) !value) @declaration.member.index.signature.abstract.private.protected)
((indexer_declaration (modifiers "abstract" "protected" "private") !accessors value: (_)) @declaration.member.index.signature.abstract.private.protected)
((indexer_declaration (modifiers "abstract" "private") accessors: (_) !value) @declaration.member.index.signature.abstract.private)
((indexer_declaration (modifiers "abstract" "private") !accessors value: (_)) @declaration.member.index.signature.abstract.private)
((indexer_declaration (modifiers "extern") accessors: (_) !value) @declaration.member.index.extern)
((indexer_declaration (modifiers "extern") !accessors value: (_)) @declaration.member.index.extern)
((indexer_declaration (modifiers "extern" "public") accessors: (_) !value) @declaration.member.index.extern.public)
((indexer_declaration (modifiers "extern" "public") !accessors value: (_)) @declaration.member.index.extern.public)
((indexer_declaration (modifiers "extern" "internal") accessors: (_) !value) @declaration.member.index.extern.public.internal)
((indexer_declaration (modifiers "extern" "internal") !accessors value: (_)) @declaration.member.index.extern.public.internal)
((indexer_declaration (modifiers "extern" "protected" "internal") accessors: (_) !value) @declaration.member.index.extern.protected.internal)
((indexer_declaration (modifiers "extern" "protected" "internal") !accessors value: (_)) @declaration.member.index.extern.protected.internal)
((indexer_declaration (modifiers "extern" "internal" "protected") accessors: (_) !value) @declaration.member.index.extern.protected.internal)
((indexer_declaration (modifiers "extern" "internal" "protected") !accessors value: (_)) @declaration.member.index.extern.protected.internal)
((indexer_declaration (modifiers "extern" "protected") accessors: (_) !value) @declaration.member.index.extern.protected)
((indexer_declaration (modifiers "extern" "protected") !accessors value: (_)) @declaration.member.index.extern.protected)
((indexer_declaration (modifiers "extern" "private" "protected") accessors: (_) !value) @declaration.member.index.extern.private.protected)
((indexer_declaration (modifiers "extern" "private" "protected") !accessors value: (_)) @declaration.member.index.extern.private.protected)
((indexer_declaration (modifiers "extern" "protected" "private") accessors: (_) !value) @declaration.member.index.extern.private.protected)
((indexer_declaration (modifiers "extern" "protected" "private") !accessors value: (_)) @declaration.member.index.extern.private.protected)
((indexer_declaration (modifiers "extern" "private") accessors: (_) !value) @declaration.member.index.extern.private)
((indexer_declaration (modifiers "extern" "private") !accessors value: (_)) @declaration.member.index.extern.private)
(indexer_declaration attribute_lists: (_) @attributes)
(indexer_declaration explicit_interface_specifier: (explicit_interface_specifier (_) @interface))
(indexer_declaration (modifiers "new" @hiding))
(indexer_declaration (modifiers "override" @override))
(indexer_declaration (modifiers "partial" @partial))
(indexer_declaration (modifiers "readonly" @readonly))
(indexer_declaration (modifiers "sealed" @final))
(indexer_declaration (modifiers "unsafe" @unsafe))
(indexer_declaration (modifiers "virtual" @virtual))
(indexer_declaration parameters: (bracketed_parameter_list element: (_) @parameters))
(indexer_declaration accessors: (accessor_list (accessor_declaration) @accessors))
(indexer_declaration value: (arrow_expression_clause expression: (_) @body))
(event_declaration) @declaration.member.event
((event_declaration (modifiers "public")) @declaration.member.event.public)
((event_declaration (modifiers "internal")) @declaration.member.event.public.internal)
((event_declaration (modifiers "protected" "internal")) @declaration.member.event.protected.internal)
((event_declaration (modifiers "internal" "protected")) @declaration.member.event.protected.internal)
((event_declaration (modifiers "protected")) @declaration.member.event.protected)
((event_declaration (modifiers "private" "protected")) @declaration.member.event.private.protected)
((event_declaration (modifiers "protected" "private")) @declaration.member.event.private.protected)
((event_declaration (modifiers "private")) @declaration.member.event.private)
((event_declaration (modifiers "abstract")) @declaration.member.event.signature.abstract)
((event_declaration (modifiers "abstract" "public")) @declaration.member.event.signature.abstract.public)
((event_declaration (modifiers "abstract" "internal")) @declaration.member.event.signature.abstract.public.internal)
((event_declaration (modifiers "abstract" "protected" "internal")) @declaration.member.event.signature.abstract.protected.internal)
((event_declaration (modifiers "abstract" "internal" "protected")) @declaration.member.event.signature.abstract.protected.internal)
((event_declaration (modifiers "abstract" "protected")) @declaration.member.event.signature.abstract.protected)
((event_declaration (modifiers "abstract" "private" "protected")) @declaration.member.event.signature.abstract.private.protected)
((event_declaration (modifiers "abstract" "protected" "private")) @declaration.member.event.signature.abstract.private.protected)
((event_declaration (modifiers "abstract" "private")) @declaration.member.event.signature.abstract.private)
((event_declaration (modifiers "extern")) @declaration.member.event.extern)
((event_declaration (modifiers "extern" "public")) @declaration.member.event.extern.public)
((event_declaration (modifiers "extern" "internal")) @declaration.member.event.extern.public.internal)
((event_declaration (modifiers "extern" "protected" "internal")) @declaration.member.event.extern.protected.internal)
((event_declaration (modifiers "extern" "internal" "protected")) @declaration.member.event.extern.protected.internal)
((event_declaration (modifiers "extern" "protected")) @declaration.member.event.extern.protected)
((event_declaration (modifiers "extern" "private" "protected")) @declaration.member.event.extern.private.protected)
((event_declaration (modifiers "extern" "protected" "private")) @declaration.member.event.extern.private.protected)
((event_declaration (modifiers "extern" "private")) @declaration.member.event.extern.private)
(event_declaration attribute_lists: (_) @attributes)
(event_declaration explicit_interface_specifier: (explicit_interface_specifier (_) @interface))
(event_declaration (modifiers "new" @hiding))
(event_declaration (modifiers "override" @override))
(event_declaration (modifiers "partial" @partial))
(event_declaration (modifiers "readonly" @readonly))
(event_declaration (modifiers "sealed" @final))
(event_declaration (modifiers "static" @static))
(event_declaration (modifiers "unsafe" @unsafe))
(event_declaration (modifiers "virtual" @virtual))
(event_declaration accessors: (accessor_list (accessor_declaration) @accessors))
((accessor_declaration name: "get" body: (_)) @declaration.member.accessor.getter)
((accessor_declaration (modifiers "internal") name: "get" body: (_)) @declaration.member.accessor.getter.public.internal)
((accessor_declaration (modifiers "protected" "internal") name: "get" body: (_)) @declaration.member.accessor.getter.protected.internal)
((accessor_declaration (modifiers "internal" "protected") name: "get" body: (_)) @declaration.member.accessor.getter.protected.internal)
((accessor_declaration (modifiers "protected") name: "get" body: (_)) @declaration.member.accessor.getter.protected)
((accessor_declaration (modifiers "private" "protected") name: "get" body: (_)) @declaration.member.accessor.getter.private.protected)
((accessor_declaration (modifiers "protected" "private") name: "get" body: (_)) @declaration.member.accessor.getter.private.protected)
((accessor_declaration (modifiers "private") name: "get" body: (_)) @declaration.member.accessor.getter.private)
((accessor_declaration name: "get" !body) @declaration.member.accessor.getter.signature)
((accessor_declaration (modifiers "internal") name: "get" !body) @declaration.member.accessor.getter.signature.public.internal)
((accessor_declaration (modifiers "protected" "internal") name: "get" !body) @declaration.member.accessor.getter.signature.protected.internal)
((accessor_declaration (modifiers "internal" "protected") name: "get" !body) @declaration.member.accessor.getter.signature.protected.internal)
((accessor_declaration (modifiers "protected") name: "get" !body) @declaration.member.accessor.getter.signature.protected)
((accessor_declaration (modifiers "private" "protected") name: "get" !body) @declaration.member.accessor.getter.signature.private.protected)
((accessor_declaration (modifiers "protected" "private") name: "get" !body) @declaration.member.accessor.getter.signature.private.protected)
((accessor_declaration (modifiers "private") name: "get" !body) @declaration.member.accessor.getter.signature.private)
((accessor_declaration name: "set" body: (_)) @declaration.member.accessor.setter)
((accessor_declaration (modifiers "internal") name: "set" body: (_)) @declaration.member.accessor.setter.public.internal)
((accessor_declaration (modifiers "protected" "internal") name: "set" body: (_)) @declaration.member.accessor.setter.protected.internal)
((accessor_declaration (modifiers "internal" "protected") name: "set" body: (_)) @declaration.member.accessor.setter.protected.internal)
((accessor_declaration (modifiers "protected") name: "set" body: (_)) @declaration.member.accessor.setter.protected)
((accessor_declaration (modifiers "private" "protected") name: "set" body: (_)) @declaration.member.accessor.setter.private.protected)
((accessor_declaration (modifiers "protected" "private") name: "set" body: (_)) @declaration.member.accessor.setter.private.protected)
((accessor_declaration (modifiers "private") name: "set" body: (_)) @declaration.member.accessor.setter.private)
((accessor_declaration name: "set" !body) @declaration.member.accessor.setter.signature)
((accessor_declaration (modifiers "internal") name: "set" !body) @declaration.member.accessor.setter.signature.public.internal)
((accessor_declaration (modifiers "protected" "internal") name: "set" !body) @declaration.member.accessor.setter.signature.protected.internal)
((accessor_declaration (modifiers "internal" "protected") name: "set" !body) @declaration.member.accessor.setter.signature.protected.internal)
((accessor_declaration (modifiers "protected") name: "set" !body) @declaration.member.accessor.setter.signature.protected)
((accessor_declaration (modifiers "private" "protected") name: "set" !body) @declaration.member.accessor.setter.signature.private.protected)
((accessor_declaration (modifiers "protected" "private") name: "set" !body) @declaration.member.accessor.setter.signature.private.protected)
((accessor_declaration (modifiers "private") name: "set" !body) @declaration.member.accessor.setter.signature.private)
((accessor_declaration name: "init" body: (_)) @declaration.member.accessor.setter.init)
((accessor_declaration (modifiers "internal") name: "init" body: (_)) @declaration.member.accessor.setter.init.public.internal)
((accessor_declaration (modifiers "protected" "internal") name: "init" body: (_)) @declaration.member.accessor.setter.init.protected.internal)
((accessor_declaration (modifiers "internal" "protected") name: "init" body: (_)) @declaration.member.accessor.setter.init.protected.internal)
((accessor_declaration (modifiers "protected") name: "init" body: (_)) @declaration.member.accessor.setter.init.protected)
((accessor_declaration (modifiers "private" "protected") name: "init" body: (_)) @declaration.member.accessor.setter.init.private.protected)
((accessor_declaration (modifiers "protected" "private") name: "init" body: (_)) @declaration.member.accessor.setter.init.private.protected)
((accessor_declaration (modifiers "private") name: "init" body: (_)) @declaration.member.accessor.setter.init.private)
((accessor_declaration name: "init" !body) @declaration.member.accessor.setter.init.signature)
((accessor_declaration (modifiers "internal") name: "init" !body) @declaration.member.accessor.setter.init.signature.public.internal)
((accessor_declaration (modifiers "protected" "internal") name: "init" !body) @declaration.member.accessor.setter.init.signature.protected.internal)
((accessor_declaration (modifiers "internal" "protected") name: "init" !body) @declaration.member.accessor.setter.init.signature.protected.internal)
((accessor_declaration (modifiers "protected") name: "init" !body) @declaration.member.accessor.setter.init.signature.protected)
((accessor_declaration (modifiers "private" "protected") name: "init" !body) @declaration.member.accessor.setter.init.signature.private.protected)
((accessor_declaration (modifiers "protected" "private") name: "init" !body) @declaration.member.accessor.setter.init.signature.private.protected)
((accessor_declaration (modifiers "private") name: "init" !body) @declaration.member.accessor.setter.init.signature.private)
((accessor_declaration name: "add" body: (_)) @declaration.member.accessor.adder)
((accessor_declaration (modifiers "internal") name: "add" body: (_)) @declaration.member.accessor.adder.public.internal)
((accessor_declaration (modifiers "protected" "internal") name: "add" body: (_)) @declaration.member.accessor.adder.protected.internal)
((accessor_declaration (modifiers "internal" "protected") name: "add" body: (_)) @declaration.member.accessor.adder.protected.internal)
((accessor_declaration (modifiers "protected") name: "add" body: (_)) @declaration.member.accessor.adder.protected)
((accessor_declaration (modifiers "private" "protected") name: "add" body: (_)) @declaration.member.accessor.adder.private.protected)
((accessor_declaration (modifiers "protected" "private") name: "add" body: (_)) @declaration.member.accessor.adder.private.protected)
((accessor_declaration (modifiers "private") name: "add" body: (_)) @declaration.member.accessor.adder.private)
((accessor_declaration name: "add" !body) @declaration.member.accessor.adder.signature)
((accessor_declaration (modifiers "internal") name: "add" !body) @declaration.member.accessor.adder.signature.public.internal)
((accessor_declaration (modifiers "protected" "internal") name: "add" !body) @declaration.member.accessor.adder.signature.protected.internal)
((accessor_declaration (modifiers "internal" "protected") name: "add" !body) @declaration.member.accessor.adder.signature.protected.internal)
((accessor_declaration (modifiers "protected") name: "add" !body) @declaration.member.accessor.adder.signature.protected)
((accessor_declaration (modifiers "private" "protected") name: "add" !body) @declaration.member.accessor.adder.signature.private.protected)
((accessor_declaration (modifiers "protected" "private") name: "add" !body) @declaration.member.accessor.adder.signature.private.protected)
((accessor_declaration (modifiers "private") name: "add" !body) @declaration.member.accessor.adder.signature.private)
((accessor_declaration name: "remove" body: (_)) @declaration.member.accessor.remover)
((accessor_declaration (modifiers "internal") name: "remove" body: (_)) @declaration.member.accessor.remover.public.internal)
((accessor_declaration (modifiers "protected" "internal") name: "remove" body: (_)) @declaration.member.accessor.remover.protected.internal)
((accessor_declaration (modifiers "internal" "protected") name: "remove" body: (_)) @declaration.member.accessor.remover.protected.internal)
((accessor_declaration (modifiers "protected") name: "remove" body: (_)) @declaration.member.accessor.remover.protected)
((accessor_declaration (modifiers "private" "protected") name: "remove" body: (_)) @declaration.member.accessor.remover.private.protected)
((accessor_declaration (modifiers "protected" "private") name: "remove" body: (_)) @declaration.member.accessor.remover.private.protected)
((accessor_declaration (modifiers "private") name: "remove" body: (_)) @declaration.member.accessor.remover.private)
((accessor_declaration name: "remove" !body) @declaration.member.accessor.remover.signature)
((accessor_declaration (modifiers "internal") name: "remove" !body) @declaration.member.accessor.remover.signature.public.internal)
((accessor_declaration (modifiers "protected" "internal") name: "remove" !body) @declaration.member.accessor.remover.signature.protected.internal)
((accessor_declaration (modifiers "internal" "protected") name: "remove" !body) @declaration.member.accessor.remover.signature.protected.internal)
((accessor_declaration (modifiers "protected") name: "remove" !body) @declaration.member.accessor.remover.signature.protected)
((accessor_declaration (modifiers "private" "protected") name: "remove" !body) @declaration.member.accessor.remover.signature.private.protected)
((accessor_declaration (modifiers "protected" "private") name: "remove" !body) @declaration.member.accessor.remover.signature.private.protected)
((accessor_declaration (modifiers "private") name: "remove" !body) @declaration.member.accessor.remover.signature.private)
(accessor_declaration attribute_lists: (_) @attributes)
(accessor_declaration body: (block statements: (_) @statements))
(accessor_declaration body: (arrow_expression_clause expression: (_) @body))
(accessor_declaration (modifiers "readonly" @readonly))

; ── declaration: fields, variables and parameters ─────────────────────────────────
(field_declaration) @declaration.member.field
((field_declaration (modifiers "public")) @declaration.member.field.public)
((field_declaration (modifiers "internal")) @declaration.member.field.public.internal)
((field_declaration (modifiers "protected" "internal")) @declaration.member.field.protected.internal)
((field_declaration (modifiers "internal" "protected")) @declaration.member.field.protected.internal)
((field_declaration (modifiers "protected")) @declaration.member.field.protected)
((field_declaration (modifiers "private" "protected")) @declaration.member.field.private.protected)
((field_declaration (modifiers "protected" "private")) @declaration.member.field.private.protected)
((field_declaration (modifiers "private")) @declaration.member.field.private)
((field_declaration (modifiers "const")) @declaration.constant)
((field_declaration (modifiers "const" "public")) @declaration.constant.public)
((field_declaration (modifiers "const" "internal")) @declaration.constant.public.internal)
((field_declaration (modifiers "const" "protected" "internal")) @declaration.constant.protected.internal)
((field_declaration (modifiers "const" "internal" "protected")) @declaration.constant.protected.internal)
((field_declaration (modifiers "const" "protected")) @declaration.constant.protected)
((field_declaration (modifiers "const" "private" "protected")) @declaration.constant.private.protected)
((field_declaration (modifiers "const" "protected" "private")) @declaration.constant.private.protected)
((field_declaration (modifiers "const" "private")) @declaration.constant.private)
(event_field_declaration) @declaration.member.field.event
((event_field_declaration (modifiers "public")) @declaration.member.field.event.public)
((event_field_declaration (modifiers "internal")) @declaration.member.field.event.public.internal)
((event_field_declaration (modifiers "protected" "internal")) @declaration.member.field.event.protected.internal)
((event_field_declaration (modifiers "internal" "protected")) @declaration.member.field.event.protected.internal)
((event_field_declaration (modifiers "protected")) @declaration.member.field.event.protected)
((event_field_declaration (modifiers "private" "protected")) @declaration.member.field.event.private.protected)
((event_field_declaration (modifiers "protected" "private")) @declaration.member.field.event.private.protected)
((event_field_declaration (modifiers "private")) @declaration.member.field.event.private)
((event_field_declaration (modifiers "extern")) @declaration.member.field.event.extern)
((event_field_declaration (modifiers "extern" "public")) @declaration.member.field.event.extern.public)
((event_field_declaration (modifiers "extern" "internal")) @declaration.member.field.event.extern.public.internal)
((event_field_declaration (modifiers "extern" "protected" "internal")) @declaration.member.field.event.extern.protected.internal)
((event_field_declaration (modifiers "extern" "internal" "protected")) @declaration.member.field.event.extern.protected.internal)
((event_field_declaration (modifiers "extern" "protected")) @declaration.member.field.event.extern.protected)
((event_field_declaration (modifiers "extern" "private" "protected")) @declaration.member.field.event.extern.private.protected)
((event_field_declaration (modifiers "extern" "protected" "private")) @declaration.member.field.event.extern.private.protected)
((event_field_declaration (modifiers "extern" "private")) @declaration.member.field.event.extern.private)
(field_declaration attribute_lists: (_) @attributes)
(field_declaration variable_declaration: (variable_declaration type: (_) @type))
(field_declaration variable_declaration: (variable_declaration variable_declarator: (_) @declarators))
(field_declaration (modifiers "fixed" @fixed))
(field_declaration (modifiers "new" @hiding))
(field_declaration (modifiers "readonly" @readonly))
(field_declaration (modifiers "required" @required))
(field_declaration (modifiers "static" @static))
(field_declaration (modifiers "unsafe" @unsafe))
(field_declaration (modifiers "volatile" @volatile))
(event_field_declaration attribute_lists: (_) @attributes)
(event_field_declaration variable_declaration: (variable_declaration type: (_) @type))
(event_field_declaration variable_declaration: (variable_declaration variable_declarator: (_) @declarators))
(event_field_declaration (modifiers "abstract" @abstract))
(event_field_declaration (modifiers "new" @hiding))
(event_field_declaration (modifiers "override" @override))
(event_field_declaration (modifiers "partial" @partial))
(event_field_declaration (modifiers "readonly" @readonly))
(event_field_declaration (modifiers "sealed" @final))
(event_field_declaration (modifiers "static" @static))
(event_field_declaration (modifiers "unsafe" @unsafe))
(event_field_declaration (modifiers "virtual" @virtual))
(local_declaration_statement) @declaration.variable
((local_declaration_statement const: "const") @declaration.variable.constant)
(local_declaration_statement variable_declaration: (variable_declaration type: (_) @type))
(local_declaration_statement variable_declaration: (variable_declaration variable_declarator: (_) @declarators))
(local_declaration_statement using: "using" @disposable)
(local_declaration_statement await: "await" @async)
(variable_declaration) @declaration.variable
(variable_declaration variable_declarator: (_) @declarators)
(variable_declarator) @declaration.variable
(variable_declarator (_) @name)
(variable_declarator bracketed_argument_list: (bracketed_argument_list (arguments item: (_) @length)))
(variable_declarator expression: (_) @value)
(using_variable_declaration) @declaration.variable
(using_variable_declaration using_variable_declarator: (_) @declarators)
(using_variable_declarator) @declaration.variable
(using_variable_declarator expression: (_) @value)
(foreach_variable_declaration) @declaration.variable
(foreach_variable_declaration name: (_) @name)
(parameter) @declaration.parameter
(parameter this: "this" @extension)
(parameter mode: "ref") @declaration.parameter.input_output
(parameter mode: (ref_readonly)) @declaration.parameter.input.variable
(parameter mode: "out") @declaration.parameter.output
(parameter mode: "in") @declaration.parameter.input
(parameter attribute_lists: (_) @attributes)
(parameter scoped: "scoped" @scoped)
(parameter expression: (_) @default)
(parameter_array) @declaration.parameter.variadic
(parameter_array attribute_lists: (_) @attributes)
(type_parameter) @declaration.type_parameter
(type_parameter attribute_lists: (_) @attributes)
(type_parameter "in" @contravariant)
(type_parameter "out" @covariant)
(type_parameter_constraints_clause) @element.predicate
(type_parameter_constraints_clause identifier: (_) @bounded)
(type_parameter_constraints_clause type_parameter_constraint: (_) @bounds)
(type_parameter_constraint_default (type) @element)
(type_parameter_constraint_struct) @clause.bounds.value_type
(type_parameter_constraint_notnull) @clause.bounds.non_null
(type_parameter_constraint_unmanaged) @clause.bounds.unmanaged
(constructor_constraint) @clause.bounds.constructor
(type_parameter_constraint_class) @clause.bounds.reference_type
(type_parameter_constraint_class nullable: "?" @nullable)

; ── declaration: functions, modules ───────────────────────────────────────────────
((local_function_statement body: (_)) @declaration.function)
((local_function_statement !body) @declaration.function.signature)
((local_function_statement (modifiers "extern") !body) @declaration.function.signature.extern)
(local_function_statement attribute_lists: (_) @attributes)
(local_function_statement type: (_) @returnType)
(local_function_statement type_parameters: (type_parameter_list type_parameter: (_) @typeParameters))
(local_function_statement parameters: (parameter_list element: (_) @parameters))
(local_function_statement (type_parameter_constraints_clause) @bounds)
(local_function_statement body: (block statements: (_) @statements))
(local_function_statement body: (arrow_expression_clause expression: (_) @body))
(local_function_statement (modifiers "static" @static))
(local_function_statement (modifiers "async" @async))
(local_function_statement (modifiers "unsafe" @unsafe))
(namespace_declaration) @declaration.module
((namespace_declaration terminator: _ @dropped) (#set! reason "a semicolon after a body is layout: it ends nothing"))
(namespace_declaration body: (_) @statements)
(file_scoped_namespace_declaration) @declaration.module.file_scoped
(extern_alias_directive) @declaration.import.package
(extern_alias_directive name: (_) @module)

; ── clause ────────────────────────────────────────────────────────────────────────
(catch_clause) @clause.catch
(catch_clause declaration: (catch_declaration type: (_) @type))
(catch_clause declaration: (catch_declaration name: (_) @name))
(catch_clause filter: (catch_filter_clause expression: (_) @guard))
(catch_clause body: (block statements: (_) @statements))
(switch_section_case) @clause.case.switch
(switch_section_case pattern: (_) @labels)
(switch_section_case (when_clause expression: (_) @guard))
(switch_section_default) @clause.case.switch
(switch_section_default label: (_) @labels)
(default_switch_label) @clause.case.label.default
(switch_expression_arm) @clause.case.match
(switch_expression_arm when_clause: (when_clause expression: (_) @guard))
(switch_expression_arm expression: (_) @value)
(from_clause) @clause.comprehension.for
(from_clause name: (_) @target)
(from_clause expression: (_) @iterable)
(where_clause) @clause.comprehension.if
(where_clause expression: (_) @condition)
(let_clause) @clause.comprehension.let
(let_clause identifier: (_) @name)
(let_clause expression: (_) @value)
(join_clause) @clause.comprehension.join
(join_clause name: (_) @target)
(join_clause source: (_) @iterable)
(join_clause join_into_clause: (join_into_clause identifier: (_) @into))
(order_by_clause) @clause.comprehension.sort
(order_by_clause orderings: (_) @orderings)
(ordering) @element.ordering
(ordering direction: "ascending") @element.ordering.ascending
(ordering direction: "descending") @element.ordering.descending
(query_continuation) @clause.comprehension.into
(query_continuation name: (_) @target)
(query_continuation clauses: (_) @clauses)
(query_continuation body: (_) @body)
(group_clause) @clause.comprehension.group
(group_clause expression1: (_) @body)
(group_clause expression2: (_) @key)
(select_clause expression: (_) @element)

; ── statement ─────────────────────────────────────────────────────────────────────
(using_directive) @statement.import
(using_directive global: "global" @global)
(using_directive static: "static" @static)
(using_directive unsafe: "unsafe" @unsafe)
(using_directive argument: (_) @argument)
(using_directive_namespace) @declaration.import.wildcard
(using_directive_namespace name: (_) @path)
(using_directive_alias) @declaration.import.specifier
(using_directive_alias type: (_) @path)
(block) @statement.block
(unsafe_statement) @statement.block.unsafe
(unsafe_statement block: (block statements: (_) @statements))
(checked_statement "checked") @statement.block.checked
(checked_statement "unchecked") @statement.block.unchecked
(checked_statement block: (block statements: (_) @statements))
(expression_statement (_) @element)
(empty_statement) @statement.empty
(if_statement) @statement.if
(if_statement consequence: (block statements: (_) @statements))
(if_statement consequence: (_) @statements)
(if_statement alternative: (block statements: (_) @alternative))
(if_statement alternative: (if_statement) @alternative)
(if_statement alternative: (_) @alternative)
(while_statement) @statement.loop.while
(while_statement body: (block statements: (_) @statements))
(while_statement body: (_) @statements)
(do_statement) @statement.loop.do_while
(do_statement body: (block statements: (_) @statements))
(do_statement body: (_) @statements)
(for_statement) @statement.loop.counted
(for_statement initializers: (variable_declaration) @initializers)
(for_statement initializers: (statement_expression_list item: (_) @initializers))
(for_statement update: (statement_expression_list item: (_) @increments))
(for_statement body: (block statements: (_) @statements))
(for_statement body: (_) @statements)
(foreach_statement) @statement.loop.for_each
(foreach_statement target: (_) @target)
(foreach_statement right: (_) @iterable)
(foreach_statement await: "await" @async)
(foreach_statement body: (block statements: (_) @statements))
(foreach_statement body: (_) @statements)
(switch_statement_parenthesized) @statement.switch
(switch_statement_parenthesized body: (switch_body cases: (_) @cases))
(switch_statement_tuple) @statement.switch
(switch_statement_tuple body: (switch_body cases: (_) @cases))
(return_statement) @statement.return
(yield_statement_break) @statement.return.generator
(break_statement) @statement.break
(continue_statement) @statement.continue
(goto_statement_label) @statement.goto
(goto_statement_case) @statement.goto.case
(goto_statement_case value: (_) @expression)
(goto_statement_default) @statement.goto.default
(labeled_statement) @statement.labeled
(labeled_statement identifier: (_) @label)
(labeled_statement statement: (_) @body)
(throw_statement) @statement.throw
(try_statement) @statement.try
(try_statement body: (block statements: (_) @statements))
(try_statement (catch_clause) @handlers)
(try_statement finally_clause: (finally_clause block: (block statements: (_) @finalizer)))
(using_statement) @statement.resource
(using_statement await: "await" @async)
(using_statement resources: (_) @resources)
(using_statement body: (block statements: (_) @statements))
(using_statement body: (_) @statements)
(lock_statement) @statement.lock
(lock_statement expression: (_) @value)
(lock_statement statement: (block statements: (_) @statements))
(lock_statement statement: (_) @statements)
(fixed_statement) @statement.fixed
(fixed_statement variable_declaration: (_) @declaration)
(fixed_statement statement: (block statements: (_) @statements))
(fixed_statement statement: (_) @statements)

; ── argument ──────────────────────────────────────────────────────────────────────
(named_argument) @argument.named
(named_argument name: (_) @parameter)
(reference_argument mode: "ref") @argument.input_output
(reference_argument mode: "out") @argument.output
(reference_argument mode: "in") @argument.input

; ── expression ────────────────────────────────────────────────────────────────────
(invocation_expression) @expression.call
(invocation_expression function: (_) @callee)
(invocation_expression function: (generic_name type: (_) @callee type_argument_list: (type_argument_list types: (_) @typeArguments)))
(invocation_expression function: (member_access_expression)) @expression.call.member
(invocation_expression arguments: (argument_list argument: (_) @arguments))
(member_access_expression operator: ".") @expression.member
(member_access_expression operator: "->") @expression.member.pointer
(member_access_expression expression: (_) @object)
(member_access_expression name: (_) @property)
(conditional_access_expression_member) @expression.member
(conditional_access_expression_member condition: (_) @object)
(conditional_access_expression_member "?" @optionalChain)
(conditional_access_expression_member (member_binding_expression name: (_) @property))
(conditional_access_expression_subscript) @expression.subscript
(conditional_access_expression_subscript condition: (_) @object)
(conditional_access_expression_subscript "?" @optionalChain)
(conditional_access_expression_subscript (element_binding_expression (arguments item: (_) @index)))
(element_access_expression) @expression.subscript
(element_access_expression expression: (_) @object)
(element_access_expression subscript: (bracketed_argument_list (arguments item: (_) @index)))
(element_binding_expression) @expression.subscript.implicit
(element_binding_expression (arguments item: (_) @index))
(parenthesized_expression) @expression.parenthesized
(parenthesized_expression non_lvalue_expression: (_) @expression)
(parenthesized_lvalue_expression) @expression.parenthesized
(parenthesized_lvalue_expression (lvalue_expression) @expression)
(lambda_expression) @expression.lambda
(lambda_expression static: "static" @static)
(lambda_expression async: "async" @async)
(lambda_expression parameters: (parameter_list element: (_)* @parameters))
(lambda_expression attribute_lists: (_) @attributes)
(lambda_expression type: (_) @returnType)
(lambda_expression parameters: (identifier) @parameters)
(lambda_expression body: (block statements: (_) @statements))
(lambda_expression body: (_) @body)
(anonymous_method_expression) @expression.function
(anonymous_method_expression static: "static" @static)
(anonymous_method_expression async: "async" @async)
(anonymous_method_expression parameters: (parameter_list element: (_)* @parameters))
(anonymous_method_expression block: (block statements: (_) @statements))
(conditional_expression) @expression.conditional
(switch_expression) @expression.switch
(switch_expression expression: (_) @value)
(switch_expression (switch_expression_arms item: (_) @cases))
(cast_expression) @expression.cast
(cast_expression value: (_) @expression)
(as_expression) @expression.cast.conditional
(as_expression left: (_) @expression)
(as_expression right: (_) @type)
(is_expression) @expression.binary.membership.instanceof
(checked_expression "checked") @expression.checked
(checked_expression "unchecked") @expression.unchecked
(await_expression) @expression.await
(yield_statement_return) @expression.yield
(throw_expression) @expression.throw
(ref_expression) @expression.reference
(ref_expression expression: (_) @argument)
(declaration_expression) @expression.declaration
(with_expression) @expression.with
(with_expression expression: (_) @object)
(with_expression (with_initializers item: (_) @fields))
(with_initializer) @element.struct.field
(with_initializer identifier: (_) @name)
(with_initializer expression: (_) @value)
(range_expression) @expression.range.exclusive
(range_expression expression1: (_) @start)
(range_expression expression2: (_) @end)
(query_expression) @expression.comprehension.query
(query_expression clauses: (_) @clauses)
(query_expression body: (_) @body)
(query_expression continuations: (_) @continuations)
(object_creation_expression) @expression.call.construct
(object_creation_expression type: (_) @callee)
(object_creation_expression arguments: (argument_list argument: (_) @arguments))
(object_creation_expression initializer: (initializer_expression (expressions item: (_) @initializers)))
(implicit_object_creation_expression) @expression.call.construct.inferred
(implicit_object_creation_expression argument_list: (argument_list argument: (_) @arguments))
(implicit_object_creation_expression initializer_expression: (initializer_expression (expressions item: (_) @initializers)))
(anonymous_object_creation_expression) @expression.collection.object
(anonymous_object_creation_expression (anonymous_object_member_declarators item: (_) @properties))
(anonymous_object_member_declarator_arm) @element.pair
(anonymous_object_member_declarator_arm name: (_) @key)
(collection_expression) @expression.collection.list
(collection_expression (collection_elements item: (_) @elements))
(collection_element (_) @element)
(expression_element (_) @element)
(spread_element) @element.spread
(array_creation_expression) @expression.collection.list
(array_creation_expression type: (array_type element: (_) @type))
(array_creation_expression type: (array_type rank: (array_rank_specifier expressions: (_) @lengths)))
(array_creation_expression type: (array_type dimensions: (_) @dimensions))
(array_creation_expression initializer_expression: (initializer_expression (expressions item: (_) @elements)))
(implicit_array_creation_expression) @expression.collection.list.inferred
(implicit_array_creation_expression rank: (array_rank_specifier expressions: (_) @lengths))
(implicit_array_creation_expression initializer_expression: (initializer_expression (expressions item: (_) @elements)))
(stackalloc_expression) @expression.collection.list.stack_allocated
(stackalloc_expression type: (array_type element: (_) @type))
(stackalloc_expression type: (array_type rank: (array_rank_specifier expressions: (_) @lengths)))
(stackalloc_expression type: (array_type dimensions: (_) @dimensions))
(stackalloc_expression initializer_expression: (initializer_expression (expressions item: (_) @elements)))
(implicit_stackalloc_expression) @expression.collection.list.stack_allocated
(implicit_stackalloc_expression initializer_expression: (initializer_expression (expressions item: (_) @elements)))
(initializer_expression) @expression.collection.list.bare
(initializer_expression (expressions item: (_) @elements))
(tuple_expression) @expression.collection.tuple
(tuple_expression elements: (_) @elements)
(sizeof_expression) @expression.unary.sizeof
(sizeof_expression type: (_) @argument)
(makeref_expression) @expression.makeref
(reftype_expression) @expression.reftype
(refvalue_expression) @expression.refvalue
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
(binary_expression operator: "|") @expression.binary.bitwise.or
(binary_expression operator: "^") @expression.binary.bitwise.xor
(binary_expression operator: "&&") @expression.binary.logical.and
(binary_expression operator: "||") @expression.binary.logical.or
(binary_expression operator: "??") @expression.binary.coalesce
(binary_expression left: (_) @operand operator: "<<" right: (_) @count) @expression.binary.shift.left
(binary_expression left: (_) @operand operator: ">>" right: (_) @count) @expression.binary.shift.right
(binary_expression left: (_) @operand operator: ">>>" right: (_) @count) @expression.binary.shift.right_unsigned
(prefix_unary_expression_operator) @expression.unary
(prefix_unary_expression_operator expression: (_) @argument)
(prefix_unary_expression_operator operator: "-") @expression.unary.negation
(prefix_unary_expression_operator operator: "+") @expression.unary.plus
(prefix_unary_expression_operator operator: "!") @expression.unary.not
(prefix_unary_expression_operator operator: "~") @expression.unary.bitwise_not
(prefix_unary_expression_operator operator: "^") @expression.unary.from_end
(prefix_unary_expression_reference) @expression.reference.raw
(prefix_unary_expression_reference expression: (_) @argument)
(prefix_unary_expression_update) @expression.update.prefix
(prefix_unary_expression_update operator: "++") @expression.update.increment
(prefix_unary_expression_update operator: "--") @expression.update.decrement
(prefix_unary_expression_update expression: (_) @argument)
(pointer_indirection_expression) @expression.unary.deref
(pointer_indirection_expression expression: (_) @argument)
(postfix_unary_expression_update) @expression.update
(postfix_unary_expression_update operator: "++") @expression.update.increment
(postfix_unary_expression_update operator: "--") @expression.update.decrement
(postfix_unary_expression_update expression: (_) @argument)
(postfix_unary_expression_non_null) @expression.cast.non_null
(assignment_expression operator: "=") @expression.assignment
(assignment_expression operator: "+=") @expression.assignment.compound.add
(assignment_expression operator: "-=") @expression.assignment.compound.subtract
(assignment_expression operator: "*=") @expression.assignment.compound.multiply
(assignment_expression operator: "/=") @expression.assignment.compound.divide
(assignment_expression operator: "%=") @expression.assignment.compound.modulo
(assignment_expression operator: "&=") @expression.assignment.compound.bitwise_and
(assignment_expression operator: "|=") @expression.assignment.compound.bitwise_or
(assignment_expression operator: "^=") @expression.assignment.compound.bitwise_xor
(assignment_expression operator: "<<=") @expression.assignment.compound.shift_left
(assignment_expression operator: ">>=") @expression.assignment.compound.shift_right
(assignment_expression operator: ">>>=") @expression.assignment.compound.shift_right_unsigned
(assignment_expression operator: "??=") @expression.assignment.compound.coalesce

; ── pattern ───────────────────────────────────────────────────────────────────────
(constant_pattern expression: (_) @element)
(declaration_pattern) @pattern.declaration.variable
(declaration_pattern type: (_) (_) @name)
(var_pattern) @pattern.declaration.variable
(var_pattern (_) @name)
(type_pattern) @pattern.instanceof
(relational_pattern "<") @pattern.expression.binary.comparison.less
(relational_pattern "<=") @pattern.expression.binary.comparison.less_equal
(relational_pattern ">") @pattern.expression.binary.comparison.greater
(relational_pattern ">=") @pattern.expression.binary.comparison.greater_equal
(relational_pattern expression: (_) @right)
(and_pattern) @pattern.expression.binary.logical.and
(or_pattern) @pattern.expression.binary.logical.or
(negated_pattern) @pattern.expression.unary.not
(negated_pattern pattern: (_) @argument)
(parenthesized_pattern) @pattern.expression.parenthesized
(parenthesized_pattern_with_designation) @pattern.expression.call.construct
(parenthesized_pattern_with_designation pattern: (_) @arguments)
(parenthesized_pattern_with_designation pattern: (_) (_) @name)
((recursive_pattern !positional_pattern_clause property_pattern_clause: (_)) @pattern.expression.call.construct)
((recursive_pattern positional_pattern_clause: (_)) @pattern.expression.call.construct)
(recursive_pattern positional_pattern_clause: (positional_pattern_clause (subpattern) @arguments))
(recursive_pattern property_pattern_clause: (property_pattern_clause (subpatterns item: (_) @fields)))
(recursive_pattern variable_designation: (_) @name)
((subpattern member: (_)) @pattern.element.struct.field)
(subpattern member: (_) @member)
(subpattern member: (_) pattern: (_) @pattern)
(subpattern pattern: (_) @element)
(list_pattern) @pattern.expression.collection.list
(list_pattern elements: (list_pattern_elements item: (_) @elements))
(list_pattern (variable_designation) @name)
(slice_pattern) @pattern.element.spread
(tuple_pattern) @pattern.expression.collection.tuple
(tuple_pattern elements: (_) @elements)
(parenthesized_variable_designation) @pattern.expression.collection.tuple
(parenthesized_variable_designation variable_designation: (_) @elements)
(discard) @pattern.wildcard

; ── type ──────────────────────────────────────────────────────────────────────────
(predefined_type) @type.primitive
((predefined_type) @type.primitive.boolean (#eq? @type.primitive.boolean "bool"))
((predefined_type) @type.primitive.integral.int8 (#eq? @type.primitive.integral.int8 "sbyte"))
((predefined_type) @type.primitive.integral.int8 (#eq? @type.primitive.integral.int8 "byte"))
((predefined_type) @type.primitive.integral.int16 (#eq? @type.primitive.integral.int16 "short"))
((predefined_type) @type.primitive.integral.int16 (#eq? @type.primitive.integral.int16 "ushort"))
((predefined_type) @type.primitive.integral.int32 (#eq? @type.primitive.integral.int32 "int"))
((predefined_type) @type.primitive.integral.int32 (#eq? @type.primitive.integral.int32 "uint"))
((predefined_type) @type.primitive.integral.int64 (#eq? @type.primitive.integral.int64 "long"))
((predefined_type) @type.primitive.integral.int64 (#eq? @type.primitive.integral.int64 "ulong"))
((predefined_type) @type.primitive.integral.size (#eq? @type.primitive.integral.size "nint"))
((predefined_type) @type.primitive.integral.size (#eq? @type.primitive.integral.size "nuint"))
((predefined_type) @type.primitive.character (#eq? @type.primitive.character "char"))
((predefined_type) @type.primitive.floating.float32 (#eq? @type.primitive.floating.float32 "float"))
((predefined_type) @type.primitive.floating.float64 (#eq? @type.primitive.floating.float64 "double"))
((predefined_type) @type.primitive.decimal (#eq? @type.primitive.decimal "decimal"))
((predefined_type) @type.primitive.string (#eq? @type.primitive.string "string"))
((predefined_type) @type.primitive.object (#eq? @type.primitive.object "object"))
((predefined_type) @type.primitive.void (#eq? @type.primitive.void "void"))
(implicit_type) @type.inferred
(array_type) @type.expression.collection.list
(array_type rank: (array_rank_specifier expressions: (_) @lengths))
(array_type dimensions: (_) @dimensions)
(array_rank_specifier) @type.element.dimension
(array_rank_specifier expressions: (_) @lengths)
(nullable_type) @type.expression.instantiation.nullable
(pointer_type) @type.expression.reference.raw
(ref_type) @type.expression.reference
(ref_type readonly: "readonly" @readonly)
(scoped_type) @type.scoped
(tuple_type) @type.expression.collection.tuple
(tuple_type tuple_element: (_) @elements)
((tuple_element name: (_)) @type.element.tuple.member)
(tuple_element type: (_) @element)
(function_pointer_type) @type.expression.function.pointer
(function_pointer_type calling_convention: (_) @callingConvention)
(function_pointer_type (function_pointer_parameter) @parameters)
(function_pointer_type returns: (_) @returnType)
(function_pointer_parameter) @declaration.parameter
(function_pointer_parameter "ref") @declaration.parameter.input_output
(function_pointer_parameter "out") @declaration.parameter.output
(function_pointer_parameter "in") @declaration.parameter.input
(generic_name) @type.expression.instantiation
(generic_name type: (_) @type)
(generic_name type_argument_list: (type_argument_list types: (_) @typeArguments))

; ── literal ───────────────────────────────────────────────────────────────────────
(integer_literal_decimal) @literal.number.integer
(integer_literal_hex) @literal.number.integer.hex
(integer_literal_binary) @literal.number.integer.binary
(real_literal_point) @literal.number.float
(real_literal_suffixed) @literal.number.float
(real_literal_leading_point) @literal.number.float.leading_point
(real_literal_scientific) @literal.number.float.scientific
((boolean_literal) @literal.boolean.true (#eq? @literal.boolean.true "true") (#set! value true))
((boolean_literal) @literal.boolean.false (#eq? @literal.boolean.false "false") (#set! value false))
(null_literal) @literal.null
(character_literal) @literal.character
((character_literal_escaped) @literal.character (#set! part "literal.string.escape"))
(string_literal) @literal.string
((string_literal string_literal_encoding: _ @dropped) (#set! reason "the path tells a string of bytes"))
((string_literal string_literal_encoding: (_)) @literal.string.bytes)
(string_literal_content) @literal.string.text
(escape_sequence) @literal.string.escape
(verbatim_string_literal_text) @literal.string.verbatim
(verbatim_string_literal_bytes) @literal.string.bytes.verbatim
((verbatim_string_literal_bytes encoding: _ @dropped) (#set! reason "the path tells a string of bytes"))
(raw_string_literal) @literal.string.raw
((raw_string_literal (raw_string_literal_text)) @literal.string.bytes.raw)
(raw_string_literal raw_string_content: (_) @value)
((raw_string_literal raw_string_start: _ @dropped) (#set! reason "the marks around a string are no part of it"))
((raw_string_literal raw_string_end: _ @dropped) (#set! reason "the marks around a string are no part of it"))
((raw_string_literal (raw_string_literal_text) @dropped) (#set! reason "the path tells a string of bytes"))
(raw_string_content) @literal.string.text
(interpolated_string_expression_regular) @literal.string.interpolated
(interpolated_string_expression_regular interpolated_string_contents: (_) @elements)
(interpolated_string_expression_verbatim) @literal.string.interpolated.verbatim
(interpolated_string_expression_verbatim interpolated_verbatim_string_contents: (_) @elements)
((interpolated_string_expression_verbatim interpolation_verbatim_start: _ @dropped) (#set! reason "the path tells the kind of string"))
(interpolated_string_expression_raw) @literal.string.interpolated.raw
(interpolated_string_expression_raw interpolated_raw_string_contents: (_) @elements)
((interpolated_string_expression_raw interpolation_raw_start: _ @dropped) (#set! reason "the path tells the kind of string"))
((interpolated_string_expression_raw interpolation_start_quote: _ @dropped) (#set! reason "the marks around a string are no part of it"))
((interpolated_string_expression_raw interpolation_end_quote: _ @dropped) (#set! reason "the marks around a string are no part of it"))
(string_content) @literal.string.text
(interpolation) @expression.interpolation
((interpolation interpolation_open_brace: _ @dropped) (#set! reason "the marks around an interpolation are no part of it"))
((interpolation interpolation_close_brace: _ @dropped) (#set! reason "the marks around an interpolation are no part of it"))
(interpolation interpolation_alignment_clause: (interpolation_alignment_clause expression: (_) @alignment))
(interpolation interpolation_format_clause: (_) @formatSpec)
(interpolation_format_clause) @expression.interpolation.format
(interpolation_format_clause elements: (_) @elements)
(typeof_expression) @literal.class
(default_expression) @literal.default

; ── identifier ────────────────────────────────────────────────────────────────────
(identifier) @identifier.simple
(qualified_name) @identifier.qualified
(alias_qualified_name) @identifier.qualified.alias
"this" @identifier.receiver
"base" @identifier.super

; ── attribute ─────────────────────────────────────────────────────────────────────
(attribute) @attribute
(attribute name: (_) @path)
(attribute attribute_argument_list: (attribute_argument_list attribute_argument: (_) @arguments))
(named_attribute_argument) @argument.named
(named_attribute_argument name: (_) @parameter)
(positional_attribute_argument) @argument.positional
(positional_attribute_argument name: (_) @parameter)
(attribute_list_plain attributes: (_) @element)
; A list with a target is on that part of the declaration, not on the declaration itself.
(attribute_list_targeted) @attribute.list.Member
((attribute_list_targeted trailing_comma: _ @dropped) (#set! reason "a comma after the last attribute is layout"))
(global_attribute) @attribute.list.Global
((global_attribute trailing_comma: _ @dropped) (#set! reason "a comma after the last attribute is layout"))

; ── comment ───────────────────────────────────────────────────────────────────────
(comment_arm1) @comment.line
(comment_arm2) @comment.block
((comment_arm1) @comment.line.doc (#match? @comment.line.doc "^///([^/]|$)"))
((comment_arm2) @comment.block.doc (#match? @comment.block.doc "^/\\*\\*[^*/]"))

; ── directive ─────────────────────────────────────────────────────────────────────

; ── unclaimed (parser artefacts) ──────────────────────────────────────────────────
