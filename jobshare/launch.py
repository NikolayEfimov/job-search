"""Loopback launcher for a single local user. No credentials in stdout."""

import hmac
import secrets
import tempfile
import threading
import webbrowser
from pathlib import Path

from werkzeug.serving import make_server

from .app import create
from .feed import Feed


def main():
    key = secrets.token_urlsafe(32)
    path = Path.home() / ".jobshare"
    path.mkdir(mode=0o700, parents=True, exist_ok=True)
    app = create(
        Feed(path / "boards.gz"),
        lambda t: hmac.compare_digest(t.encode(), key.encode()),
        secret=secrets.token_bytes(32),
        host="127.0.0.1",
        secure=False,
    )
    server = make_server("127.0.0.1", 0, app, threaded=True)
    app.config["SESSION_COOKIE_NAME"] = f"jobsearch_{server.server_port}"
    url = f"http://127.0.0.1:{server.server_port}/#join={key}"
    private = None
    try:
        # Create with private permissions, even if a previous run crashed.
        with tempfile.NamedTemporaryFile(
            mode="w",
            dir=path,
            prefix=f"open-{server.server_port}-",
            suffix=".txt",
            delete=False,
        ) as f:
            private = Path(f.name)
            f.write(url)
        print(
            "Opening Job Search. If needed, use the local link in",
            private,
            ". Stop with Ctrl+C.",
        )
        threading.Thread(target=webbrowser.open, args=(url,), daemon=True).start()
        server.serve_forever()
    finally:
        server.server_close()
        if private is not None:
            private.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
