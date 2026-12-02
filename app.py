"""Dataset Lab — Flask routes (thin controller).

All data processing happens in the visitor's browser.  This server:
  1. serves static files (HTML / CSS / JS),
  2. forwards a small, sanitised summary (never rows) to Groq,
  3. generates matplotlib charts on request.
"""
import os

from flask import Flask, jsonify, request, send_from_directory

from db import BASE, GROQ_KEY, limited
import llm
import charts

# ── Flask app ────────────────────────────────────────────────────
app = Flask(__name__, static_folder=None)
app.config["MAX_CONTENT_LENGTH"] = 32 * 1024 * 1024  # 32MB allows dataset slices for charts

STATIC = BASE / "static"


# ── Security headers ─────────────────────────────────────────────
@app.after_request
def headers(r):
    r.headers["X-Content-Type-Options"] = "nosniff"
    r.headers["Referrer-Policy"] = "no-referrer"
    csp = (
        "default-src 'none'; "
        "script-src 'self'; "
        "style-src 'self' https://fonts.googleapis.com; "
        "font-src https://fonts.gstatic.com; "
        "connect-src 'self'; "
        "img-src 'self' data:; "
        "base-uri 'none'; "
        "form-action 'none'"
    )
    r.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
    r.headers["Pragma"] = "no-cache"
    r.headers["Expires"] = "0"
    r.headers["Content-Security-Policy"] = csp
    return r


# ── Page routes ──────────────────────────────────────────────────
@app.get("/")
def index():
    return send_from_directory(BASE, "index.html")


@app.get("/static/<path:filename>")
def static_file(filename):
    return send_from_directory(STATIC, filename)


# ── API routes ───────────────────────────────────────────────────
@app.get("/api/status")
def status():
    return jsonify({"groq": bool(GROQ_KEY)})


@app.post("/api/suggest")
def suggest():
    body = request.get_json(silent=True) or {}
    ip = (
        request.headers
        .get("X-Forwarded-For", request.remote_addr or "?")
        .split(",")[0]
        .strip()
    )
    if limited(ip):
        return jsonify({
            "error": "Rate limit reached. Try again in a few minutes."
        }), 429

    payload, code = llm.suggest(body)
    return jsonify(payload), code


@app.post("/api/chart")
def chart():
    """Render a matplotlib chart from the posted spec."""
    spec = request.get_json(silent=True) or {}
    payload, code = charts.render_chart(spec)
    return jsonify(payload), code


# ── Error handler ────────────────────────────────────────────────
@app.errorhandler(413)
def too_big(_):
    return jsonify({"error": "Request too large."}), 413


# ── Dev server ───────────────────────────────────────────────────
if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=int(os.getenv("PORT", "5000")),
        debug=os.getenv("FLASK_DEBUG", "0") == "1",
    )