declare const RULE_ANNOTATIONS_BRAND: unique symbol;

export type RuleAnnotations = { readonly [RULE_ANNOTATIONS_BRAND]?: never; readonly hoisted?: true };
