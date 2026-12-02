/* ═══════════════════════════════════════════════════════════════
   baseline.js — Lightweight ML baseline (logistic / linear)
   ═══════════════════════════════════════════════════════════════ */

function baseline(v, t) {
  const ds   = v.ds, p = v.p;
  const j    = ds.cols.indexOf(t);
  const rows = ds.rows;

  let idx = [];
  rows.forEach((r, i) => { if (r[j] !== null) idx.push(i); });
  if (idx.length < 30)
    throw Error("Baseline needs at least 30 labelled rows.");

  /* Deterministic shuffle (seed 42) */
  let s = 42;
  const rnd = () => {
    s = (s + 0x6d2b79f5) | 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = idx.length - 1; i > 0; i--) {
    const k = Math.floor(rnd() * (i + 1));
    [idx[i], idx[k]] = [idx[k], idx[i]];
  }
  idx = idx.slice(0, 20000);

  const nt = Math.floor(idx.length * 0.2);
  const te = idx.slice(0, nt);
  const tr = idx.slice(nt);
  const tv = tr.map((i) => rows[i][j]);
  const isNum = tv.every((x) => typeof x === "number");
  const lv = [...new Set(tv)].sort();
  let cls = false;

  if (!isNum || lv.length === 2) {
    cls = true;
    if (lv.length !== 2)
      throw Error(
        "Baseline supports binary or numeric targets " +
        "(this one has " + lv.length + " classes).",
      );
  }

  const yv = (i) => (cls ? +(rows[i][j] === lv[1]) : rows[i][j]);

  /* Feature matrix */
  const F = p.cols
    .filter(
      (c) =>
        c.name !== t && c.type !== "id" &&
        c.type !== "date" && c.u > 1,
    )
    .map((c) => {
      const vals = tr.map((i) => rows[i][c.j]).filter((x) => x !== null);
      if (c.num) {
        const qv = [...vals].sort((a, b) => a - b);
        const m  = vals.reduce((a, b) => a + b, 0) / vals.length;
        return {
          c, med: quant(qv, 0.5), m,
          sd: Math.sqrt(
            vals.reduce((a, b) => a + (b - m) ** 2, 0) / vals.length,
          ) || 1,
        };
      }
      const f = {};
      vals.forEach((x) => (f[x] = (f[x] || 0) + 1));
      return {
        c,
        lv: Object.entries(f)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8)
          .map((e) => e[0]),
      };
    });

  if (!F.length) throw Error("No usable feature columns.");

  const vec = (i) => {
    const o = [];
    for (const f of F) {
      const x = rows[i][f.c.j];
      if (f.lv) f.lv.forEach((l) => o.push(+(x === l)));
      else o.push(((x === null ? f.med : x) - f.m) / f.sd);
    }
    return o;
  };

  const X  = tr.map(vec);
  const Y  = tr.map(yv);
  const P  = X[0].length;
  const ym = cls ? 0 : Y.reduce((a, b) => a + b, 0) / Y.length;
  const ys = cls
    ? 1
    : Math.sqrt(Y.reduce((a, b) => a + (b - ym) ** 2, 0) / Y.length) || 1;

  const w = new Array(P).fill(0);
  let b = 0;

  /* Train (SGD, 250 epochs) */
  for (let e = 0; e < 250; e++) {
    const g = new Array(P).fill(0);
    let gb = 0;
    for (let i = 0; i < X.length; i++) {
      let z = b;
      for (let k = 0; k < P; k++) z += w[k] * X[i][k];
      const er =
        (cls ? 1 / (1 + Math.exp(-z)) : z) -
        (cls ? Y[i] : (Y[i] - ym) / ys);
      for (let k = 0; k < P; k++) g[k] += er * X[i][k];
      gb += er;
    }
    for (let k = 0; k < P; k++)
      w[k] -= 0.1 * (g[k] / X.length + 0.001 * w[k]);
    b -= (0.1 * gb) / X.length;
  }

  /* Predict on test split */
  const pr = (i) => {
    const x = vec(i);
    let z = b;
    for (let k = 0; k < P; k++) z += w[k] * x[k];
    return cls ? +(z > 0) : z * ys + ym;
  };

  const T  = te.map(yv);
  const PR = te.map(pr);

  if (cls) {
    const maj =
      Y.reduce((a, c) => a + c, 0) / Y.length >= 0.5 ? 1 : 0;
    const acc  = T.filter((y, i) => y === PR[i]).length / T.length;
    const base = T.filter((y) => y === maj).length / T.length;
    return { cls, score: acc, base, lift: acc - base,
             n: T.length, k: F.length };
  }

  const rm = Math.sqrt(
    T.reduce((a, y, i) => a + (y - PR[i]) ** 2, 0) / T.length,
  );
  const bm = Math.sqrt(
    T.reduce((a, y) => a + (y - ym) ** 2, 0) / T.length,
  );
  return { cls, score: rm, base: bm, lift: bm ? 1 - rm / bm : 0,
           n: T.length, k: F.length };
}

/* ── Formatting helpers ──────────────────────────────────────── */
const fmtS = (s) =>
  s
    ? s.cls
      ? `accuracy ${(s.score * 100).toFixed(1)}% vs ` +
        `${(s.base * 100).toFixed(1)}% for always guessing the majority`
      : `RMSE ${s.score.toFixed(3)} vs ${s.base.toFixed(3)} ` +
        `for always guessing the mean`
    : "";

const lift = (s) => (s ? s.lift : null);

function ensure(v) {
  const k = st.mode + "|" + st.target;
  if (v.sk === k) return;
  v.sk = k;
  v.score = null;
  v.err = "";
  if (st.mode === "ml" && st.target && v.ds.cols.includes(st.target)) {
    try { v.score = baseline(v, st.target); }
    catch (e) { v.err = e.message; }
  }
}
