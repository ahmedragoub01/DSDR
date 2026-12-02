/* ═══════════════════════════════════════════════════════════════
   actions.js — Data-cleaning transformations
   Each action: { l, col?, run(ds, params), py(params) }
   ═══════════════════════════════════════════════════════════════ */

function ci(d, n) {
  const j = d.cols.indexOf(n);
  if (j < 0) throw Error("Unknown column.");
  return j;
}

function addV(ds, label, py, parent) {
  const v = { id: st.V.length, parent, label, py, ds, p: prof(ds) };
  st.V.push(v);
  st.cur = v.id;
  return v;
}

const A = {
  dedupe: {
    l: "Remove duplicates",
    run: (d) => {
      const s = new Set();
      const rows = d.rows.filter((r) => {
        const k = JSON.stringify(r);
        if (s.has(k)) return false;
        s.add(k); return true;
      });
      return [{ ...d, rows },
        `Removed ${d.rows.length - rows.length} duplicate rows.`];
    },
    py: () => "df = df.drop_duplicates().reset_index(drop=True)",
  },

  impute: {
    l: "Impute", col: 1,
    run: (d, p) => {
      const j = ci(d, p.col);
      if (p.col === st.target && st.mode === "ml")
        throw Error("Never impute the prediction target.");
      const vals = d.rows.map((r) => r[j]).filter((x) => x !== null);
      if (!vals.length) throw Error("Column is entirely missing.");
      let f;
      if (p.how === "mode") {
        const c = {};
        vals.forEach((x) => (c[x] = (c[x] || 0) + 1));
        f = Object.entries(c).sort((a, b) => b[1] - a[1])[0][0];
        if (typeof vals[0] === "number") f = +f;
      } else {
        if (typeof vals[0] !== "number")
          throw Error("Median/mean need a numeric column; use mode.");
        const s = [...vals].sort((a, b) => a - b);
        f = p.how === "mean"
          ? vals.reduce((a, b) => a + b, 0) / vals.length
          : quant(s, 0.5);
      }
      const m = d.rows.filter((r) => r[j] === null).length;
      if (!m) throw Error("No missing values in this column.");
      const rows = d.rows.map((r) => [
        ...r.slice(), r[j] === null ? 1 : 0,
      ]);
      rows.forEach((r) => { if (r[j] === null) r[j] = f; });
      return [
        { cols: [...d.cols, p.col + "_was_missing"], rows },
        `Filled ${m} values in ${p.col} with the ${p.how} ` +
        `(${typeof f === "number" ? +f.toFixed(4) : f}) ` +
        `and added ${p.col}_was_missing.`,
      ];
    },
    py: (p) =>
      `df[${q(p.col + "_was_missing")}] = df[${q(p.col)}].isna().astype(int)\n` +
      `df[${q(p.col)}] = df[${q(p.col)}].fillna(` +
      `${p.how === "mode"
        ? `df[${q(p.col)}].mode().iloc[0]`
        : `df[${q(p.col)}].${p.how}()`})`,
  },

  dropna: {
    l: "Drop rows with missing", col: 1,
    run: (d, p) => {
      const j = ci(d, p.col);
      const rows = d.rows.filter((r) => r[j] !== null);
      return [{ ...d, rows },
        `Removed ${d.rows.length - rows.length} rows ` +
        `with missing ${p.col}.`];
    },
    py: (p) =>
      `df = df.dropna(subset=[${q(p.col)}]).reset_index(drop=True)`,
  },

  clip: {
    l: "Clip outliers (IQR)", col: 1,
    run: (d, p) => {
      const j = ci(d, p.col);
      const c = prof(d).cols[j];
      if (!c.num) throw Error("Clipping needs a numeric column.");
      if (!c.out) throw Error("No IQR outliers to clip.");
      let k = 0;
      const rows = d.rows.map((r) => {
        const x = r[j];
        if (x === null || (x >= c.s.lo && x <= c.s.hi)) return r;
        k++;
        const n = r.slice();
        n[j] = x < c.s.lo ? c.s.lo : c.s.hi;
        return n;
      });
      return [{ ...d, rows },
        `Clipped ${k} values in ${p.col} to ` +
        `[${c.s.lo.toPrecision(4)}, ${c.s.hi.toPrecision(4)}].`];
    },
    py: (p) =>
      `_q1, _q3 = df[${q(p.col)}].quantile([.25, .75]); ` +
      `_i = _q3 - _q1\n` +
      `df[${q(p.col)}] = df[${q(p.col)}].clip(_q1 - 1.5*_i, _q3 + 1.5*_i)`,
  },

  log1p: {
    l: "log1p transform", col: 1,
    run: (d, p) => {
      const j = ci(d, p.col);
      if (d.rows.some((r) => typeof r[j] !== "number" && r[j] !== null))
        throw Error("log1p needs a numeric column.");
      if (d.rows.some((r) => r[j] < 0))
        throw Error("Negative values: log1p is not valid here.");
      return [
        {
          ...d,
          rows: d.rows.map((r) => {
            const n = r.slice();
            if (n[j] !== null) n[j] = Math.log1p(n[j]);
            return n;
          }),
        },
        `Applied log1p to ${p.col}.`,
      ];
    },
    py: (p) => `df[${q(p.col)}] = np.log1p(df[${q(p.col)}])`,
  },

  drop: {
    l: "Drop column", col: 1,
    run: (d, p) => {
      const j = ci(d, p.col);
      if (p.col === st.target) throw Error("The target column can't be dropped.");
      if (d.cols.length < 2) throw Error("Can't drop the only column.");
      return [
        {
          cols: d.cols.filter((_, i) => i !== j),
          rows: d.rows.map((r) => r.filter((_, i) => i !== j)),
        },
        `Dropped column ${p.col}.`,
      ];
    },
    py: (p) => `df = df.drop(columns=[${q(p.col)}])`,
  },

  norm: {
    l: "Trim & lowercase text", col: 1,
    run: (d, p) => {
      const j = ci(d, p.col);
      return [
        {
          ...d,
          rows: d.rows.map((r) => {
            const n = r.slice();
            if (typeof n[j] === "string") n[j] = n[j].trim().toLowerCase();
            return n;
          }),
        },
        `Normalised text variants in ${p.col}.`,
      ];
    },
    py: (p) =>
      `df[${q(p.col)}] = df[${q(p.col)}].str.strip().str.lower()`,
  },

  tonum: {
    l: "Convert text to number", col: 1,
    run: (d, p) => {
      const j = ci(d, p.col);
      let bad = 0;
      const rows = d.rows.map((r) => {
        const n = r.slice();
        const x = n[j];
        if (typeof x === "string") {
          const v = parseFloat(x.replace(/[^0-9.\-]/g, ""));
          if (isNaN(v)) { bad++; n[j] = null; }
          else n[j] = v;
        }
        return n;
      });
      return [{ ...d, rows },
        `Converted ${p.col} to numbers (${bad} unparseable → missing).`];
    },
    py: (p) =>
      `df[${q(p.col)}] = pd.to_numeric(` +
      `df[${q(p.col)}].astype(str).str.replace(` +
      `r"[^0-9.\\\\-]", "", regex=True), errors="coerce")`,
  },
};

function run(a, p = {}) {
  const v = D();
  try {
    const [ds, msg] = A[a].run(v.ds, p);
    const nv = addV(
      ds,
      A[a].l + (p.col ? " · " + p.col : ""),
      A[a].py(p),
      v.id,
    );
    st.fl  = null;
    st.res = { msg, from: v.id, to: nv.id };
  } catch (e) {
    toast(e.message, 1);
  }
  render();
}
