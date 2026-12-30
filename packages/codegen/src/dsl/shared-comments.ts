import { regex } from './dsl-authoring.ts';

export const blockCommentText = regex(/([^*]|\*+[^*\/])*\**/);

export const blockCommentEnd = { type: 'STRING', value: '*/' } as const;
