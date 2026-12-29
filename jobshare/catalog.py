"""Only public Ashby job board fields enter the catalogue. No user inputs."""

import json
import re
from collections import Counter
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).parent
BOARDS = {
    k.lower(): (k, v) for k, v in json.loads((ROOT / "boards.json").read_text()).items()
}
SKILLS = json.loads((ROOT / "skills.json").read_text())
INDEX = {
    alias.lower(): name
    for name, aliases in SKILLS.items()
    for alias in [name, *aliases]
}
TERMS = re.compile(
    r"(?<![\w+#])(?:"
    + "|".join(re.escape(s) for s in sorted(INDEX, key=len, reverse=True))
    + r")(?![\w+#])"
)


def sections(text):
    return [
        s.strip() for s in re.split(r"\n+|(?<=[.!?])\s+(?=[A-Z])", text) if s.strip()
    ]


def tags(text):
    # Go is also a verb. Keep the capitalized language name away from
    # go-to-market, rollout and other common business phrases.
    text = re.sub(
        r"\bgo\b|\bGo(?=[ -](?:to|live|above|beyond|out|for|from|through|the)\b)",
        " ",
        text,
    )

    return list(dict.fromkeys(INDEX[t.lower()] for t in TERMS.findall(text.lower())))[
        :35
    ]


def posting(board, title, location, url, published, description):
    account, name = BOARDS[board.lower()]
    parts = urlsplit(url)
    if (
        parts.scheme != "https"
        or parts.netloc != "jobs.ashbyhq.com"
        or not re.fullmatch(
            "/" + re.escape(account) + r"/[a-z0-9-]{12,70}/?", parts.path, re.IGNORECASE
        )
        or not title.strip()
        or len(title) > 210
        or len(location) > 300
        or any("@" in x or "://" in x for x in [title, location])
    ):
        raise ValueError("Invalid public posting")
    published_date = ""
    if published:
        stamp = datetime.fromisoformat(published)
        if stamp.tzinfo and stamp <= datetime.now(UTC):
            published_date = stamp.date().isoformat()
    return dict(
        company=name,
        title=title.strip(),
        location=location.strip(),
        url="https://jobs.ashbyhq.com" + parts.path.rstrip("/"),
        date=published_date,
        skills=tags(title + " " + description[:20000]),
    )


def parse(board, data):
    jobs = data["jobs"]
    if (
        not isinstance(jobs, list)
        or not jobs
        or data.get("nextCursor")
        or data.get("hasMore")
        or data.get("total", len(jobs)) != len(jobs)
    ):
        raise ValueError("Empty or incomplete board")
    frequency = Counter(
        s
        for j in jobs
        for s in set(sections(j.get("descriptionPlain") or ""))
        if len(s) > 40
    )
    output = {}
    for job in jobs:
        if job.get("isListed", True) is not True:
            continue
        location = job["location"] or ""
        if job.get("isRemote") and "remote" not in location.lower():
            location += " · Remote"
        fragments = sections(job.get("descriptionPlain") or "")
        body = " ".join(
            s
            for s in fragments
            if frequency[s] < max(3, len(jobs) * 0.3)
            and not re.search(
                r"(?i)recruitment fraud|recruiting process|fraudulent|scammers|equal opportunity|employment decisions|our recruiting team|privacy notice|recruitment process|interview process",
                s,
            )
        )
        item = posting(
            board, job["title"], location, job["jobUrl"], job.get("publishedAt"), body
        )
        if item["url"] in output or item["url"].split("/")[-1] != job["id"]:
            raise ValueError("Repeated or inconsistent posting")
        output[item["url"]] = item
    if not output:
        raise ValueError("No visible jobs")
    return output
