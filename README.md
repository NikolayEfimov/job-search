# Job Search

Compare your CV with current openings from 38 employer boards. The app runs on your computer. It reads a document in your browser, suggests a role and skills, and explains why each job matched.

![Job Search showing a file picker and a paste option](docs/start.png)

## Start in one command

Install [Python 3.12 or later](https://www.python.org/downloads/). Download this repository from **Code → Download ZIP** and extract it, or clone it with Git. Open a terminal in the folder containing `start.py`.

**macOS or Linux**

```sh
python3 start.py
```

**Windows**

```powershell
py start.py
```

The first launch downloads Python dependencies and a verified copy of PDF.js, then opens a local browser tab. Leave the terminal running. Allow a minute for the initial board refresh. You can start with partial results while it runs. Press **Ctrl+C** to stop. Use the same command next time.

If the tab does not open, use the local link file named in the terminal. That link is specific to the running instance. Keep it private. On Linux, install the matching Python venv package if your distribution omits it.

## Find a match

1. Choose a text-based PDF, DOCX or TXT file up to 5 MB. You can also paste text or select a role and skills manually. For scans, protected documents or PDFs over 30 pages, paste the text instead.
2. Check the detected role, level and skills. Edit any mistakes. The dictionary and title patterns work best for English CVs. Filter by location or remote status and search by title or employer.
3. Review **Strong**, **Medium** and **Low** matches. Expand **Why this match?** to see additional skills mentioned in a listing. **Save** keeps a shortlist for this tab. **View on Ashby** opens the original posting.
4. Choose **Clear & start over** or reload to remove your profile and saved list.

## How matching works

The matcher uses English title patterns and a fixed skill vocabulary. It orders jobs by role family, overlapping skills, title keywords and level. Within the same score it prefers newer publication dates. A close role and at least two overlapping skills can produce a Strong match. A known mismatch in seniority or a different programming language in the title limits the ranking. A missing publication date stays unknown.

The categories help prioritize reading. They cannot establish whether a skill is required, whether you meet every qualification, or where a company can employ you. Remote jobs may be restricted to a particular country. The default boards lean toward technology companies and include non-engineering roles. Check the employer listing before applying.

## Privacy and data

- The local Python service binds to the loopback interface on a random port. A random launch link unlocks the catalog. There is no account signup, cloud service or API key to configure.
- The CV parser and scoring code run in your browser. The app has no CV upload endpoint. It keeps detected skills and saved jobs in tab memory. It does not read email, contact employers, use a language model or submit applications.
- Setup contacts the Python package index and npm registry. The app reads the [public Ashby job posting API](https://developers.ashbyhq.com/docs/public-job-posting-api) for a fixed set of employers, independently of your CV. Following a posting link visits the hiring site.
- The local cache at `~/.jobshare/boards.gz` holds public job details and skill tags. The app checks for a refresh when you load it after 24 hours. An empty or failed board response preserves earlier results. Missing roles are flagged until a second complete scan at least a day later. Records last observed more than seven days ago are hidden. To clear the cache, stop the app and delete this file.
- This is a local, single-person app. Keep it on your own computer. Avoid publishing local link files, personal documents or browser screenshots with private data.

## Customize and test

Edit [boards.json](jobshare/boards.json) to select Ashby boards. Use the account segment from the employer's official Ashby link as the key and its display name as the value. Remove the local cache to refresh immediately. [skills.json](jobshare/skills.json) defines recognized skills and aliases. The matching rules are in [rank.mjs](jobshare/static/rank.mjs).

After running the launcher once, activate the local virtual environment and run the offline tests. The matching tests use Node.js 22 or later. End users only need Python and a current browser.

```sh
. .venv/bin/activate
python -m unittest -v
node --test test_match.mjs
```

Use synthetic examples for tests and issues. To update the PDF reader, pin the new `pdfjs-dist` version in the npm lockfile and test the launcher from a fresh checkout. The launcher checks the package integrity against that lockfile and copies only the reader, worker and license.

## License

The application code is [MIT licensed](LICENSE). [PDF.js](https://github.com/mozilla/pdf.js) is distributed separately under Apache-2.0. Job listings belong to their respective publishers.
