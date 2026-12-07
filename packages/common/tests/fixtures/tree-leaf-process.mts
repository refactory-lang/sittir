// Run with `node --import tsx`: prints, as one JSON line, the read data of a
// leaf this process parsed (`leafReadData`).
import { createEngine } from '../../src/index.ts';
import rust from '../../../rust/src/index.ts';
import { functionItemOf } from './function-item.mts';
import { leafReadData } from './leaf-read-data.ts';

const engine = await createEngine(rust);
const leaf = functionItemOf(engine.parse('fn f() {}\n')).name();
console.log(JSON.stringify(leafReadData(leaf)));
