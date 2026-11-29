import importlib.util
from pathlib import Path
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("preview", ROOT / "bin/preview.py")
preview = importlib.util.module_from_spec(spec)
spec.loader.exec_module(preview)


class PreviewTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        (self.root / "space dir").mkdir()
        (self.root / "space dir" / "a.txt").write_text("a")
        (self.root / "b.txt").write_text("b")
        (self.root / "link").symlink_to(self.root / "space dir", target_is_directory=True)

    def tearDown(self):
        self.tmp.cleanup()

    def test_quoted_directory_and_symlink(self):
        entries = preview.preview('rm -r "space dir"', str(self.root))["files"]
        self.assertIn("space dir/a.txt", entries)
        self.assertEqual(preview.preview("rm link", str(self.root))["files"], ["link"])

    def test_glob_and_unknown_expansions(self):
        self.assertEqual(preview.preview("rm *.txt", str(self.root))["files"], ["b.txt"])
        self.assertTrue(preview.preview("rm $TARGET", str(self.root))["warnings"])
        self.assertTrue(preview.preview("rm '*.txt'", str(self.root))["warnings"])
        self.assertTrue(preview.preview("rm b.txt && rm link", str(self.root))["warnings"])

    def test_truncation(self):
        for i in range(110):
            (self.root / "space dir" / str(i)).write_text("")
        result = preview.preview('rm -r "space dir"', str(self.root))
        self.assertLessEqual(len(result["files"]), 100)
        self.assertTrue(any("truncated" in warning for warning in result["warnings"]))

    def test_glob_in_a_folder_with_brackets(self):
        odd = self.root / "app [v2]"
        odd.mkdir()
        (odd / "c.log").write_text("c")
        self.assertEqual(preview.preview("rm *.log", str(odd))["files"], ["c.log"])

    def test_unlink_rmdir_git(self):
        for cmd in ("unlink b.txt", "rmdir 'space dir'", "git rm b.txt"):
            self.assertTrue(preview.preview(cmd, str(self.root))["recognized"])


if __name__ == "__main__":
    unittest.main()
