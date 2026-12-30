"""One bounded refresh at a time, triggered by an authorized page visit."""

import gzip
import json
import os
import tempfile
import threading
import time
import zlib
from datetime import date
from pathlib import Path

import httpx

from .catalog import BOARDS, SKILLS, WORKPLACES, parse, posting, valid_places

DAY = 86400
CACHE_LIMIT = 32_000_000


def restore(path, now):
    """Treat the on-disk snapshot as untrusted input, just like live boards."""
    with gzip.open(path, "rb") as file:
        data = file.read(CACHE_LIMIT + 1)
    if len(data) > CACHE_LIMIT:
        raise ValueError("Cache too large")
    catalog = json.loads(data)
    if not isinstance(catalog, dict):
        raise ValueError("Invalid catalog")
    cleaned: dict = {}
    for board, rows in catalog.items():
        if board not in BOARDS or not isinstance(rows, dict):
            continue
        for url, item in rows.items():
            try:
                seen = item["seen"]
                if not now - 7 * DAY < seen <= now:
                    continue
                job = posting(
                    board, item["title"], item["location"], item["url"], None, ""
                )
                if "workplace" in item:
                    workplace = item["workplace"]
                    alternatives = item["alternatives"]
                    if workplace not in (
                        *WORKPLACES.values(),
                        "Unspecified",
                    ) or not valid_places(alternatives):
                        continue
                    job.update(workplace=workplace, alternatives=alternatives)
                else:
                    # Older releases added a misleading suffix to hybrid listings.
                    job["location"] = job["location"].removesuffix(" · Remote").strip()
                skills = item["skills"]
                if (
                    url != job["url"]
                    or not isinstance(skills, list)
                    or len(skills) > 35
                    or any(skill not in SKILLS for skill in skills)
                ):
                    continue
                if item["date"] != "":
                    job["date"] = date.fromisoformat(item["date"]).isoformat()
                job.update(skills=skills, seen=seen)
                if "absent" in item and seen <= item["absent"] <= now:
                    job["absent"] = item["absent"]
                cleaned.setdefault(board, {})[url] = job
            except (KeyError, ValueError, TypeError, AttributeError, OverflowError):
                continue
    return cleaned


def merge(old, incoming, now):
    if not incoming:
        return old
    # Retain a missing posting until absent on a second independent day.
    jobs = {url: dict(item, seen=now) for url, item in incoming.items()}
    for url, item in old.items():
        if url not in jobs and now - item.get("absent", now) < DAY:
            jobs[url] = dict(item, absent=item.get("absent", now))
    return jobs


class Feed:
    def __init__(self, path: Path):
        self.path = path
        self.lock = threading.Lock()
        self.busy = False
        self.next = 0.0
        self.cache: dict = {}
        self.loaded = False
        self.initial = True

    def snapshot(self):
        now = time.time()
        with self.lock:
            if not self.loaded:
                try:
                    self.cache = restore(self.path, now)
                    if self.cache and all(
                        "workplace" in item
                        for rows in self.cache.values()
                        for item in rows.values()
                    ):
                        self.next = min(self.path.stat().st_mtime, now) + DAY
                except (OSError, ValueError, EOFError, RecursionError, zlib.error):
                    self.cache = {}
                self.initial = not self.cache or self.next == 0
                for rows in self.cache.values():
                    for item in rows.values():
                        if "workplace" not in item:
                            item.update(workplace="Unspecified", alternatives=[])
                self.loaded = True
            if now >= self.next and not self.busy:
                self.busy = True
                threading.Thread(
                    target=self.refresh, name="public-catalog", daemon=True
                ).start()
            jobs = [
                job
                for board, rows in self.cache.items()
                if board in BOARDS
                for job in rows.values()
                if now - job["seen"] < 7 * DAY
            ]
            return jobs, self.busy

    def refresh(self):
        ok = 0
        try:
            with httpx.Client(
                timeout=12, headers={"User-Agent": "Jobshare/1.0"}
            ) as client:
                for key, (account, _) in BOARDS.items():
                    try:
                        with client.stream(
                            "GET",
                            "https://api.ashbyhq.com/posting-api/job-board/" + account,
                        ) as response:
                            response.raise_for_status()
                            data = bytearray()
                            for chunk in response.iter_bytes(65536):
                                data.extend(chunk)
                                if len(data) > 16_000_000:
                                    raise ValueError("Board too large")
                        rows = parse(key, json.loads(data))
                    except (
                        httpx.HTTPError,
                        ValueError,
                        TypeError,
                        AttributeError,
                        KeyError,
                        OverflowError,
                        RecursionError,
                    ):
                        continue
                    with self.lock:
                        self.cache[key] = merge(
                            self.cache.get(key, {}), rows, time.time()
                        )
                    ok += 1
                    time.sleep(0.25)
            if ok:
                self.path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
                with tempfile.NamedTemporaryFile(
                    dir=self.path.parent, delete_on_close=False
                ) as tmp:
                    tmp.write(
                        gzip.compress(json.dumps(self.cache).encode(), compresslevel=3)
                    )
                    tmp.close()
                    os.replace(tmp.name, self.path)
        except (OSError, httpx.HTTPError):
            pass
        finally:
            with self.lock:
                self.next = time.time() + (DAY if ok else 1800)
                self.initial = False
                self.busy = False
                print(
                    f"Public catalogue refreshed_boards={ok} available={sum(len(r) for r in self.cache.values())}",
                    flush=True,
                )
