"""No API, model, token or external code is used here."""
from contextlib import redirect_stdout
from io import StringIO
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from types import SimpleNamespace

import weekly_batch as worker


class ReviewTests(unittest.TestCase):
    def test_existing_only(self):
        worker.existing_only(json.loads(worker.CANDIDATES.read_text()))
        with self.assertRaisesRegex(RuntimeError, "outside"):
            worker.existing_only(["other/missing"])

    def test_redact(self):
        self.assertEqual(worker.reason_code("RuntimeError: PROVIDER_HTTP_STATUS=429; response=private"),
                         "PROVIDER_HTTP_STATUS_429")
        self.assertEqual(worker.reason_code("RuntimeError: GITHUB_HTTP_STATUS: 404"), "GITHUB_HTTP_STATUS_404")
        self.assertEqual(worker.reason_code("secret or arbitrary output"), "WORKER_ERROR")

    def test_five_offline_fixtures(self):
        repos = json.loads(worker.CANDIDATES.read_text())
        self.assertEqual(len(repos), 5)
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            out = root / "janus-worker/output/report.json"
            out.parent.mkdir(parents=True)
            (root / "data").mkdir()
            (root / "data/catalog.json").write_bytes((worker.ROOT / "data/catalog.json").read_bytes())

            def simulate(command, env, **options):
                out.write_text(json.dumps({"schema": 2, "repository": env["TARGET_REPO"]}))
                return SimpleNamespace(returncode=0)

            with patch.object(worker, "ROOT", root), patch.object(worker, "DEST", root / "drafts"), \
                    patch.object(worker.subprocess, "run", side_effect=simulate) as mock_run, \
                    redirect_stdout(StringIO()):
                worker.main()
                self.assertEqual(mock_run.call_count, 5)
                results = json.loads((worker.DEST / "weekly-index.json").read_text())
                self.assertFalse(results["automatic_publication"])
                self.assertTrue(results["review_required"])
                self.assertEqual([r["repository"] for r in results["results"]], repos)
                self.assertFalse((root / "data/intelligence/latest.json").exists())

    def test_all_failures_stay_visible(self):
        failure = SimpleNamespace(returncode=1, stderr="RuntimeError: PROVIDER_HTTP_STATUS=503; response=private")
        with tempfile.TemporaryDirectory() as tmp, patch.object(worker, "DEST", Path(tmp)), \
                patch.object(worker.subprocess, "run", return_value=failure), redirect_stdout(StringIO()) as stream:
            with self.assertRaisesRegex(RuntimeError, "no candidates"):
                worker.main()
            self.assertNotIn("private", stream.getvalue())
            self.assertEqual(stream.getvalue().count("PROVIDER_HTTP_STATUS_503"), 5)
