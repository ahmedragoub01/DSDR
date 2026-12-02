"""Shared configuration, rate-limiting state, and utility functions.

Keeps all env-loading and request-counting logic in one place so
app.py and llm.py stay focused on their own concerns.
"""
import os
import time
from collections import defaultdict, deque
from pathlib import Path

# ── Paths ────────────────────────────────────────────────────────
BASE = Path(__file__).resolve().parent

# ── Environment ──────────────────────────────────────────────────

def load_env(path=None):
    """Tiny .env reader (no dependency); real environment variables win."""
    path = path or BASE / ".env"
    if path.exists():
        for line in path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip().strip("\"'"))


load_env()

GROQ_KEY   = os.getenv("GROQ_API_KEY", "").strip()
GROQ_MODEL = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile").strip()
PER_IP     = int(os.getenv("RATE_LIMIT_PER_10MIN", "15"))
DAILY      = int(os.getenv("DAILY_CALL_CAP", "300"))
GROQ_URL   = "https://api.groq.com/openai/v1/chat/completions"

# ── Rate limiter ─────────────────────────────────────────────────
_hits = defaultdict(deque)
_day  = {"d": time.strftime("%Y-%m-%d"), "n": 0}


def limited(ip: str) -> bool:
    """Return True when *ip* has exceeded its rate budget."""
    now = time.time()
    q = _hits[ip]
    while q and now - q[0] > 600:
        q.popleft()
    today = time.strftime("%Y-%m-%d")
    if _day["d"] != today:
        _day.update(d=today, n=0)
    if len(q) >= PER_IP or _day["n"] >= DAILY:
        return True
    q.append(now)
    _day["n"] += 1
    return False

# ── Sanitisation helpers ─────────────────────────────────────────

def s(v, n=120):
    """Truncate a value to at most *n* characters."""
    return str(v if v is not None else "")[:n]


def num(v):
    """Return *v* only if it's a real number (not bool)."""
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) else None
