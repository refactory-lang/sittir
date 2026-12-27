; bindings.scm — rust: which rust node is which vocabulary kind, and which slot is which member.
; How `sittir tool bindings-inventory` reads a pattern: docs/glossary/packages-tools-src-inventory.md
; (`readBindings` for the captures, `derive` for the members a claim takes from its slots).

; ── file ───────────────────────────────────────────────────────────────────────
(source_file) @file
(source_file shebang: (_) @shebang)

; ── declaration ────────────────────────────────────────────────────────────────
(function_item) @declaration.function
(function_item "async" @async)
(function_item "const" @const)
(function_item "unsafe" @unsafe)
((function_item "default" @dropped) (#set! reason "rustc takes default on an item of an impl only, which reads as a method"))
(method_declaration "default" @default)
(function_item (extern_modifier) @extern)
(function_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (self_module))))) @declaration.function.private
(function_item (visibility_modifier (visibility_modifier_public))) @declaration.function.public
(function_item (visibility_modifier (crate_visibility_modifier))) @declaration.function.public.crate
(function_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (crate))))) @declaration.function.public.crate
(function_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (super))))) @declaration.function.public.parent
(function_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (visibility_modifier_public_scope_path (_) @path))))) @declaration.function.public.restricted
(function_signature_item) @declaration.function.signature
(function_signature_item "async" @async)
(function_signature_item "const" @const)
(function_signature_item "unsafe" @unsafe)
(function_signature_item "safe" @safe)
((function_signature_item "default" @dropped) (#set! reason "rustc takes default on an item of an impl only, which reads as a method"))
(signature_method_declaration "default" @default)
(function_signature_item (extern_modifier) @extern)
(function_signature_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (self_module))))) @declaration.function.signature.private
(function_signature_item (visibility_modifier (visibility_modifier_public))) @declaration.function.signature.public
(function_signature_item (visibility_modifier (crate_visibility_modifier))) @declaration.function.signature.public.crate
(function_signature_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (crate))))) @declaration.function.signature.public.crate
(function_signature_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (super))))) @declaration.function.signature.public.parent
(function_signature_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (visibility_modifier_public_scope_path (_) @path))))) @declaration.function.signature.public.restricted
(trait_item (declaration_list (function_signature_item) @declaration.member.method.signature))
(trait_item body: (trait_interface_declaration_body declarations: (_) @members))
(impl_item body: (extension_declaration_body declarations: (_) @members))
(enum_item body: (enum_variant_list elements: (_) @members))
((signature_method_declaration (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (self_module))))) @declaration.member.method.signature.private)
((signature_method_declaration (visibility_modifier (visibility_modifier_public))) @declaration.member.method.signature.public)
((signature_method_declaration (visibility_modifier (crate_visibility_modifier))) @declaration.member.method.signature.public.crate)
((signature_method_declaration (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (crate))))) @declaration.member.method.signature.public.crate)
((signature_method_declaration (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (super))))) @declaration.member.method.signature.public.parent)
((signature_method_declaration (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (visibility_modifier_public_scope_path (_) @path))))) @declaration.member.method.signature.public.restricted)
(impl_item (declaration_list (function_item (parameters (parameters_elements . (attributed_parameter content: (self_parameter)) @receiver))) @declaration.member.method))
((method_declaration (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (self_module))))) @declaration.member.method.private)
((method_declaration (visibility_modifier (visibility_modifier_public))) @declaration.member.method.public)
((method_declaration (visibility_modifier (crate_visibility_modifier))) @declaration.member.method.public.crate)
((method_declaration (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (crate))))) @declaration.member.method.public.crate)
((method_declaration (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (super))))) @declaration.member.method.public.parent)
((method_declaration (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (visibility_modifier_public_scope_path (_) @path))))) @declaration.member.method.public.restricted)
((method_declaration (parameters (_)? @_list)) @declaration.member.method.static (#not-kind-eq? @_list "parameters_elements_receiver"))
((signature_method_declaration (parameters (_)? @_list)) @declaration.member.method.signature.static (#not-kind-eq? @_list "parameters_elements_receiver"))
((method_declaration (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (self_module)))) (parameters (_)? @_list)) @declaration.member.method.static.private (#not-kind-eq? @_list "parameters_elements_receiver"))
((method_declaration (visibility_modifier (visibility_modifier_public)) (parameters (_)? @_list)) @declaration.member.method.static.public (#not-kind-eq? @_list "parameters_elements_receiver"))
((method_declaration (visibility_modifier (crate_visibility_modifier)) (parameters (_)? @_list)) @declaration.member.method.static.public.crate (#not-kind-eq? @_list "parameters_elements_receiver"))
((method_declaration (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (crate)))) (parameters (_)? @_list)) @declaration.member.method.static.public.crate (#not-kind-eq? @_list "parameters_elements_receiver"))
((method_declaration (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (super)))) (parameters (_)? @_list)) @declaration.member.method.static.public.parent (#not-kind-eq? @_list "parameters_elements_receiver"))
((method_declaration (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (visibility_modifier_public_scope_path (_) @path)))) (parameters (_)? @_list)) @declaration.member.method.static.public.restricted (#not-kind-eq? @_list "parameters_elements_receiver"))
((signature_method_declaration (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (self_module)))) (parameters (_)? @_list)) @declaration.member.method.signature.static.private (#not-kind-eq? @_list "parameters_elements_receiver"))
((signature_method_declaration (visibility_modifier (visibility_modifier_public)) (parameters (_)? @_list)) @declaration.member.method.signature.static.public (#not-kind-eq? @_list "parameters_elements_receiver"))
((signature_method_declaration (visibility_modifier (crate_visibility_modifier)) (parameters (_)? @_list)) @declaration.member.method.signature.static.public.crate (#not-kind-eq? @_list "parameters_elements_receiver"))
((signature_method_declaration (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (crate)))) (parameters (_)? @_list)) @declaration.member.method.signature.static.public.crate (#not-kind-eq? @_list "parameters_elements_receiver"))
((signature_method_declaration (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (super)))) (parameters (_)? @_list)) @declaration.member.method.signature.static.public.parent (#not-kind-eq? @_list "parameters_elements_receiver"))
((signature_method_declaration (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (visibility_modifier_public_scope_path (_) @path)))) (parameters (_)? @_list)) @declaration.member.method.signature.static.public.restricted (#not-kind-eq? @_list "parameters_elements_receiver"))
(impl_item) @declaration.impl
(impl_item trait: (impl_item_positive_clause trait: (_) @implements))
(impl_item trait: (impl_item_negative_clause) @negative)
(impl_item trait: (impl_item_negative_clause trait: (_) @implements))
(trait_item) @declaration.type.interface.trait
(trait_item bounds: (trait_bounds bounds: (_) @extends))
(trait_item (declaration_list (function_item) @declaration.member.method))
(trait_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (self_module))))) @declaration.type.interface.trait.private
(trait_item (visibility_modifier (visibility_modifier_public))) @declaration.type.interface.trait.public
(trait_item (visibility_modifier (crate_visibility_modifier))) @declaration.type.interface.trait.public.crate
(trait_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (crate))))) @declaration.type.interface.trait.public.crate
(trait_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (super))))) @declaration.type.interface.trait.public.parent
(trait_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (visibility_modifier_public_scope_path (_) @path))))) @declaration.type.interface.trait.public.restricted
(struct_item) @declaration.type.struct
(struct_item_named (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (self_module))))) @declaration.type.struct.private
(struct_item_named (visibility_modifier (visibility_modifier_public))) @declaration.type.struct.public
(struct_item_named (visibility_modifier (crate_visibility_modifier))) @declaration.type.struct.public.crate
(struct_item_named (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (crate))))) @declaration.type.struct.public.crate
(struct_item_named (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (super))))) @declaration.type.struct.public.parent
(struct_item_named (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (visibility_modifier_public_scope_path (_) @path))))) @declaration.type.struct.public.restricted
(struct_item_tuple) @declaration.type.struct.tuple
(struct_item_tuple (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (self_module))))) @declaration.type.struct.tuple.private
(struct_item_tuple (visibility_modifier (visibility_modifier_public))) @declaration.type.struct.tuple.public
(struct_item_tuple (visibility_modifier (crate_visibility_modifier))) @declaration.type.struct.tuple.public.crate
(struct_item_tuple (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (crate))))) @declaration.type.struct.tuple.public.crate
(struct_item_tuple (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (super))))) @declaration.type.struct.tuple.public.parent
(struct_item_tuple (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (visibility_modifier_public_scope_path (_) @path))))) @declaration.type.struct.tuple.public.restricted
(struct_item_unit) @declaration.type.struct.unit
(struct_item_unit (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (self_module))))) @declaration.type.struct.unit.private
(struct_item_unit (visibility_modifier (visibility_modifier_public))) @declaration.type.struct.unit.public
(struct_item_unit (visibility_modifier (crate_visibility_modifier))) @declaration.type.struct.unit.public.crate
(struct_item_unit (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (crate))))) @declaration.type.struct.unit.public.crate
(struct_item_unit (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (super))))) @declaration.type.struct.unit.public.parent
(struct_item_unit (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (visibility_modifier_public_scope_path (_) @path))))) @declaration.type.struct.unit.public.restricted
(struct_item_named body: (field_declaration_list elements: (_) @fields))
(struct_item_tuple body: (ordered_field_declaration_list elements: (_) @fields))
(enum_item) @declaration.type.enum
(enum_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (self_module))))) @declaration.type.enum.private
(enum_item (visibility_modifier (visibility_modifier_public))) @declaration.type.enum.public
(enum_item (visibility_modifier (crate_visibility_modifier))) @declaration.type.enum.public.crate
(enum_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (crate))))) @declaration.type.enum.public.crate
(enum_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (super))))) @declaration.type.enum.public.parent
(enum_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (visibility_modifier_public_scope_path (_) @path))))) @declaration.type.enum.public.restricted
(enum_variant) @declaration.member.variant
(enum_variant (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (self_module))))) @declaration.member.variant.private
(enum_variant (visibility_modifier (visibility_modifier_public))) @declaration.member.variant.public
(enum_variant (visibility_modifier (crate_visibility_modifier))) @declaration.member.variant.public.crate
(enum_variant (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (crate))))) @declaration.member.variant.public.crate
(enum_variant (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (super))))) @declaration.member.variant.public.parent
(enum_variant (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (visibility_modifier_public_scope_path (_) @path))))) @declaration.member.variant.public.restricted
(enum_variant body: (ordered_field_declaration_list)) @declaration.member.variant.tuple
(enum_variant (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (self_module)))) body: (ordered_field_declaration_list)) @declaration.member.variant.tuple.private
(enum_variant (visibility_modifier (visibility_modifier_public)) body: (ordered_field_declaration_list)) @declaration.member.variant.tuple.public
(enum_variant (visibility_modifier (crate_visibility_modifier)) body: (ordered_field_declaration_list)) @declaration.member.variant.tuple.public.crate
(enum_variant (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (crate)))) body: (ordered_field_declaration_list)) @declaration.member.variant.tuple.public.crate
(enum_variant (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (super)))) body: (ordered_field_declaration_list)) @declaration.member.variant.tuple.public.parent
(enum_variant (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (visibility_modifier_public_scope_path (_) @path)))) body: (ordered_field_declaration_list)) @declaration.member.variant.tuple.public.restricted
(enum_variant body: (field_declaration_list)) @declaration.member.variant.struct
(enum_variant (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (self_module)))) body: (field_declaration_list)) @declaration.member.variant.struct.private
(enum_variant (visibility_modifier (visibility_modifier_public)) body: (field_declaration_list)) @declaration.member.variant.struct.public
(enum_variant (visibility_modifier (crate_visibility_modifier)) body: (field_declaration_list)) @declaration.member.variant.struct.public.crate
(enum_variant (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (crate)))) body: (field_declaration_list)) @declaration.member.variant.struct.public.crate
(enum_variant (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (super)))) body: (field_declaration_list)) @declaration.member.variant.struct.public.parent
(enum_variant (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (visibility_modifier_public_scope_path (_) @path)))) body: (field_declaration_list)) @declaration.member.variant.struct.public.restricted
(enum_variant body: (field_declaration_list elements: (_) @fields))
(enum_variant body: (ordered_field_declaration_list elements: (_) @fields))
(attributed_enum_variant (attribute_item)* @attributes (_) @element)
(union_item) @declaration.type.union
(union_item body: (field_declaration_list elements: (_) @fields))
(union_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (self_module))))) @declaration.type.union.private
(union_item (visibility_modifier (visibility_modifier_public))) @declaration.type.union.public
(union_item (visibility_modifier (crate_visibility_modifier))) @declaration.type.union.public.crate
(union_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (crate))))) @declaration.type.union.public.crate
(union_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (super))))) @declaration.type.union.public.parent
(union_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (visibility_modifier_public_scope_path (_) @path))))) @declaration.type.union.public.restricted
(type_item type: (_) @value) @declaration.type.type_alias
(type_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (self_module))))) @declaration.type.type_alias.private
(type_item (visibility_modifier (visibility_modifier_public))) @declaration.type.type_alias.public
(type_item (visibility_modifier (crate_visibility_modifier))) @declaration.type.type_alias.public.crate
(type_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (crate))))) @declaration.type.type_alias.public.crate
(type_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (super))))) @declaration.type.type_alias.public.parent
(type_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (visibility_modifier_public_scope_path (_) @path))))) @declaration.type.type_alias.public.restricted
(associated_type) @declaration.type.type_alias.associated
(associated_type bounds: (trait_bounds bounds: (_) @bounds))
(mod_item) @declaration.mod
(mod_item_inline body: (declaration_list declarations: (_) @statements))
(mod_item_external (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (self_module))))) @declaration.mod.private
(mod_item_external (visibility_modifier (visibility_modifier_public))) @declaration.mod.public
(mod_item_external (visibility_modifier (crate_visibility_modifier))) @declaration.mod.public.crate
(mod_item_external (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (crate))))) @declaration.mod.public.crate
(mod_item_external (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (super))))) @declaration.mod.public.parent
(mod_item_external (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (visibility_modifier_public_scope_path (_) @path))))) @declaration.mod.public.restricted
(mod_item_inline (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (self_module))))) @declaration.mod.private
(mod_item_inline (visibility_modifier (visibility_modifier_public))) @declaration.mod.public
(mod_item_inline (visibility_modifier (crate_visibility_modifier))) @declaration.mod.public.crate
(mod_item_inline (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (crate))))) @declaration.mod.public.crate
(mod_item_inline (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (super))))) @declaration.mod.public.parent
(mod_item_inline (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (visibility_modifier_public_scope_path (_) @path))))) @declaration.mod.public.restricted
(foreign_mod_item) @declaration.mod.foreign
(foreign_mod_item body: (declaration_list declarations: (_) @statements))
(foreign_mod_item "unsafe" @unsafe)
(const_item) @declaration.constant
(const_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (self_module))))) @declaration.constant.private
(const_item (visibility_modifier (visibility_modifier_public))) @declaration.constant.public
(const_item (visibility_modifier (crate_visibility_modifier))) @declaration.constant.public.crate
(const_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (crate))))) @declaration.constant.public.crate
(const_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (super))))) @declaration.constant.public.parent
(const_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (visibility_modifier_public_scope_path (_) @path))))) @declaration.constant.public.restricted
(let_declaration pattern: (_) @name) @declaration.variable
(static_item) @declaration.variable
(static_item "static" @static)
(static_item "unsafe" @unsafe)
(static_item "safe" @safe)
(static_item ref: _ @byReference)
(static_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (self_module))))) @declaration.variable.private
(static_item (visibility_modifier (visibility_modifier_public))) @declaration.variable.public
(static_item (visibility_modifier (crate_visibility_modifier))) @declaration.variable.public.crate
(static_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (crate))))) @declaration.variable.public.crate
(static_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (super))))) @declaration.variable.public.parent
(static_item (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (visibility_modifier_public_scope_path (_) @path))))) @declaration.variable.public.restricted
(field_declaration) @declaration.member.field
(field_declaration (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (self_module))))) @declaration.member.field.private
(field_declaration (visibility_modifier (visibility_modifier_public))) @declaration.member.field.public
(field_declaration (visibility_modifier (crate_visibility_modifier))) @declaration.member.field.public.crate
(field_declaration (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (crate))))) @declaration.member.field.public.crate
(field_declaration (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (super))))) @declaration.member.field.public.parent
(field_declaration (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (visibility_modifier_public_scope_path (_) @path))))) @declaration.member.field.public.restricted
(attributed_ordered_field (attribute_item)* @attributes) @declaration.member.field
(attributed_ordered_field (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (self_module))))) @declaration.member.field.private
(attributed_ordered_field (visibility_modifier (visibility_modifier_public))) @declaration.member.field.public
(attributed_ordered_field (visibility_modifier (crate_visibility_modifier))) @declaration.member.field.public.crate
(attributed_ordered_field (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (crate))))) @declaration.member.field.public.crate
(attributed_ordered_field (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (super))))) @declaration.member.field.public.parent
(attributed_ordered_field (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (visibility_modifier_public_scope_path (_) @path))))) @declaration.member.field.public.restricted
(attributed_field_declaration (attribute_item)* @attributes (_) @element)
(macro_definition name: (_) (_)? @rules) @declaration.macro
(macro_definition_paren) @declaration.macro.paren
(macro_definition_bracket) @declaration.macro.bracket
(macro_definition_brace) @declaration.macro.brace
(parameter name: (_) @name) @declaration.parameter
(parameter (mutable_specifier) @mutable)
(self_parameter) @declaration.parameter.self
(parameter name: (self)) @declaration.parameter.self
(self_parameter reference: _ @reference)
(self_parameter (mutable_specifier) @mutable)
(variadic_parameter) @declaration.parameter.variadic
(closure_parameter (_) @name) @declaration.parameter
(attributed_parameter (attribute_item)* @attributes (parameter) @element)
(attributed_parameter (attribute_item)* @attributes (variadic_parameter) @element)
(attributed_parameter (attribute_item)* @attributes (self_parameter) @element)
((attributed_parameter (attribute_item) _ @type) @declaration.parameter (#not-kind-eq? @type "parameter" "variadic_parameter" "self_parameter"))
(attributed_parameter (attribute_item)* @attributes)
(type_parameter default_type: (_)? @default) @declaration.type_parameter
(type_parameter bounds: (trait_bounds bounds: (_) @bounds))
(const_parameter value: (_)? @default) @declaration.type_parameter.value
(lifetime_parameter) @declaration.type_parameter.lifetime
(lifetime_parameter bounds: (trait_bounds bounds: (_) @bounds))
(attributed_type_parameter (attribute_item)* @attributes (_) @element)


; Each owner keeps the ordinary list after receiver extraction.
(function_item (parameters (parameters_elements item: (_)* @parameters)?))
(function_signature_item (parameters (parameters_elements item: (_)* @parameters)?))
(function_type_trait (parameters (parameters_elements item: (_)* @parameters)?))
(function_type_pointer (parameters (parameters_elements item: (_)* @parameters)?))
(function_item (parameters (parameters_elements . (attributed_parameter content: (self_parameter)) @receiver)))
(function_item (parameters (parameters_elements . (attributed_parameter content: (parameter name: (self))) @receiver)))
(function_item body: (block statements: (_) @statements))
(function_item body: (block trailing_expression: (_) @trailingExpression))
(function_signature_item (parameters (parameters_elements . (attributed_parameter content: (self_parameter)) @receiver)))
(function_signature_item (parameters (parameters_elements . (attributed_parameter content: (parameter name: (self))) @receiver)))
(extern_crate_declaration) @declaration.import.crate
(extern_crate_declaration (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (self_module))))) @declaration.import.crate.private
(extern_crate_declaration (visibility_modifier (visibility_modifier_public))) @declaration.import.crate.public
(extern_crate_declaration (visibility_modifier (crate_visibility_modifier))) @declaration.import.crate.public.internal
(extern_crate_declaration (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (crate))))) @declaration.import.crate.public.internal
(extern_crate_declaration (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (super))))) @declaration.import.crate.public.parent
(extern_crate_declaration (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (visibility_modifier_public_scope_path (_) @path))))) @declaration.import.crate.public.restricted
(extern_crate_declaration name: (_) @module)
(extern_crate_declaration alias: (_) @name)

; ── statement ──────────────────────────────────────────────────────────────────
(block) @statement.block
(label_block_expression) @statement.block
(label_block_expression body: (block statements: (_) @statements))
(label_block_expression body: (block trailing_expression: (_) @trailingExpression))
(if_expression) @statement.if
(if_expression consequence: (block statements: (_) @statements))
(if_expression consequence: (block trailing_expression: (_) @trailingExpression))
(if_expression alternative: (else_clause body: (_) @alternative))
(loop_expression) @statement.loop
(loop_expression body: (block statements: (_) @statements))
(loop_expression body: (block trailing_expression: (_) @trailingExpression))
(while_expression) @statement.loop.while
(while_expression body: (block statements: (_) @statements))
(while_expression body: (block trailing_expression: (_) @trailingExpression))
(for_expression pattern: (_) @target value: (_) @iterable) @statement.loop.for_each
(for_expression body: (block statements: (_) @statements))
(for_expression body: (block trailing_expression: (_) @trailingExpression))
(return_expression (_)? @expression) @statement.return
(match_expression value: (_) @subject body: (match_block (match_block_arms arms: (_) @arms)?)) @statement.match
(use_declaration) @statement.use
(use_declaration (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (self_module))))) @statement.use.private
(use_declaration (visibility_modifier (visibility_modifier_public))) @statement.use.public
(use_declaration (visibility_modifier (crate_visibility_modifier))) @statement.use.public.internal
(use_declaration (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (crate))))) @statement.use.public.internal
(use_declaration (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (super))))) @statement.use.public.parent
(use_declaration (visibility_modifier (visibility_modifier_public (visibility_modifier_public_scope (visibility_modifier_public_scope_path (_) @path))))) @statement.use.public.restricted
(expression_statement (_) @element)
(expression_statement_terminated expression: (_) @element)
(expression_statement_terminated expression: (macro_invocation) @element ";" @terminated)
(empty_statement) @statement.empty
(break_expression) @statement.break
(continue_expression) @statement.continue

; ── clause ─────────────────────────────────────────────────────────────────────
(where_predicate_type_bound) @element.predicate
(where_predicate_type_bound left: (_) @bounded)
(where_predicate_type_bound bounds: (trait_bounds bounds: (_) @bounds))
(where_predicate_lifetime) @element.predicate.lifetime
(where_predicate_lifetime left: (_) @bounded)
(where_predicate_lifetime bounds: (trait_bounds bounds: (_) @bounds))
(function_item (where_clause (where_predicates item: (_) @bounds)))
(function_signature_item (where_clause (where_predicates item: (_) @bounds)))
(method_declaration (where_clause (where_predicates item: (_) @bounds)))
(signature_method_declaration (where_clause (where_predicates item: (_) @bounds)))
(struct_item_named (where_clause (where_predicates item: (_) @bounds)))
(struct_item_tuple (where_clause (where_predicates item: (_) @bounds)))
(struct_item_unit (where_clause (where_predicates item: (_) @bounds)))
(enum_item (where_clause (where_predicates item: (_) @bounds)))
(union_item (where_clause (where_predicates item: (_) @bounds)))
(trait_item (where_clause (where_predicates item: (_) @bounds)))
(impl_item where_clause: (where_clause (where_predicates item: (_) @bounds)))
(associated_type (where_clause (where_predicates item: (_) @bounds)))
(type_item where_clause: (where_clause (where_predicates item: (_) @bounds)))
(type_item trailing_where_clause: (where_clause (where_predicates item: (_) @bounds)))
(let_condition) @clause.let
(let_chain) @clause.let.chain
(match_arm value: _ @body) @clause.case.match
(match_arm_expression match: (match_pattern pattern: _ @pattern condition: _? @guard))
(match_arm_block match: (match_pattern pattern: _ @pattern condition: _? @guard))
(last_match_arm match: (match_pattern pattern: _ @pattern condition: _? @guard) value: _ @body) @clause.case.match
((match_arm match: _ @dropped) (#set! reason "the arm's pattern and guard are read through its match pattern"))
((last_match_arm match: _ @dropped) (#set! reason "the arm's pattern and guard are read through its match pattern"))
((last_match_arm trailing_comma: _ @dropped) (#set! reason "the last arm's optional comma is a position, not a fact"))
(use_as_clause) @declaration.import.specifier
(use_as_clause alias: (_) @name)
(use_list) @clause.import.list
(use_list (use_clauses item: (_) @items))
(scoped_use_list) @clause.import.list.scoped
(use_wildcard) @clause.import.wildcard
(use_wildcard (use_wildcard_group path: (_) @path))
(macro_rule) @macro.clause.case.match
(macro_rule left: (_) @matcher right: (_) @transcriber)
(higher_ranked_trait_bound) @clause.bounds.higher_ranked
(removed_trait_bound) @clause.bounds.removed
(use_bounds) @clause.bounds.use

; ── argument (pieces of a call that are not expressions) ───────────────────────
((argument (attribute_item) (_) @value) @argument (#set! claim argument))
(argument (attribute_item)* @attributes)
((argument (attribute_item)* @dropped (_) @element) (#set! reason "a call argument with attributes reads as argument; one without reads as its expression"))

; ── element (pieces of a composite expression that are not expressions) ────────
((attributed_element (attribute_item) (_) @value) @element.attributed)
(attributed_element (attribute_item)* @attributes)
(field_initializer) @element.struct.field
(field_initializer (attribute_item)* @attributes)
(field_initializer field: (_) @name)
(shorthand_field_initializer) @element.struct.field
(shorthand_field_initializer name: (_) @name)
(base_field_initializer) @element.struct.base
(type_binding) @element.type_binding
(type_binding name: (_) @associatedType)
(token_tree) @macro.token_tree
((token_tree_paren) @macro.token_tree.paren (#set! place transcriber))
((token_tree_bracket) @macro.token_tree.bracket (#set! place transcriber))
((token_tree_brace) @macro.token_tree.brace (#set! place transcriber))
(token_tree_pattern) @macro.token_tree
(token_tree_pattern token_patterns: (_) @tokens)
((token_tree_pattern_paren) @macro.token_tree.paren (#set! place matcher))
((token_tree_pattern_bracket) @macro.token_tree.bracket (#set! place matcher))
((token_tree_pattern_brace) @macro.token_tree.brace (#set! place matcher))
(delim_token_tree) @macro.group
(delim_token_tree delim_tokens: (_) @tokens)
(delim_token_tree_paren) @macro.group.paren
(delim_token_tree_bracket) @macro.group.bracket
(delim_token_tree_brace) @macro.group.brace
((token_binding_pattern fragment: (_) @_f) @macro.identifier.metavariable.expression (#eq? @_f "expr"))
((token_binding_pattern fragment: (_) @_f) @macro.identifier.metavariable.expression.edition_2021 (#eq? @_f "expr_2021"))
((token_binding_pattern fragment: (_) @_f) @macro.identifier.metavariable.type (#eq? @_f "ty"))
((token_binding_pattern fragment: (_) @_f) @macro.identifier.metavariable.pattern (#eq? @_f "pat"))
((token_binding_pattern fragment: (_) @_f) @macro.identifier.metavariable.pattern.parameter (#eq? @_f "pat_param"))
((token_binding_pattern fragment: (_) @_f) @macro.identifier.metavariable.identifier (#eq? @_f "ident"))
((token_binding_pattern fragment: (_) @_f) @macro.identifier.metavariable.path (#eq? @_f "path"))
((token_binding_pattern fragment: (_) @_f) @macro.identifier.metavariable.block (#eq? @_f "block"))
((token_binding_pattern fragment: (_) @_f) @macro.identifier.metavariable.statement (#eq? @_f "stmt"))
((token_binding_pattern fragment: (_) @_f) @macro.identifier.metavariable.item (#eq? @_f "item"))
((token_binding_pattern fragment: (_) @_f) @macro.identifier.metavariable.lifetime (#eq? @_f "lifetime"))
((token_binding_pattern fragment: (_) @_f) @macro.identifier.metavariable.literal (#eq? @_f "literal"))
((token_binding_pattern fragment: (_) @_f) @macro.identifier.metavariable.meta (#eq? @_f "meta"))
((token_binding_pattern fragment: (_) @_f) @macro.identifier.metavariable.token_tree (#eq? @_f "tt"))
((token_binding_pattern fragment: (_) @_f) @macro.identifier.metavariable.visibility (#eq? @_f "vis"))
((token_binding_pattern fragment: (_) @dropped) (#set! reason "the path tells a metavariable's fragment"))
(token_repetition kleene: "*") @macro.repetition.zero_or_more
(token_repetition kleene: "+") @macro.repetition.one_or_more
(token_repetition kleene: "?") @macro.repetition.zero_or_one
((token_repetition kleene: _ @dropped) (#set! reason "the path tells a repetition's kleene operator"))
(token_repetition_pattern kleene: "*") @macro.repetition.zero_or_more
(token_repetition_pattern kleene: "+") @macro.repetition.one_or_more
(token_repetition_pattern kleene: "?") @macro.repetition.zero_or_one
((token_repetition_pattern kleene: _ @dropped) (#set! reason "the path tells a repetition's kleene operator"))
(token_repetition_pattern token_patterns: (_) @tokens)

; ── expression ─────────────────────────────────────────────────────────────────
(call_expression) @expression.call
(call_expression function: (_) @callee)
(call_expression function: (generic_function function: (_) @callee type_arguments: (_) @typeArguments))
(call_expression function: (field_expression) @callee) @expression.call.field
(call_expression function: (generic_function function: (field_expression))) @expression.call.field
(call_expression function: (scoped_identifier) @callee) @expression.call.scoped
(call_expression function: (generic_function function: (qualified_identifier))) @expression.call.scoped
(macro_invocation macro: (_) @callee arguments: (delim_token_tree) @arguments) @expression.call.macro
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
(binary_expression operator: "&&") @expression.binary.logical.and
(binary_expression operator: "||") @expression.binary.logical.or
(unary_expression (_) @argument) @expression.unary
(unary_expression "-" (_) @argument) @expression.unary.negation
(unary_expression "!" (_) @argument) @expression.unary.not
(unary_expression "*" (_) @argument) @expression.unary.deref
(reference_expression value: (_) @argument) @expression.reference
(reference_expression_mutable (mutable_specifier) @exclusive)
(reference_expression_raw "raw" @raw)
(reference_expression_raw_mutable "raw" @raw)
(reference_expression_raw_mutable (mutable_specifier) @writable)
(try_expression (_) @argument) @expression.try
(compound_assignment_expr) @expression.assignment.compound
(compound_assignment_expr operator: "+=") @expression.assignment.compound.add
(compound_assignment_expr operator: "-=") @expression.assignment.compound.subtract
(compound_assignment_expr operator: "*=") @expression.assignment.compound.multiply
(compound_assignment_expr operator: "/=") @expression.assignment.compound.divide
(compound_assignment_expr operator: "%=") @expression.assignment.compound.modulo
(compound_assignment_expr operator: "&=") @expression.assignment.compound.bitwise_and
(compound_assignment_expr operator: "|=") @expression.assignment.compound.bitwise_or
(compound_assignment_expr operator: "^=") @expression.assignment.compound.bitwise_xor
(compound_assignment_expr operator: "<<=") @expression.assignment.compound.shift_left
(compound_assignment_expr operator: ">>=") @expression.assignment.compound.shift_right
(assignment_expression) @expression.assignment
(field_expression value: (_) @object field: (_) @property) @expression.field
(index_expression (_) @object (_) @index) @expression.index
(closure_expression) @expression.closure
(closure_expression_expr body: (_) @body)
((closure_expression_expr body: (block) @dropped) (#set! reason "a block body is read as statements and trailingExpression"))
(closure_expression_block body: (block statements: (_) @statements))
(closure_expression_block body: (block trailing_expression: (_) @trailingExpression))
(closure_expression_expr body: (block statements: (_) @statements))
(closure_expression_expr body: (block trailing_expression: (_) @trailingExpression))
(await_expression (_)? @expression) @expression.await
(yield_expression) @expression.yield
(range_expression) @expression.range
(range_expression_bounded operator: "..=") @expression.range.inclusive
(range_expression_bounded operator: "...") @expression.range.inclusive.legacy
(range_expression_bounded operator: "..") @expression.range.exclusive
(range_expression_lower_bounded !end) @expression.range.exclusive
(range_expression_upper_bounded operator: "..=") @expression.range.inclusive
(range_expression_upper_bounded operator: "..") @expression.range.exclusive
(range_expression_unbounded !start !end) @expression.range.exclusive
(type_cast_expression) @expression.cast.conversion
(type_cast_expression value: (_) @expression)
(parenthesized_expression) @expression.parenthesized
(tuple_expression) @expression.collection.tuple
(array_expression) @expression.collection.array
(array_expression_repeat) @expression.collection.array.repeat
(struct_expression) @expression.collection.struct
(struct_expression name: (_) @type)
(struct_expression body: (field_initializer_list initializers: (_) @fields))
(unit_expression) @expression.unit
(unsafe_block) @statement.block.unsafe
(unsafe_block body: (block statements: (_) @statements))
(unsafe_block body: (block trailing_expression: (_) @trailingExpression))
(async_block) @statement.block.async
(async_block body: (block statements: (_) @statements))
(async_block body: (block trailing_expression: (_) @trailingExpression))
(const_block) @statement.block.const
(const_block body: (block statements: (_) @statements))
(const_block body: (block trailing_expression: (_) @trailingExpression))
(try_block) @statement.block.try
(try_block body: (block statements: (_) @statements))
(try_block body: (block trailing_expression: (_) @trailingExpression))
(gen_block) @statement.block.generator
(gen_block body: (block statements: (_) @statements))
(gen_block body: (block trailing_expression: (_) @trailingExpression))
(generic_function) @expression.instantiation
((scoped_identifier) @identifier.scoped (#set! place expression))
(scoped_identifier path: (_) @qualifier)

; ── pattern ────────────────────────────────────────────────────────────────────
(tuple_pattern) @pattern.expression.collection.tuple
(parenthesized_pattern) @pattern.expression.parenthesized
(struct_pattern) @pattern.expression.call.construct
(tuple_struct_pattern (patterns)? @arguments) @pattern.expression.call.construct
(field_pattern ref: _? @byReference) @pattern.element.struct.field
(field_pattern name: (_) @member)
(field_pattern_shorthand (attribute_item)* @attributes)
(field_pattern_named (attribute_item)* @attributes)
(remaining_field_pattern) @pattern.element.struct.base
(slice_pattern (patterns)? @elements) @pattern.expression.collection.slice
(or_pattern_list) @pattern.expression.binary.logical.or
(or_pattern_list (or_pattern_elements item: (_) @patterns))
((or_pattern_list leading_vert: _ @dropped) (#set! reason "a leading bar is a preference: rustc holds the same cases without it"))
(or_pattern_prefix (_) @element)
(range_pattern) @pattern.expression.range
(range_pattern_upper_bounded "..=") @pattern.expression.range.inclusive
(range_pattern_upper_bounded "..") @pattern.expression.range.exclusive
(range_pattern_bounded "..=") @pattern.expression.range.inclusive
(range_pattern_bounded "...") @pattern.expression.range.inclusive.legacy
(range_pattern_bounded "..") @pattern.expression.range.exclusive
(range_pattern_lower_bounded !end) @pattern.expression.range.exclusive
(ref_pattern) @pattern.declaration.variable
(ref_pattern "ref" @byReference)
(ref_pattern (mutable_specifier) @exclusive)
(reference_pattern) @pattern.expression.reference
(reference_pattern (mutable_specifier) @exclusive)
(mut_pattern) @pattern.declaration.variable
(mut_pattern (mutable_specifier) @mutable)
(captured_pattern) @pattern.declaration.variable
(generic_pattern) @pattern.expression.instantiation
(generic_pattern name: (_) @type)
(wildcard_pattern) @pattern.wildcard
(macro_pattern) @pattern.expression.call.macro
(const_pattern) @pattern.statement.block.const
(const_pattern body: (block statements: (_) @statements))
(const_pattern body: (block trailing_expression: (_) @trailingExpression))

; ── type ───────────────────────────────────────────────────────────────────────
(primitive_type) @type.primitive
((primitive_type) @type.primitive.integral.int8 (#eq? @type.primitive.integral.int8 "i8"))
((primitive_type) @type.primitive.integral.int8.unsigned (#eq? @type.primitive.integral.int8.unsigned "u8"))
((primitive_type) @type.primitive.integral.int16 (#eq? @type.primitive.integral.int16 "i16"))
((primitive_type) @type.primitive.integral.int16.unsigned (#eq? @type.primitive.integral.int16.unsigned "u16"))
((primitive_type) @type.primitive.integral.int32 (#eq? @type.primitive.integral.int32 "i32"))
((primitive_type) @type.primitive.integral.int32.unsigned (#eq? @type.primitive.integral.int32.unsigned "u32"))
((primitive_type) @type.primitive.integral.int64 (#eq? @type.primitive.integral.int64 "i64"))
((primitive_type) @type.primitive.integral.int64.unsigned (#eq? @type.primitive.integral.int64.unsigned "u64"))
((primitive_type) @type.primitive.integral.int128 (#eq? @type.primitive.integral.int128 "i128"))
((primitive_type) @type.primitive.integral.int128.unsigned (#eq? @type.primitive.integral.int128.unsigned "u128"))
((primitive_type) @type.primitive.integral.size (#eq? @type.primitive.integral.size "isize"))
((primitive_type) @type.primitive.integral.size.unsigned (#eq? @type.primitive.integral.size.unsigned "usize"))
((primitive_type) @type.primitive.floating.float32 (#eq? @type.primitive.floating.float32 "f32"))
((primitive_type) @type.primitive.floating.float64 (#eq? @type.primitive.floating.float64 "f64"))
((primitive_type) @type.primitive.bool (#eq? @type.primitive.bool "bool"))
((primitive_type) @type.primitive.char (#eq? @type.primitive.char "char"))
((primitive_type) @type.primitive.str (#eq? @type.primitive.str "str"))
(generic_type) @type.expression.instantiation
(generic_type_with_turbofish) @type.expression.instantiation.turbofish
(type_argument) @element.type_argument
(type_argument . (_) @argument)
(type_argument (trait_bounds bounds: (_) @bounds))
(reference_type) @type.expression.reference
(reference_type (mutable_specifier) @exclusive)
(pointer_type) @type.expression.reference.raw
(pointer_type_mutable (mutable_specifier) @writable)
(array_type) @type.expression.collection.list.sized
(slice_type) @type.expression.collection.list
(tuple_type) @type.expression.collection.tuple
(tuple_type (tuple_type_elements item: (_) @elements))
(parenthesized_type) @type.expression.parenthesized
(parenthesized_trait_bound) @type.expression.parenthesized
(unit_type) @type.expression.unit
(never_type) @type.primitive.never
(function_type_trait) @type.expression.function
(function_type_pointer) @type.expression.function
(function_type_trait trait: (_) @trait)
(function_type_pointer "unsafe" @unsafe)
(function_type_pointer (extern_modifier) @extern)
(abstract_type) @type.abstract
(abstract_type (abstract_type_elements item: (_) @bounds))
(dynamic_type) @type.dynamic
(dynamic_type (dynamic_type_elements item: (_) @bounds))
(bounded_type) @type.dynamic.bare
(bounded_type (bounded_type_elements item: (_) @bounds))
(macro_type) @type.expression.call.macro
(bracketed_type) @type.expression.member
((scoped_type_identifier) @identifier.scoped (#set! place type))
(scoped_type_identifier path: (_) @qualifier)
((scoped_type_identifier_in_expression_position) @identifier.scoped (#set! place struct))
(scoped_type_identifier_in_expression_position path: (_) @qualifier)

; ── literal ────────────────────────────────────────────────────────────────────
(string_literal) @literal.string
((string_literal string_open: (_) @_open) @literal.string (#eq? @_open "\""))
((string_literal string_open: (_) @_open) @literal.string.bytes (#eq? @_open "b\""))
((string_literal string_open: (_) @_open) @literal.string.c (#eq? @_open "c\""))
(raw_string_literal) @literal.string.raw
((raw_string_literal (raw_string_literal_start) @_p) @literal.string.bytes.raw (#match? @_p "^br"))
((raw_string_literal (raw_string_literal_start) @_p) @literal.string.c.raw (#match? @_p "^cr"))
(char_literal) @literal.char
((char_literal_escaped) @literal.char (#set! part "literal.string.escape"))
(escape_sequence) @literal.string.escape
(string_content) @literal.string.text
(integer_literal_decimal) @literal.number.integer
(integer_literal_hex) @literal.number.integer.hex
(integer_literal_binary) @literal.number.integer.binary
(integer_literal_octal) @literal.number.integer.octal
(float_literal) @literal.number.float
(negative_literal) @literal.number.negative
(boolean_literal) @literal.boolean
((boolean_literal) @literal.boolean.true (#eq? @literal.boolean.true "true") (#set! value true))
((boolean_literal) @literal.boolean.false (#eq? @literal.boolean.false "false") (#set! value false))

; ── identifier ─────────────────────────────────────────────────────────────────
(identifier) @identifier
(metavariable) @macro.identifier.metavariable
(lifetime) @identifier.lifetime
(label) @identifier.label
(self) @identifier.self
(super) @identifier
(crate) @identifier
(self_module) @identifier

; a keyword modifier is a member of what it modifies (`async`, `const`, `unsafe`, `mutable`), never a kind;
; a modifier with structure (`pub(in path)`, `extern "C"`) is a kind carrying that structure
; ── modifier ───────────────────────────────────────────────────────────────────
(visibility_modifier (_) @element)
(crate_visibility_modifier) @modifier.visibility.public.crate
(visibility_modifier_public) @modifier.visibility.public
(visibility_modifier_public (visibility_modifier_public_scope (self_module))) @modifier.visibility.private
(visibility_modifier_public (visibility_modifier_public_scope (crate))) @modifier.visibility.public.crate
(visibility_modifier_public (visibility_modifier_public_scope (super))) @modifier.visibility.public.parent
(visibility_modifier_public (visibility_modifier_public_scope (visibility_modifier_public_scope_path (_) @path))) @modifier.visibility.public.restricted
(extern_modifier) @modifier.extern

; ── attribute ──────────────────────────────────────────────────────────────────
(attribute_item (attribute) @element)
(inner_attribute_item "!" @inner (attribute) @element)
(attribute) @attribute
(attribute input: (attribute_input value: (_) @value))
(attribute input: (attribute_input arguments: (_) @tokens))

; ── comment ────────────────────────────────────────────────────────────────────
(line_comment) @comment.line
(block_comment) @comment.block
(line_comment (line_comment_doc_outer)) @comment.line.doc
(line_comment (line_comment_doc_inner)) @comment.line.doc.inner
(block_comment (block_comment_doc_outer)) @comment.block.doc
(block_comment (block_comment_doc_inner)) @comment.block.doc.inner
(doc_comment) @comment.text
(line_comment_regular) @comment.text
(line_comment_extra_slashes) @comment.text
(block_comment_regular) @comment.text

; ── keyword / punctuation ──────────────────────────────────────────────────────
["fn" "let" "impl" "trait" "struct" "enum" "mod" "type"] @keyword.declaration
["use" "extern"] @keyword.import
(crate) @keyword.import
["if" "else" "match"] @keyword.conditional
["for" "while" "loop"] @keyword.repeat
["return" "break" "continue"] @keyword.return
["pub"] @keyword.visibility
["async" "unsafe" "const" "static" "move"] @keyword.modifier
(abstract_type "impl" @type.keyword.modifier)
(dynamic_type "dyn" @type.keyword.modifier)
(mutable_specifier) @keyword.modifier
["as" "in" "where"] @keyword.operator
["(" ")" "[" "]" "{" "}"] @punctuation.bracket
["," ";" ":" "::" "->" "=>"] @punctuation.delimiter

; ── unclaimed (parser artefacts) ───────────────────────────────────────────────
((string_open) @unclaimed (#set! reason "string delimiter, not content"))
((raw_string_literal_start) @unclaimed (#set! reason "string delimiter, not content"))
((raw_string_literal_end) @unclaimed (#set! reason "string delimiter, not content"))
