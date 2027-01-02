; bindings.scm — java: which java node is which vocabulary kind, and which slot is which member.
; How `semmetree tool bindings-inventory` reads a pattern: docs/glossary/packages-tools-src-inventory.md
; (`readBindings` for the captures, `derive` for the members a claim takes from its slots).
; Names and nesting follow javac's trees and the JLS.

; ── file ───────────────────────────────────────────────────────────────────────
(program) @file
(program package: (package_declaration name: (_) @package))
(program package: (package_declaration attributes: (_) @attributes))
(program toplevel_statements: (_) @statements)

; ── declaration: types ─────────────────────────────────────────────────────────
(class_declaration) @declaration.type.class
((class_declaration (modifiers "public")) @declaration.type.class.public)
((class_declaration (modifiers "protected")) @declaration.type.class.protected.internal)
((class_declaration (modifiers "private")) @declaration.type.class.private)
(class_declaration superclass: (_) @extends)
(class_declaration interfaces: (_) @implements)
(class_declaration permits: (_) @permitting)
(class_declaration type_parameters: (_) @typeParameters)
(class_declaration body: (class_body class_body_declarations: (_) @members))
(class_declaration (modifiers [(annotation) (marker_annotation)] @attributes))
(class_declaration (modifiers "abstract" @abstract))
(class_declaration (modifiers "final" @final))
(class_declaration (modifiers "static" @static))
(class_declaration (modifiers "strictfp" @strictfp))
(class_declaration (modifiers "sealed" @sealed))
(class_declaration (modifiers "non-sealed" @nonSealed))
(record_declaration) @declaration.type.class.record
((record_declaration (modifiers "public")) @declaration.type.class.record.public)
((record_declaration (modifiers "protected")) @declaration.type.class.record.protected.internal)
((record_declaration (modifiers "private")) @declaration.type.class.record.private)
(record_declaration interfaces: (_) @implements)
(record_declaration type_parameters: (_) @typeParameters)
(record_declaration parameters: (formal_parameters (formal_parameters_elements item: (_) @parameters)))
(record_declaration body: (class_body class_body_declarations: (_) @members))
(record_declaration (modifiers [(annotation) (marker_annotation)] @attributes))
(record_declaration (modifiers "strictfp" @strictfp))
((record_declaration (modifiers ["final" "static"] @dropped)) (#set! reason "a record is final, and a nested one static, whether or not it says so"))
(interface_declaration) @declaration.type.interface
((interface_declaration (modifiers "public")) @declaration.type.interface.public)
((interface_declaration (modifiers "protected")) @declaration.type.interface.protected.internal)
((interface_declaration (modifiers "private")) @declaration.type.interface.private)
(interface_declaration extends_interfaces: (_) @extends)
(interface_declaration permits: (_) @permitting)
(interface_declaration type_parameters: (_) @typeParameters)
(interface_declaration body: (interface_body elements: (_) @members))
(interface_declaration (modifiers [(annotation) (marker_annotation)] @attributes))
(interface_declaration (modifiers "strictfp" @strictfp))
(interface_declaration (modifiers "sealed" @sealed))
(interface_declaration (modifiers "non-sealed" @nonSealed))
((interface_declaration (modifiers ["abstract" "static"] @dropped)) (#set! reason "an interface is abstract, and a nested one static, whether or not it says so"))
(annotation_type_declaration) @declaration.type.interface.annotation
((annotation_type_declaration (modifiers "public")) @declaration.type.interface.annotation.public)
((annotation_type_declaration (modifiers "protected")) @declaration.type.interface.annotation.protected.internal)
((annotation_type_declaration (modifiers "private")) @declaration.type.interface.annotation.private)
(annotation_type_declaration body: (annotation_type_body elements: (_) @members))
(annotation_type_declaration (modifiers [(annotation) (marker_annotation)] @attributes))
(annotation_type_declaration (modifiers "strictfp" @strictfp))
((annotation_type_declaration (modifiers ["abstract" "static"] @dropped)) (#set! reason "an annotation interface is abstract, and a nested one static, whether or not it says so"))
(enum_declaration) @declaration.type.enum
((enum_declaration (modifiers "public")) @declaration.type.enum.public)
((enum_declaration (modifiers "protected")) @declaration.type.enum.protected.internal)
((enum_declaration (modifiers "private")) @declaration.type.enum.private)
(enum_declaration interfaces: (_) @implements)
(enum_declaration body: (enum_body (enum_constants item: (_) @members)))
(enum_declaration body: (enum_body enum_body_declarations: (enum_body_declarations class_body_declarations: (_) @members)))
(enum_declaration (modifiers [(annotation) (marker_annotation)] @attributes))
(enum_declaration (modifiers "strictfp" @strictfp))
((enum_declaration (modifiers "static" @dropped)) (#set! reason "a nested enum is static whether or not it says so"))
(enum_constant) @declaration.member.enum_member
(enum_constant arguments: (argument_list expression: (_) @arguments))
(enum_constant body: (class_body class_body_declarations: (_) @members))
(enum_constant (modifiers [(annotation) (marker_annotation)] @attributes))

; ── declaration: methods and constructors ──────────────────────────────────────
; A method without a body is a signature, a native one included: its body stands elsewhere.
(method_declaration) @declaration.member.method
((method_declaration (modifiers "abstract" "public") !body) @declaration.member.method.signature.abstract.public)
((method_declaration (modifiers "abstract" "protected") !body) @declaration.member.method.signature.abstract.protected.internal)
((method_declaration (modifiers "abstract") !body) @declaration.member.method.signature.abstract)
((method_declaration (modifiers "static" "public") !body) @declaration.member.method.signature.static.public)
((method_declaration (modifiers "static" "public" "native") !body) @declaration.member.method.signature.static.extern.public)
((method_declaration (modifiers "static" "protected") !body) @declaration.member.method.signature.static.protected.internal)
((method_declaration (modifiers "static" "protected" "native") !body) @declaration.member.method.signature.static.extern.protected.internal)
((method_declaration (modifiers "static" "private") !body) @declaration.member.method.signature.static.private)
((method_declaration (modifiers "static" "private" "native") !body) @declaration.member.method.signature.static.extern.private)
((method_declaration (modifiers "static") !body) @declaration.member.method.signature.static)
((method_declaration (modifiers "static" "native") !body) @declaration.member.method.signature.static.extern)
((method_declaration (modifiers "public") !body) @declaration.member.method.signature.public)
((method_declaration (modifiers "public" "native") !body) @declaration.member.method.signature.extern.public)
((method_declaration (modifiers "protected") !body) @declaration.member.method.signature.protected.internal)
((method_declaration (modifiers "protected" "native") !body) @declaration.member.method.signature.extern.protected.internal)
((method_declaration (modifiers "private") !body) @declaration.member.method.signature.private)
((method_declaration (modifiers "private" "native") !body) @declaration.member.method.signature.extern.private)
((method_declaration !body) @declaration.member.method.signature)
((method_declaration (modifiers "native") !body) @declaration.member.method.signature.extern)
((method_declaration (modifiers "static" "public") body: (block)) @declaration.member.method.static.public)
((method_declaration (modifiers "static" "protected") body: (block)) @declaration.member.method.static.protected.internal)
((method_declaration (modifiers "static" "private") body: (block)) @declaration.member.method.static.private)
((method_declaration (modifiers "static") body: (block)) @declaration.member.method.static)
((method_declaration (modifiers "public") body: (block)) @declaration.member.method.public)
((method_declaration (modifiers "protected") body: (block)) @declaration.member.method.protected.internal)
((method_declaration (modifiers "private") body: (block)) @declaration.member.method.private)
(method_declaration type: (_) @returnType)
(method_declaration type_parameters: (_) @typeParameters)
(method_declaration annotations: (_) @attributes)
(method_declaration parameters: (formal_parameters (formal_parameters_elements item: (_) @parameters)))
(method_declaration parameters: (formal_parameters (formal_parameters_elements . (receiver_parameter) @receiver)))
(method_declaration dimensions: (dimensions (dimension) @dimensions))
(method_declaration thrown: (_) @thrown)
(method_declaration body: (block statements: (_) @statements))
(method_declaration (modifiers [(annotation) (marker_annotation)]* @attributes))
((method_declaration (modifiers "native" @dropped) body: (block)) (#set! reason "javac refuses a body on a native method"))
((method_declaration (modifiers "abstract" "native" @dropped)) (#set! reason "javac refuses native on an abstract method"))
(method_declaration (modifiers "default" @default))
(method_declaration (modifiers "final" @final))
(method_declaration (modifiers "synchronized" @synchronized))
(method_declaration (modifiers "strictfp" @strictfp))
(annotation_type_element_declaration) @declaration.member.method.signature
((annotation_type_element_declaration) (#set! empty parameters))
((annotation_type_element_declaration (modifiers "abstract" "public")) @declaration.member.method.signature.abstract.public)
((annotation_type_element_declaration (modifiers "abstract")) @declaration.member.method.signature.abstract)
((annotation_type_element_declaration (modifiers "public")) @declaration.member.method.signature.public)
(annotation_type_element_declaration type: (_) @returnType)
(annotation_type_element_declaration dimensions: (dimensions (dimension) @dimensions))
(annotation_type_element_declaration value: (_) @defaultValue)
(annotation_type_element_declaration (modifiers [(annotation) (marker_annotation)] @attributes))
(constructor_declaration) @declaration.member.constructor
((constructor_declaration (modifiers "public")) @declaration.member.constructor.public)
((constructor_declaration (modifiers "protected")) @declaration.member.constructor.protected.internal)
((constructor_declaration (modifiers "private")) @declaration.member.constructor.private)
(constructor_declaration type_parameters: (_) @typeParameters)
(constructor_declaration parameters: (formal_parameters (formal_parameters_elements item: (_) @parameters)))
(constructor_declaration parameters: (formal_parameters (formal_parameters_elements . (receiver_parameter) @receiver)))
(constructor_declaration throws: (_) @thrown)
(constructor_declaration body: (constructor_body statements: (_) @statements))
(constructor_declaration (modifiers [(annotation) (marker_annotation)] @attributes))
(compact_constructor_declaration) @declaration.member.constructor.compact
((compact_constructor_declaration (modifiers "public")) @declaration.member.constructor.compact.public)
((compact_constructor_declaration (modifiers "protected")) @declaration.member.constructor.compact.protected.internal)
((compact_constructor_declaration (modifiers "private")) @declaration.member.constructor.compact.private)
(compact_constructor_declaration body: (block statements: (_) @statements))
(compact_constructor_declaration (modifiers [(annotation) (marker_annotation)] @attributes))
(static_initializer) @declaration.member.static_block
(static_initializer body: (block statements: (_) @statements))

; ── declaration: fields, variables, parameters ─────────────────────────────────
(field_declaration) @declaration.member.field
((field_declaration (modifiers "public")) @declaration.member.field.public)
((field_declaration (modifiers "protected")) @declaration.member.field.protected.internal)
((field_declaration (modifiers "private")) @declaration.member.field.private)
(field_declaration type: (_) @type)
(field_declaration (modifiers [(annotation) (marker_annotation)] @attributes))
(field_declaration (modifiers "static" @static))
(field_declaration (modifiers "final" @readonly))
(field_declaration (modifiers "transient" @transient))
(field_declaration (modifiers "volatile" @volatile))
(constant_declaration) @declaration.constant
((constant_declaration (modifiers "public")) @declaration.constant.public)
((constant_declaration (modifiers "private")) @declaration.constant.private)
(constant_declaration type: (_) @type)
(constant_declaration (modifiers [(annotation) (marker_annotation)] @attributes))
((constant_declaration (modifiers ["static" "final"] @dropped)) (#set! reason "an interface's field is static and final whether or not it says so"))
(local_variable_declaration) @declaration.variable
((local_variable_declaration (modifiers "final")) @declaration.variable.constant)
(local_variable_declaration type: (_) @type)
(local_variable_declaration (modifiers [(annotation) (marker_annotation)] @attributes))
(variable_declarator) @declaration.variable
(variable_declarator dimensions: (dimensions (dimension) @dimensions))
(resource_declaration) @declaration.variable
((resource_declaration (modifiers "final")) @declaration.variable.constant)
(resource_declaration dimensions: (dimensions (dimension) @dimensions))
(resource_declaration (modifiers [(annotation) (marker_annotation)] @attributes))
(enhanced_for_variable) @declaration.variable
((enhanced_for_variable (modifiers "final")) @declaration.variable.constant)
(enhanced_for_variable dimensions: (dimensions (dimension) @dimensions))
(enhanced_for_variable (modifiers [(annotation) (marker_annotation)] @attributes))
(formal_parameter) @declaration.parameter
((formal_parameter (modifiers "final")) @declaration.parameter.constant)
(formal_parameter type: (_) @type)
(formal_parameter dimensions: (dimensions (dimension) @dimensions))
(formal_parameter (modifiers [(annotation) (marker_annotation)] @attributes))
(spread_parameter) @declaration.parameter.variadic
((spread_parameter (modifiers "final")) @declaration.parameter.variadic.constant)
(spread_parameter unannotated_type: (_) @type)
(spread_parameter annotations: (_) @attributes)
(spread_parameter (modifiers [(annotation) (marker_annotation)] @attributes))
(receiver_parameter) @declaration.parameter.receiver
(receiver_parameter unannotated_type: (_) @type)
(receiver_parameter annotations: (_) @attributes)
(type_parameter) @declaration.type_parameter
(type_parameter identifier: (_) @name)
(type_parameter annotations: (_) @attributes)
(type_parameter type_bound: (_) @bounds)

; ── declaration: modules ───────────────────────────────────────────────────────
(module_declaration) @declaration.module
(module_declaration open: "open" @reflective)
(module_declaration annotations: (_) @attributes)
(module_declaration body: (module_body module_directives: (_) @statements))
(requires_module_directive) @clause.module.requires
(requires_module_directive modifiers: (requires_modifier "transitive" @transitive))
(requires_module_directive modifiers: (requires_modifier "static" @static))
(exports_module_directive) @clause.module.exports
(opens_module_directive) @clause.module.opens
(uses_module_directive) @clause.module.uses
(uses_module_directive type: (_) @service)
(provides_module_directive) @clause.module.provides
(provides_module_directive provided: (_) @service)
(provides_module_directive provider: (_) @providers)

; ── clause ─────────────────────────────────────────────────────────────────────
(catch_clause) @clause.catch
(catch_clause parameter: (catch_formal_parameter name: (_) @name))
(catch_clause parameter: (catch_formal_parameter type: (_) @type))
(catch_clause parameter: (catch_formal_parameter (modifiers "final" @final)))
(catch_clause parameter: (catch_formal_parameter (modifiers [(annotation) (marker_annotation)] @attributes)))
(catch_clause body: (block statements: (_) @statements))
(default_case_label) @clause.case.label.default
(switch_block_statement_group) @clause.case.switch
(switch_block_statement_group switch_label: (case_label_constant labels: (_)* @labels default_label: (_)? @labels))
(switch_block_statement_group switch_label: (case_label_pattern labels: (_)* @labels))
(switch_block_statement_group switch_label: (default_case_label) @labels)
(switch_block_statement_group switch_label: (case_label_pattern (guard expression: (_) @guard)))
(switch_statement_rule) @clause.case.switch.rule
(switch_statement_rule switch_label: (case_label_constant labels: (_)* @labels default_label: (_)? @labels))
(switch_statement_rule switch_label: (case_label_pattern labels: (_)* @labels))
(switch_statement_rule switch_label: (default_case_label) @labels)
(switch_statement_rule switch_label: (case_label_pattern (guard expression: (_) @guard)))
(switch_statement_rule body: (block statements: (_) @statements))
(switch_statement_rule body: [(expression_statement) (throw_statement)] @statements)
(switch_expression_rule) @clause.case.switch.rule
(switch_expression_rule switch_label: (case_label_constant labels: (_)* @labels default_label: (_)? @labels))
(switch_expression_rule switch_label: (case_label_pattern labels: (_)* @labels))
(switch_expression_rule switch_label: (default_case_label) @labels)
(switch_expression_rule switch_label: (case_label_pattern (guard expression: (_) @guard)))
(switch_expression_rule body: (block statements: (_) @statements))
(switch_expression_rule body: (throw_statement) @statements)
(switch_expression_rule body: (_) @body)

; ── statement ──────────────────────────────────────────────────────────────────
(import_declaration) @statement.import
(import_declaration static: "static" @static)
(module_import_declaration) @statement.import.module
(asterisk) @declaration.import.wildcard
(block) @statement.block
(expression_statement expression: (_) @element)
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
(for_statement initializers: (local_variable_declaration) @initializers)
(for_statement initializers: (for_statement_expressions init: (_) @initializers))
(for_statement update: (_) @increments)
(for_statement body: (block statements: (_) @statements))
(for_statement body: (_) @statements)
(enhanced_for_statement) @statement.loop.for_each
(enhanced_for_statement variable: (_) @target)
(enhanced_for_statement value: (_) @iterable)
(enhanced_for_statement body: (block statements: (_) @statements))
(enhanced_for_statement body: (_) @statements)
(switch_statement) @statement.switch
(switch_statement value: (parenthesized_expression expression: (_) @value))
(switch_statement body: (switch_statement_block (_) @cases))
(return_statement) @statement.return
(break_statement) @statement.break
(break_statement identifier: (_) @label)
(yield_statement) @statement.break.yield
(yield_statement expression: (_) @expression)
(continue_statement) @statement.continue
(continue_statement identifier: (_) @label)
(labeled_statement) @statement.labeled
(labeled_statement identifier: (_) @label)
(labeled_statement statement: (_) @body)
(throw_statement) @statement.throw
(try_statement_catches) @statement.try
(try_statement_catches body: (block statements: (_) @statements))
(try_statement_catches (catch_clause)* @handlers)
(try_statement_finally) @statement.try
(try_statement_finally body: (block statements: (_) @statements))
(try_statement_finally (catch_clause)* @handlers)
(try_statement_finally (finally_clause body: (block statements: (_) @finalizer)))
(try_with_resources_statement) @statement.resource
(try_with_resources_statement resources: (resource_specification (resources item: (_) @resources)))
(try_with_resources_statement body: (block statements: (_) @statements))
(try_with_resources_statement (catch_clause)* @handlers)
(try_with_resources_statement finally_clause: (finally_clause body: (block statements: (_) @finalizer)))
(synchronized_statement) @statement.lock
(synchronized_statement value: (parenthesized_expression expression: (_) @value))
(synchronized_statement body: (block statements: (_) @statements))
(assert_statement) @statement.assert
(assert_statement condition: (_) @condition)
(assert_statement message: (_) @message)

; ── expression ─────────────────────────────────────────────────────────────────
(method_invocation) @expression.call
(method_invocation callee: (_) @callee)
(method_invocation callee: (method_invocation_member) @callee)
(method_invocation callee: (method_invocation_member object: (_))) @expression.call.member
(method_invocation callee: (method_invocation_member type_arguments: (_) @typeArguments))
(field_access) @expression.member
(field_access field: (_) @property)
(method_invocation_member) @expression.member
(method_invocation_member name: (_) @property)
((method_invocation_member type_arguments: (_) @dropped) (#set! reason "a call's type arguments read on the call, as javac places them"))
(explicit_constructor_invocation_unqualified) @expression.call
(explicit_constructor_invocation_unqualified constructor: (_) @callee)
(explicit_constructor_invocation_qualified) @expression.call.member
(explicit_constructor_invocation_qualified callee: (qualified_super_constructor) @callee)
(explicit_constructor_invocation_qualified callee: (qualified_super_constructor type_arguments: (_) @typeArguments))
(qualified_super_constructor) @expression.member
(qualified_super_constructor constructor: (_) @property)
((qualified_super_constructor type_arguments: (_) @dropped) (#set! reason "a call's type arguments read on the call, as javac places them"))
(qualified_super) @expression.member
(qualified_super field: (super) @property)
(qualified_this) @expression.member
(qualified_this field: (this) @property)
(method_reference) @expression.member_reference
(method_reference name: (_) @method)
(method_reference object: (_) @object)
(array_access) @expression.subscript
(array_access array: (_) @object)
(parenthesized_expression) @expression.parenthesized
(lambda_expression) @expression.lambda
(lambda_expression parameters: (identifier) @parameters)
(lambda_expression parameters: (inferred_parameters element: (_)* @parameters))
(lambda_expression parameters: (formal_parameters (formal_parameters_elements item: (_)* @parameters)?))
(lambda_expression body: (block statements: (_) @statements))
(lambda_expression body: (_) @body)
(ternary_expression) @expression.conditional
(switch_expression) @expression.switch
(switch_expression value: (parenthesized_expression expression: (_) @value))
(switch_expression body: (switch_expression_block (_) @cases))
(cast_expression) @expression.cast
(cast_expression value: (_) @expression)
(instanceof_expression) @expression.binary.membership.instanceof
(object_creation_expression (_) @element)
(unqualified_object_creation_expression) @expression.call.construct
(unqualified_object_creation_expression type: (_) @callee)
(unqualified_object_creation_expression arguments: (argument_list expression: (_) @arguments))
(unqualified_object_creation_expression annotations: (_) @attributes)
(unqualified_object_creation_expression body: (class_body class_body_declarations: (_) @members))
(object_creation_expression_qualified) @expression.call.construct
(object_creation_expression_qualified primary_expression: (_) @object)
(object_creation_expression_qualified type: (_) @callee)
(object_creation_expression_qualified arguments: (argument_list expression: (_) @arguments))
(object_creation_expression_qualified annotations: (_) @attributes)
(object_creation_expression_qualified body: (class_body class_body_declarations: (_) @members))
(array_creation_expression) @expression.collection.list
(array_creation_expression annotations: (_) @attributes)
(array_creation_expression lengths: (_) @lengths)
(array_creation_expression dimensions: (dimensions (dimension) @dimensions))
(array_creation_expression value: (array_initializer (variable_initializers item: (_) @elements)))
((dimensions_expr annotations: (_) expression: (_) @length) @type.element.dimension (#set! claim type.element.dimension))
(dimensions_expr annotations: (_) @attributes)
((dimensions_expr annotations: (_)* @dropped expression: (_) @element) (#set! reason "a length with annotations reads as a dimension that holds it; one without reads as its expression"))
(array_initializer) @expression.collection.list
(array_initializer (variable_initializers item: (_) @elements))
(template_expression) @expression.call.template
(template_expression template_processor: (_) @callee)
(template_expression template_argument: (_) @arguments)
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
(binary_expression left: (_) @operand operator: "<<" right: (_) @count) @expression.binary.shift.left
(binary_expression left: (_) @operand operator: ">>" right: (_) @count) @expression.binary.shift.right
(binary_expression left: (_) @operand operator: ">>>" right: (_) @count) @expression.binary.shift.right_unsigned
(binary_expression operator: "&&") @expression.binary.logical.and
(binary_expression operator: "||") @expression.binary.logical.or
(unary_expression) @expression.unary
(unary_expression operand: (_) @argument)
(unary_expression operator: "-") @expression.unary.negation
(unary_expression operator: "+") @expression.unary.plus
(unary_expression operator: "!") @expression.unary.not
(unary_expression operator: "~") @expression.unary.bitwise_not
(update_expression_prefix) @expression.update.prefix
(update_expression_prefix expression: (_) @argument)
(update_expression_postfix) @expression.update
(update_expression_postfix expression: (_) @argument)
(update_expression_prefix operator: "++") @expression.update.increment
(update_expression_postfix operator: "++") @expression.update.increment
(update_expression_prefix operator: "--") @expression.update.decrement
(update_expression_postfix operator: "--") @expression.update.decrement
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

; ── pattern ────────────────────────────────────────────────────────────────────
(pattern (_) @element)
(record_pattern) @pattern.expression.call.construct
(record_pattern type: (_) @type)
(record_pattern arguments: (_) @arguments)
(type_pattern) @pattern.declaration.variable
((type_pattern final: "final") @pattern.declaration.variable.constant)
(record_pattern_component (_) @element)
(underscore_pattern) @pattern.wildcard

; ── type ───────────────────────────────────────────────────────────────────────
(integral_type) @type.primitive.integral
((integral_type) @type.primitive.integral.int8 (#eq? @type.primitive.integral.int8 "byte"))
((integral_type) @type.primitive.integral.int16 (#eq? @type.primitive.integral.int16 "short"))
((integral_type) @type.primitive.integral.int32 (#eq? @type.primitive.integral.int32 "int"))
((integral_type) @type.primitive.integral.int64 (#eq? @type.primitive.integral.int64 "long"))
((integral_type) @type.primitive.integral.character (#eq? @type.primitive.integral.character "char"))
(floating_point_type) @type.primitive.floating
((floating_point_type) @type.primitive.floating.float32 (#eq? @type.primitive.floating.float32 "float"))
((floating_point_type) @type.primitive.floating.float64 (#eq? @type.primitive.floating.float64 "double"))
(boolean_type) @type.primitive.boolean
(void_type) @type.primitive.void
(array_type) @type.expression.collection.list
(array_type annotations: (_) @attributes)
(intersection_type) @type.expression.binary.logical.and
(union_type) @type.expression.binary.logical.or
(generic_type) @type.expression.instantiation
(generic_type type: (_) @type)
(generic_type type_arguments: (_) @typeArguments)
(annotated_type) @type.element.attributed
(annotated_type annotations: (_) @attributes)
(annotated_type unannotated_type: (_) @type)
(wildcard) @type.wildcard
(wildcard annotations: (_) @attributes)
(wildcard (wildcard_bound upper_bound: (_) @upperBound))
(wildcard (wildcard_bound lower_bound: (_) @lowerBound))
(dimension) @type.element.dimension
(dimension annotations: (_) @attributes)

; ── literal ────────────────────────────────────────────────────────────────────
(decimal_integer_literal) @literal.number.integer
(hex_integer_literal) @literal.number.integer.hex
(octal_integer_literal) @literal.number.integer.octal
(binary_integer_literal) @literal.number.integer.binary
(decimal_floating_point_literal_point) @literal.number.float
(decimal_floating_point_literal_suffixed) @literal.number.float
(decimal_floating_point_literal_leading_point) @literal.number.float.leading_point
(decimal_floating_point_literal_scientific) @literal.number.float.scientific
(hex_floating_point_literal) @literal.number.float.hex
(character_literal) @literal.character
((character_literal_escaped) @literal.character (#set! part "literal.string.escape"))
(string_literal) @literal.string
(string_literal_text_block) @literal.string.multiline
(string_fragment) @literal.string.text
(multiline_string_fragment) @literal.string.text
(escape_sequence) @literal.string.escape
(string_interpolation) @expression.interpolation
((true) @literal.boolean.true (#set! value true))
((false) @literal.boolean.false (#set! value false))
(null_literal) @literal.null
(class_literal) @literal.class
(class_literal type: (_) @type)

; ── identifier ─────────────────────────────────────────────────────────────────
(identifier) @identifier.simple
(scoped_identifier) @identifier.qualified.Path
(scoped_identifier scope: (_) @qualifier)
(scoped_type_identifier) @identifier.qualified.TypePath
(this) @identifier.receiver
(super) @identifier.super

; ── attribute ──────────────────────────────────────────────────────────────────
(annotation) @attribute
(annotation name: (_) @path)
(annotation arguments: (annotation_argument_list (_) @arguments))
(marker_annotation) @attribute
(marker_annotation name: (_) @path)
(element_value_pair) @argument.named
(element_value_pair key: (_) @parameter value: (_) @value)
(element_value_array_initializer) @expression.collection.list
(element_value_array_initializer (element_values item: (_) @elements))

; ── comment ────────────────────────────────────────────────────────────────────
(line_comment) @comment.line
(block_comment) @comment.block
((block_comment) @comment.block.doc (#match? @comment.block.doc "^/\\*\\*[^/]"))

; ── unclaimed (parser artefacts) ───────────────────────────────────────────────
((text_block_white_space) @unclaimed (#set! reason "layout token"))
