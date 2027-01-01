/** @module index */

export { withMetrics, dumpMetrics } from './metrics.ts';
export type { MetricsFile, PerKindMetrics, FfiMetrics } from './metrics.ts';
export { detachCoordinates, detachCoordinate, treeHandleOf } from './node-data.ts';
export { snapshotOf } from './snapshot.ts';
export { byteLength, sliceSpan, sourceSpans, spanSlicer, type ByteSpan, type IndexRange, type SourceSpans } from './span.ts';
export { type TriviaSides } from './trivia.ts';
export { createEngine } from './create-engine.ts';
export type { WithFeatures } from '@semmetree/types';
export { ParseErrors } from './parse-errors.ts';
export { NO_REPARSE_HOSTS, applyHost, hostTemplateFor, lineStartsInsideTokens, type HostedText, type HostOptions, type ReparseHosts, type SpanNode } from './reparse.ts';
