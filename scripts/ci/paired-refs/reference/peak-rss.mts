// Preloaded with --import into a command run.mts measures: on exit, writes the
// process's peak resident set, in KiB, to the file PEAK_RSS_OUT names.
import { writeFileSync } from 'node:fs';

process.on('exit', () => writeFileSync(process.env['PEAK_RSS_OUT']!, String(process.resourceUsage().maxRSS)));
