"""One-command local bootstrap. Uses an isolated environment and locked dependencies."""

import base64
import hashlib
import json
import os
import subprocess
import sys
import tarfile
import tempfile
import venv
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent
ENV = ROOT / ".venv"
PYTHON = ENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
LOCK = ROOT / "requirements.txt"


def install_viewer():
    import ssl

    import certifi

    pkg = json.loads((ROOT / "package-lock.json").read_text())["packages"][
        "node_modules/pdfjs-dist"
    ]
    folder = ROOT / "jobshare/static/vendor"
    files = {
        "LICENSE": "PDFJS-LICENSE.txt",
        "legacy/build/pdf.min.mjs": "pdf.min.mjs",
        "legacy/build/pdf.worker.min.mjs": "pdf.worker.min.mjs",
    }
    marker = folder / "version"
    if (
        marker.is_file()
        and marker.read_text() == pkg["integrity"]
        and all((folder / f).is_file() for f in files.values())
    ):
        return
    print("Preparing the local PDF reader…", flush=True)
    with tempfile.TemporaryFile() as temp:
        with urlopen(
            pkg["resolved"],
            context=ssl.create_default_context(cafile=certifi.where()),
            timeout=60,
        ) as response:
            while chunk := response.read(1_048_576):
                temp.write(chunk)
        temp.seek(0)
        digest = base64.b64encode(hashlib.file_digest(temp, "sha512").digest()).decode()
        if "sha512-" + digest != pkg["integrity"]:
            raise SystemExit("PDF reader verification failed.")
        temp.seek(0)
        folder.mkdir(exist_ok=True)
        with tarfile.open(fileobj=temp, mode="r:gz") as archive:
            for src, dest in files.items():
                member = archive.extractfile("package/" + src)
                if member is None:
                    raise SystemExit("Incomplete PDF reader.")
                (folder / dest).write_bytes(member.read())
        marker.write_text(pkg["integrity"])


def main():
    if sys.version_info < (3, 12):  # noqa: UP036 - users may launch with an older system Python
        raise SystemExit("Install Python 3.12 or later and run this command again.")
    os.chdir(ROOT)
    if os.name != "nt":
        os.umask(0o077)
    if not PYTHON.is_file():
        venv.create(ENV, with_pip=True)
    marker = ENV / ".job-search-lock"
    digest = hashlib.sha256(LOCK.read_bytes()).hexdigest()
    if not marker.is_file() or marker.read_text() != digest:
        subprocess.run([str(PYTHON), "-m", "ensurepip", "--upgrade"], check=True)
        subprocess.run(
            [
                str(PYTHON),
                "-m",
                "pip",
                "install",
                "--disable-pip-version-check",
                "--require-hashes",
                "--only-binary=:all:",
                "-r",
                str(LOCK),
            ],
            check=True,
        )
        marker.write_text(digest)
    if Path(sys.prefix).resolve() != ENV.resolve():
        command = [str(PYTHON), str(ROOT / "start.py")]
        if os.name == "nt":
            # Keep the double-click launcher open for the lifetime of the app.
            raise SystemExit(subprocess.run(command).returncode)
        os.execv(str(PYTHON), command)
    install_viewer()
    from jobshare.launch import main as launch

    launch()


if __name__ == "__main__":
    main()
