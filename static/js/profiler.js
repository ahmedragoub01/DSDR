/* ═══════════════════════════════════════════════════════════════
   profiler.js — Column profiling, statistics, correlation
   ═══════════════════════════════════════════════════════════════ */

function quant(s, p) {
  const i = (s.length - 1) * p;
  const l = Math.floor(i);
  return s[l] + (s[Math.min(l + 1, s.length - 1)] - s[l]) * (i - l);
}

function pa(x, y) {
  let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < x.length; i++) {
    const a = x[i], b = y[i];
    if (a === null || b === null) continue;
    n++; sx += a; sy += b;
    sxx += a * a; syy += b * b; sxy += a * b;
  }
  const d = Math.sqrt((n * sxx - sx * sx) * (n * syy - sy * sy));
  return n > 2 && d > 0 ? (n * sxy - sx * sy) / d : null;
}

function prof(ds) {
  const n = ds.rows.length;
  const cols = ds.cols.map((name, j) => {
    const all = ds.rows.map((r) => r[j]);
    const nn  = all.filter((x) => x !== null);
    const u   = new Set(nn).size;
    const num = nn.length > 0 && nn.every((x) => typeof x === "number");

    const c = {
      name, j,
      n: nn.length,
      missing: n - nn.length,
      mp: n ? ((n - nn.length) / n) * 100 : 0,
      u, num,
      type: "categorical",
      flags: [],
      all,
    };

    if (num) {
      c.type =
        u === 2 && nn.every((x) => x === 0 || x === 1)
          ? "binary" : "numeric";
      const s   = [...nn].sort((a, b) => a - b);
      const m   = nn.reduce((a, b) => a + b, 0) / nn.length;
      const sd  = Math.sqrt(
        nn.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, nn.length - 1),
      );
      const q1  = quant(s, 0.25);
      const q3  = quant(s, 0.75);
      const iqr = q3 - q1;
      const N   = nn.length;
      c.s = {
        min: s[0], max: s[N - 1],
        mean: m, median: quant(s, 0.5), std: sd,
        lo: q1 - 1.5 * iqr, hi: q3 + 1.5 * iqr,
        skew:
          N >= 10 && sd > 0
            ? (nn.reduce((a, b) => a + ((b - m) / sd) ** 3, 0) * N) /
              ((N - 1) * (N - 2))
            : null,
      };
      c.out = iqr > 0 ? nn.filter((x) => x < c.s.lo || x > c.s.hi).length : 0;

      if (
        N > 20 && u >= 0.95 * N && nn.every(Number.isInteger) &&
        (/(^|_)id$|^id|key|index/i.test(name) || s[N - 1] - s[0] <= 1.1 * N)
      )
        c.type = "id";
    } else if (nn.length) {
      const dt =
        nn.filter((x) => DATE.test(x)).length >= 0.9 * nn.length;
      const tn =
        !dt &&
        nn.filter((x) => TXTNUM.test(x)).length >= 0.9 * nn.length;

      c.type =
        dt ? "date"
        : u === 2 ? "binary"
        : u >= 0.95 * nn.length && nn.length > 20 && !tn ? "id"
        : "categorical";

      if (tn) c.flags.push("numtext");

      const g = {}, f = {};
      nn.forEach((x) => {
        (g[x.toLowerCase()] ??= new Set()).add(x);
        f[x] = (f[x] || 0) + 1;
      });
      c.cg  = Object.values(g).filter((s) => s.size > 1).length;
      c.top = Object.entries(f)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8);
    }
    return c;
  });

  /* Detect duplicates */
  const seen = new Set(), dup = new Set();
  ds.rows.forEach((r, i) => {
    const k = JSON.stringify(r);
    seen.has(k) ? dup.add(i) : seen.add(k);
  });

  /* Correlations between numeric columns */
  const nc  = cols.filter((c) => c.type === "numeric").slice(0, 25);
  const cor = [];
  for (let a = 0; a < nc.length; a++) {
    for (let b = a + 1; b < nc.length; b++) {
      const r = pa(nc[a].all, nc[b].all);
      if (r !== null) cor.push({ a: nc[a].name, b: nc[b].name, r });
    }
  }
  cor.sort((x, y) => Math.abs(y.r) - Math.abs(x.r));

  return {
    n, cols, dup, cor,
    mc: cols.reduce((a, c) => a + c.missing, 0),
  };
}

/* ── Helpers used by other modules ───────────────────────────── */
const by = (p, n) => p.cols.find((c) => c.name === n);

function tvec(p, t) {
  const c = by(p, t);
  if (!c) return null;
  if (c.num) return c.all;
  const lv = [...new Set(c.all.filter((x) => x !== null))].sort();
  return lv.length === 2
    ? c.all.map((x) => (x === null ? null : +(x === lv[1])))
    : null;
}
