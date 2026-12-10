import hashlib, importlib.util, tempfile, unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location('fetch_corpora', Path(__file__).resolve().parent / 'fetch-corpora.py')
fetch = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fetch)


class Kept(unittest.TestCase):
    def test_keeps_by_extension_inside_the_corpus(self):
        self.assertTrue(fetch.kept('src/a.rs', ['.rs'], []))
        for path, extensions, exclude in [
            ('node_modules/x/a.rs', ['.rs'], []),
            ('../a.rs', ['.rs'], []),
            ('/a.rs', ['.rs'], []),
            ('a.d.ts', ['.ts'], ['.d.ts']),
        ]:
            self.assertFalse(fetch.kept(path, extensions, exclude), path)


class Stride(unittest.TestCase):
    def test_takes_the_least_stride_under_the_cap(self):
        self.assertEqual(fetch.stride([10, 10, 10, 10], 25), 2)
        self.assertEqual(fetch.stride([10, 10], 25), 1)

    def test_a_single_file_over_the_cap_is_kept(self):
        self.assertEqual(fetch.stride([30], 25), 1)


class License(unittest.TestCase):
    def test_finds_the_first_license_name_in_any_case(self):
        self.assertEqual(fetch.license_file({'license.md', 'COPYING', 'a.ts'}), 'license.md')
        self.assertEqual(fetch.license_file({'LICENSE.txt', 'LICENSE'}), 'LICENSE')
        self.assertIsNone(fetch.license_file({'a.ts'}))


PINS = [{'name': 'next.js', 'grammar': 'typescript'}, {'name': 'tokio', 'grammar': 'rust'}, {'name': 'next.js-regex', 'grammar': 'regex', 'derivedFrom': 'next.js'}]


class Selection(unittest.TestCase):
    def test_a_grammar_fetches_its_own_pin_and_a_derived_one_its_source(self):
        self.assertEqual([p['name'] for p in fetch.pins_for(PINS, 'rust')], ['tokio'])
        self.assertEqual([p['name'] for p in fetch.pins_for(PINS, 'regex')], ['next.js'])
        self.assertEqual([p['name'] for p in fetch.pins_for(PINS, None)], ['next.js', 'tokio'])

    def test_a_run_names_pinned_grammars_or_takes_every_one(self):
        self.assertEqual(fetch.selected(PINS, ''), ['typescript', 'rust', 'regex'])
        self.assertEqual(fetch.selected(PINS, ' regex  rust '), ['regex', 'rust'])
        with self.assertRaisesRegex(SystemExit, 'no corpus is pinned for: cobol'):
            fetch.selected(PINS, 'rust cobol')


class Write(unittest.TestCase):
    def write(self, blobs):
        with tempfile.TemporaryDirectory() as tmp:
            corpus = Path(tmp).resolve() / 'c'
            files, skipped = fetch.write_corpus(corpus, blobs)
            return files, skipped, {p.relative_to(corpus).as_posix(): p.read_bytes() for p in corpus.rglob('*') if p.is_file()}

    def test_keeps_the_first_of_two_paths_differing_only_in_case(self):
        files, skipped, written = self.write([('A/x.cs', b'one'), ('a/x.cs', b'two')])
        self.assertEqual([f['path'] for f in files], ['A/x.cs'])
        self.assertEqual(skipped, [{'path': 'a/x.cs', 'reason': 'case collision with A/x.cs'}])
        self.assertEqual(written, {'A/x.cs': b'one'})
        self.assertEqual(files[0], {'path': 'A/x.cs', 'bytes': 3, 'sha256': hashlib.sha256(b'one').hexdigest()})

    def test_skips_a_file_that_is_not_utf8(self):
        files, skipped, written = self.write([('bad.py', b'\xff\xfe')])
        self.assertEqual((files, written), ([], {}))
        self.assertEqual(skipped, [{'path': 'bad.py', 'reason': 'not UTF-8'}])


if __name__ == '__main__':
    unittest.main()
