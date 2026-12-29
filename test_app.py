"""Offline tests. All accounts, CV text and job examples here are synthetic."""

import gzip
import json
import re
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

from jobshare.app import create
from jobshare.catalog import parse, tags
from jobshare.feed import DAY, Feed, merge


def example():
    return dict(
        id="0123abcd-0123-4567-89ab-0123456789ab",
        title="Senior Designer",
        location="Berlin",
        descriptionPlain="Figma and prototyping. Personal details omitted.",
        isRemote=True,
        jobUrl="https://jobs.ashbyhq.com/example/0123abcd-0123-4567-89ab-0123456789ab?utm_source=ignored",
    )


@patch.dict("jobshare.catalog.BOARDS", {"example": ("example", "Example")})
class CatalogTests(unittest.TestCase):
    def test_limit_fields_and_time(self):
        posting = list(parse("example", {"jobs": [example()]}).values())[0]
        self.assertEqual(posting["date"], "")
        self.assertEqual(posting["skills"], ["Figma", "Prototyping"])
        self.assertNotIn("?", posting["url"])
        self.assertEqual(posting["location"], "Berlin · Remote")
        self.assertEqual(
            set(posting), {"title", "company", "location", "skills", "date", "url"}
        )
        self.assertEqual(
            tags("JavaScript, not a go-to-market role. C++ and C#."),
            ["JavaScript", "C++", "C#"],
        )

    def test_shape_identity_and_paging(self):
        job = example()
        for data in [
            {"jobs": []},
            {"jobs": [job, job]},
            {"jobs": [job], "hasMore": True},
            {"jobs": [job], "total": 2},
            {"jobs": [dict(job, isListed=False)]},
            {"jobs": [dict(job, jobUrl=job["jobUrl"].replace("example", "different"))]},
            {"jobs": [dict(job, jobUrl="javascript:alert(1)")]},
        ]:
            with self.assertRaises(ValueError):
                parse("example", data)

    def test_absence_needs_confirmation(self):
        old = merge({}, {"one": {"title": "First"}}, DAY)
        new = {"two": {"title": "Second"}}
        self.assertEqual(merge(old, {}, 2 * DAY), old)
        missed = merge(old, new, 2 * DAY)
        self.assertIn("one", merge(missed, new, 2 * DAY + 5))
        self.assertNotIn("one", merge(missed, new, 3 * DAY))
        self.assertNotIn(
            "absent", merge(missed, {"one": {"title": "Back"}}, 3 * DAY)["one"]
        )

    @patch("jobshare.feed.threading.Thread")
    def test_unusable_cache_starts_refresh(self, thread):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "boards.gz"
            for data in (
                b"bad gzip",
                gzip.compress(b"[]"),
                gzip.compress(b'{"example":{"key":null}}'),
                gzip.compress(b'{"removed":{}}'),
            ):
                path.write_bytes(data)
                self.assertEqual(Feed(path).snapshot(), ([], True))
            self.assertEqual(thread.return_value.start.call_count, 4)
            with (
                patch("jobshare.feed.CACHE_LIMIT", 4),
                patch("jobshare.feed.json.loads") as load,
            ):
                self.assertEqual(Feed(path).snapshot(), ([], True))
                load.assert_not_called()

    @patch("jobshare.feed.threading.Thread")
    def test_cache_retains_only_safe_fresh_rows(self, thread):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "boards.gz"
            now = time.time()
            rows = merge({}, parse("example", {"jobs": [example()]}), now)
            item = next(iter(rows.values()))
            bad = "https://other.invalid/example/0123456789ab"
            catalog = {
                "example": {
                    item["url"]: dict(item, company="Wrong", extra="omit"),
                    bad: dict(item, url=bad),
                    "broken": {"seen": "bad date"},
                }
            }
            path.write_bytes(gzip.compress(json.dumps(catalog).encode()))
            self.assertEqual(Feed(path).snapshot(), ([item], False))
            thread.assert_not_called()
            with patch("jobshare.feed.time.time", return_value=now + 7 * DAY):
                self.assertEqual(Feed(path).snapshot(), ([], True))

    def test_authorization_and_escaping(self):
        class Fixture:
            def snapshot(self):
                malicious = dict(example(), title="</script><img src=x>")
                return list(parse("example", {"jobs": [malicious]}).values()), False

        web = create(
            Fixture(),
            lambda s: s == "test-invite",
            host="localhost",
            secret="x" * 42,
            secure=False,
        )
        client = web.test_client()
        self.assertEqual(
            client.get("/", base_url="http://bad.example").status_code, 400
        )
        self.assertEqual(
            client.post("/", data={"invite": "test-invite"}).status_code, 403
        )
        form = client.get("/").text
        self.assertNotIn("Senior Designer", form)
        token = re.search(r'name="csrf" value="([^"]+)"', form)
        assert token
        self.assertEqual(
            client.post("/", data={"csrf": token[1], "invite": "wrong"}).status_code,
            403,
        )
        self.assertEqual(
            client.post(
                "/", data={"csrf": token[1], "invite": "test-invite"}
            ).status_code,
            303,
        )
        with client.session_transaction() as state:
            self.assertEqual(dict(state), {"authorized": True})
        response = client.get("/")
        self.assertIn("Your matches", response.text)
        self.assertNotIn("<img src=x>", response.text)
        self.assertIn("connect-src 'none'", response.headers["Content-Security-Policy"])
        self.assertIn("form-action 'none'", response.headers["Content-Security-Policy"])
        self.assertEqual(
            client.post(
                "/", data={"file": (None, "test")}, content_type="multipart/form-data"
            ).status_code,
            403,
        )
        self.assertNotIn("Your matches", web.test_client().get("/").text)
