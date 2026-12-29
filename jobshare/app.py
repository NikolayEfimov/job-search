"""An isolated Flask app. Its only form accepts an invitation, never a CV."""

import gzip
import hmac
import secrets

from flask import Flask, abort, g, redirect, render_template, request, session, url_for

from .catalog import SKILLS


def create(feed, validate, *, secret, host, secure=True, prefix="/"):
    app = Flask(__name__)
    app.config.update(
        SECRET_KEY=secret,
        TRUSTED_HOSTS=[host],
        SESSION_COOKIE_NAME="jobshare",
        SESSION_COOKIE_PATH=prefix,
        SESSION_COOKIE_SECURE=secure,
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Strict",
        MAX_CONTENT_LENGTH=2048,
    )

    @app.after_request
    def protect(r):
        r.headers.update(
            {
                "Cache-Control": "private, no-store",
                "Referrer-Policy": "no-referrer",
                "X-Content-Type-Options": "nosniff",
                "X-Robots-Tag": "noindex, nofollow",
                "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; worker-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'; connect-src 'none'; form-action "
                + (
                    "'self'"
                    if request.endpoint == "home" and not getattr(g, "matcher", False)
                    else "'none'"
                ),
            }
        )
        if (
            r.mimetype == "text/html"
            and r.status_code == 200
            and r.calculate_content_length() > 12000
            and request.accept_encodings["gzip"]
        ):
            r.data = gzip.compress(r.data, compresslevel=3)
            r.headers["Content-Encoding"] = "gzip"
            r.vary.add("Accept-Encoding")
        return r

    @app.route("/", methods=["GET", "POST"])
    def home():
        if request.method == "POST":
            if (
                request.mimetype != "application/x-www-form-urlencoded"
                or not session.get("csrf")
                or not hmac.compare_digest(
                    session["csrf"].encode(), request.form.get("csrf", "").encode()
                )
            ):
                abort(403)
            if request.form.get("exit"):
                session.clear()
                return redirect(url_for("home"), 303)
            value = request.form.get("invite", "")
            if not validate(value):
                return render_template("enter.html", error=True), 403
            session.clear()
            # The signing key is unique to this launch. Never copy the
            # reusable launch link into the browser's signed session.
            session["authorized"] = True
            return redirect(url_for("home"), 303)
        session.setdefault("csrf", secrets.token_urlsafe(24))
        if session.get("authorized") is not True:
            return render_template("enter.html", error=False)
        g.matcher = True
        jobs, busy = feed.snapshot()
        if busy and feed.initial and not request.args.get("ready"):
            return render_template("matcher.html", jobs=[], busy=True, loaded=len(jobs))
        return render_template(
            "matcher.html",
            jobs=jobs,
            busy=busy,
            skills=SKILLS,
            companies=len({j["company"] for j in jobs}),
        )

    return app
