import type { Engine } from '@semmetree/types';
import type { RustAPI } from '@semmetree/rust';

declare const rs: Engine<RustAPI>;

rs.build.enumVariant({ name: 'V', body: { $type: rs.kinds.FieldDeclaration, name: 'a', type: rs.kinds.I32Keyword } });
// @ts-expect-error a kind name is not a kind id
rs.build.enumVariant({ name: 'V', body: { $type: 'field_declaration', name: 'a', type: rs.kinds.I32Keyword } });
