/* ═══════════════════════════════════════════════════════════════
   alerts.js — Data-quality findings & "what experiments say"
   ═══════════════════════════════════════════════════════════════ */

function alerts(v) {
  const p = v.p;
  const L = [];
  const T = st.mode === "ml" ? st.target : "";
  const add = (item) => L.push({
    sev: item.sev || "info",
    column: item.column || null,
    badge: item.badge || null,
    title: item.title,
    detail: item.detail,
    pred: item.pred || null,
    fix: item.fix || [],
  });

  if (p.dup.size) {
    add({
      sev: "warn",
      column: null,
      badge: `${p.dup.size} Duplicate Rows`,
      title: "Duplicate Records Detected",
      detail: `Found ${p.dup.size.toLocaleString()} exact duplicate rows. Unless recurring identical transactions are valid in your business logic, deduplication prevents artificial skew in model training.`,
      pred: (r, i) => p.dup.has(i),
      fix: [{ a: "dedupe", l: "Remove Duplicate Rows", danger: true }],
    });
  }

  p.cols.forEach((c) => {
    const isT = c.name === T;

    if (c.missing) {
      if (isT) {
        add({
          sev: "bad",
          column: c.name,
          badge: `${c.mp.toFixed(1)}% Missing Target`,
          title: `Target Column "${c.name}" Has Missing Labels`,
          detail: `${c.missing.toLocaleString()} row(s) lack target values. In supervised learning, imputing missing targets introduces artificial bias; dropping unlabelled rows ensures clean evaluation.`,
          pred: (r) => r[c.j] === null,
          fix: [{ a: "dropna", p: { col: c.name }, l: "Drop Unlabelled Rows", danger: true }],
        });
      } else if (c.mp > 40) {
        add({
          sev: "bad",
          column: c.name,
          badge: `${c.mp.toFixed(1)}% Blank`,
          title: `Column "${c.name}" Is Predominantly Empty`,
          detail: `${c.missing.toLocaleString()} of ${p.n.toLocaleString()} records (${c.mp.toFixed(1)}%) are blank. When over 40% of data is missing, column removal is statistically safer than imputation.`,
          pred: (r) => r[c.j] === null,
          fix: [{ a: "drop", p: { col: c.name }, l: "Drop Column", danger: true }],
        });
      } else {
        add({
          sev: "warn",
          column: c.name,
          badge: `${c.mp.toFixed(1)}% Missing`,
          title: `Missing Values in "${c.name}"`,
          detail: `${c.missing.toLocaleString()} row(s) are blank. Imputing with the ${c.num ? "median" : "mode"} retains sample size while recording a missing-indicator flag to preserve predictive signal.`,
          pred: (r) => r[c.j] === null,
          fix: st.mode === "ml" ? [] : [
            { a: "impute", p: { col: c.name, how: c.num ? "median" : "mode" }, l: c.num ? "Impute with Median" : "Impute with Mode" },
            { a: "dropna", p: { col: c.name }, l: "Drop Missing Rows", danger: true },
          ],
        });
      }
    }

    if (c.u <= 1 && c.n) {
      add({
        sev: "info",
        column: c.name,
        badge: "Zero Variance",
        title: `Constant Values in "${c.name}"`,
        detail: `All ${p.n.toLocaleString()} records share the exact same value. Zero-variance features carry no statistical information and increase computation overhead.`,
        pred: null,
        fix: isT ? [] : [{ a: "drop", p: { col: c.name }, l: "Drop Column", danger: true }],
      });
    }

    if (c.type === "id" && !isT) {
      add({
        sev: "info",
        column: c.name,
        badge: "Identifier Key",
        title: `"${c.name}" Appears to Be a Row Identifier`,
        detail: `Almost all values are distinct IDs. Predictive models risk memorizing sequential numbers rather than learning generalizable behavioral patterns.`,
        pred: null,
        fix: [{ a: "drop", p: { col: c.name }, l: "Drop ID Column", danger: true }],
      });
    }

    if (c.flags.includes("numtext")) {
      add({
        sev: "warn",
        column: c.name,
        badge: "Text Formatting",
        title: `Numeric Values Stored as Text in "${c.name}"`,
        detail: `Values containing formatting symbols like "$" or "%" are currently parsed as strings. Parsing them to numbers unlocks statistical charts and regression.`,
        pred: (r) => typeof r[c.j] === "string",
        fix: [{ a: "tonum", p: { col: c.name }, l: "Parse as Numbers" }],
      });
    }

    if (c.cg) {
      add({
        sev: "warn",
        column: c.name,
        badge: `${c.cg} Variant(s)`,
        title: `Inconsistent Casing or Spacing in "${c.name}"`,
        detail: `Found ${c.cg} category variations due to capitalization or whitespace discrepancies (e.g. "Monthly" vs "monthly"). Normalizing unifies groups.`,
        pred: null,
        fix: [{ a: "norm", p: { col: c.name }, l: "Trim & Lowercase" }],
      });
    }

    if (c.out && c.type === "numeric") {
      add({
        sev: "info",
        column: c.name,
        badge: `${c.out} Outliers`,
        title: `Distribution Outliers in "${c.name}"`,
        detail: `${c.out.toLocaleString()} value(s) exceed standard 1.5× IQR boundaries. Capping values to the 5th and 95th percentiles protects models from extreme spikes.`,
        pred: (r) => typeof r[c.j] === "number" && (r[c.j] < c.s.lo || r[c.j] > c.s.hi),
        fix: [{ a: "clip", p: { col: c.name }, l: "Clip IQR Outliers" }],
      });
    }

    if (c.s && c.s.skew !== null && Math.abs(c.s.skew) >= 1.5 && c.s.min >= 0 && c.type === "numeric") {
      add({
        sev: "info",
        column: c.name,
        badge: `Skew ${c.s.skew.toFixed(2)}`,
        title: `Heavy Distribution Skew in "${c.name}"`,
        detail: `Values cluster heavily toward zero with an extended tail. Applying a log1p transform stabilizes variance and normalizes residual errors.`,
        pred: null,
        fix: [{ a: "log1p", p: { col: c.name }, l: "Apply log1p Transform" }],
      });
    }
  });

  if (T) {
    const ty = tvec(p, T);
    if (ty) {
      p.cols.forEach((c) => {
        if (c.name === T || c.type !== "numeric") return;
        const r = pa(c.all, ty);
        if (r !== null && Math.abs(r) >= 0.98) {
          add({
            sev: "bad",
            column: c.name,
            badge: `Correlation ${r.toFixed(3)}`,
            title: `High Risk of Target Leakage in "${c.name}"`,
            detail: `Shows an exceptionally high correlation (${r.toFixed(3)}) with target "${T}". Unless available in real-time production, keeping it produces deceptive test accuracy.`,
            pred: null,
            fix: [{ a: "drop", p: { col: c.name }, l: "Exclude Leaky Column", danger: true }],
          });
        }
      });
    }

    const tc = by(p, T);
    if (tc && tc.top && tc.top.length > 1 && tc.top[0][1] / tc.top[tc.top.length - 1][1] >= 3) {
      add({
        sev: "info",
        column: T,
        badge: "Class Imbalance",
        title: `Target Imbalance in "${T}"`,
        detail: `The majority class occurs ${(tc.top[0][1] / tc.top[tc.top.length - 1][1]).toFixed(1)}× more often than the minority. Consider balanced metrics and lift over naive majority guessing.`,
        pred: null,
        fix: [],
      });
    }
  }

  const hi = p.cor.find((x) => Math.abs(x.r) >= 0.9 && x.a !== T && x.b !== T);
  if (hi) {
    add({
      sev: "info",
      column: `${hi.a} & ${hi.b}`,
      badge: `Correlation ${hi.r.toFixed(2)}`,
      title: `Multicollinearity Between "${hi.a}" and "${hi.b}"`,
      detail: `These two columns are strongly correlated (${hi.r.toFixed(2)}). Consider dropping one if linear model coefficients become unstable.`,
      pred: null,
      fix: [],
    });
  }

  return L.sort(
    (a, b) =>
      ["bad", "warn", "info"].indexOf(a.sev) -
      ["bad", "warn", "info"].indexOf(b.sev),
  );
}

/* ── Memory / experiment reasoning ───────────────────────────── */
function pathTo(v) {
  const a = [];
  for (let u = v; u; u = st.V[u.parent]) a.unshift(u);
  return a;
}

function memory(v, AL) {
  const P = pathTo(v);
  P.forEach(ensure);
  const M = [];
  const C = [];
  const pp = (x) => (x * 100).toFixed(1) + " pts";
  const L = P.map((u, i) =>
    i && P[i - 1].score && u.score
      ? lift(u.score) - lift(P[i - 1].score) : null);
  const last = P[P.length - 1];
  const pv = P[P.length - 2];
  const d = L[L.length - 1];

  if (pv && d !== null) {
    const a = last.label;
    if (/Impute/.test(a) && d < -0.01) {
      M.push(`${a} lowered the score by ${pp(-d)}.`);
      C.push({ t: "Go back and test a missing-indicator only, or drop that column",
        w: "Filled-in values can blur real signal; the *_was_missing flag keeps the pattern without inventing numbers.",
        jump: pv.id });
    } else if (/Drop column/.test(a) && d < -0.05) {
      M.push(`${a} cut the score by ${pp(-d)}. That column was probably leaking the answer.`);
      C.push({ t: "Treat the new, lower score as the honest baseline",
        w: "The earlier number was inflated. Build every later comparison on this version." });
    } else if (Math.abs(d) <= 0.01 && /log1p|Clip|Trim|Convert/.test(a)) {
      M.push(`${a} changed the score by only ${pp(d)}.`);
      C.push({ t: "Skip similar transforms and move on",
        w: "This yardstick is insensitive to it. Spend time on a finding that moves the score or on new features." });
    } else if (Math.abs(d) <= 0.01) {
      M.push(`${a} made no clear difference to the score (${pp(d)}).`);
    } else if (d > 0.01) {
      M.push(`${a} improved the score by ${pp(d)}. Keep going in that direction.`);
    } else if (d < -0.01) {
      M.push(`${a} lowered the score by ${pp(-d)}.`);
      C.push({ t: `Undo "${a}" (jump back)`,
        w: "It hurt the measured outcome. Branch from the previous version.",
        jump: pv.id });
    }
  }

  if (L.slice(-2).filter((x) => x !== null && Math.abs(x) <= 0.01).length === 2)
    C.push({ t: "Cleaning has plateaued: change the question",
      w: "Two steps in a row changed nothing. Next ideas: engineer features (ratios, dates → parts), check the target definition, or gather more labelled rows." });

  const top = AL.find((a) => a.fix.length);
  if (top)
    C.push({ t: `${top.title} → ${top.fix[0].l}`,
      w: top.detail, fix: top.fix[0] });

  return { M, C: C.slice(0, 6) };
}
