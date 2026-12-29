"""One bounded refresh at a time, triggered by an authorized page visit."""

import gzip
import json
import os
import tempfile
import threading
import time
from pathlib import Path

import httpx

from .catalog import BOARDS, parse

DAY = 86400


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
                    with gzip.open(self.path, "rt") as file:
                        self.cache = json.load(file)
                    self.next = min(self.path.stat().st_mtime, now) + DAY
                except (OSError, ValueError, EOFError):
                    self.cache = {}
                self.initial = not self.cache or all(
                    now - r["seen"] >= 7 * DAY
                    for rows in self.cache.values()
                    for r in rows.values()
                )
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
                    dir=self.path.parent, delete=False
                ) as tmp:
                    tmp.write(
                        gzip.compress(json.dumps(self.cache).encode(), compresslevel=3)
                    )
                try:
                    os.replace(tmp.name, self.path)
                finally:
                    Path(tmp.name).unlink(missing_ok=True)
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
