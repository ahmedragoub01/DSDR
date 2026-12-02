/* ═══════════════════════════════════════════════════════════════
   sidebar.js — Right-panel / Drawer rendering (Zero emojis)
   Readiness checklist, version branching, side-by-side comparison.
   ═══════════════════════════════════════════════════════════════ */

function renderSidebar(v, p, AL, ml) {
  /* Next step + readiness */
  const top = AL.find((a) => a.fix.length);
  const chk = [["Duplicates handled", !p.dup.size]];
  if (ml) {
    chk.unshift(
      ["Target chosen", !!st.target],
      ["No leakage warnings", !AL.some((a) => a.title.startsWith("Possible leakage"))],
      ["Target has no missing labels", !!st.target && !(by(p, st.target) || {}).missing],
      ["Baseline measured", !!v.score],
    );
  }

  const nx = $("#nx");
  if (nx) {
    nx.innerHTML =
      `<p style="margin-bottom:10px">${
        top
          ? `<b>Recommended Next Step:</b> ${esc(top.title)} &rarr; ${esc(top.fix[0].l)}`
          : ml && !st.target
            ? "<b>Choose a prediction target in the ML tab to unlock model scoring.</b>"
            : "<b>No high-priority diagnostics pending.</b> Explore visualizations or inspect columns."
      }</p>` +
      `<div style="display:flex;flex-direction:column;gap:6px;margin-bottom:10px">` +
      chk
        .map(
          ([l, o]) =>
            `<div style="display:flex;align-items:center;gap:8px">` +
            `<span class="status-badge ${o ? "ok" : "no"}">${o ? "Passed" : "Pending"}</span>` +
            `<span class="sm2">${esc(l)}</span>` +
            `</div>`,
        )
        .join("") +
      `</div>` +
      (v.score
        ? `<p class="sm2 mut"><b>Current Baseline:</b> ${fmtS(v.score)} ` +
          `(${v.score.n.toLocaleString()} test rows, ${v.score.k} features).</p>`
        : v.err
          ? `<p class="sm2" style="color:var(--bad)">${esc(v.err)}</p>`
          : "");
  }

  /* Versions Tree */
  const dp = (x) => {
    let d = 0;
    for (let u = st.V[x]; u && u.parent !== null; u = st.V[u.parent]) d++;
    return d;
  };

  const vs = $("#vs");
  if (vs) {
    vs.innerHTML = [...st.V]
      .reverse()
      .map((x) => {
        ensure(x);
        const isCurrent = x.id === st.cur;
        return (
          `<div class="v ${isCurrent ? "cur" : ""}" ` +
          `style="padding-left:${Math.min(dp(x.id), 6) * 12 + 8}px">` +
          `<span class="badge" style="font-family:var(--font-mono)">v${x.id}</span>` +
          `<span style="flex:1;min-width:0">${esc(x.label)}<br>` +
          `<span class="mut sm2">${x.p.n.toLocaleString()} rows &middot; ${x.p.cols.length} cols` +
          `${
            x.score
              ? ` &middot; ${
                  x.score.cls
                    ? (x.score.score * 100).toFixed(1) + "% acc"
                    : "RMSE " + x.score.score.toFixed(2)
                }`
              : ""
          }${x.parent !== null ? ` &middot; from v${x.parent}` : ""}` +
          `</span></span>` +
          `${
            isCurrent
              ? '<span class="badge" style="background:var(--acbg);color:var(--primary)">Active</span>'
              : `<button class="btn sm" data-act="jump" data-id="${x.id}">Jump</button>`
          }</div>`
        );
      })
      .join("");
  }

  /* Version Compare Selector */
  const cmp = $("#cmp");
  if (cmp) {
    cmp.innerHTML =
      `<option value="">— Select a version to compare —</option>` +
      st.V
        .filter((x) => x.id !== st.cur)
        .map(
          (x) =>
            `<option value="${x.id}" ${
              String(x.id) === st.cmp ? "selected" : ""
            }>v${x.id}: ${esc(x.label)}</option>`,
        )
        .join("");
  }

  const cmpT = $("#cmpT");
  if (cmpT) {
    const o = st.V[st.cmp];
    if (o) {
      ensure(o);
      const r = (n, a, b) => `<tr><td>${n}</td><td>${a}</td><td>${b}</td></tr>`;
      cmpT.innerHTML =
        `<table><tr><th>Metric</th><th>v${o.id}</th><th>v${v.id} (Current)</th></tr>` +
        r("Rows", o.p.n.toLocaleString(), p.n.toLocaleString()) +
        r("Columns", o.p.cols.length, p.cols.length) +
        r("Missing Cells", o.p.mc.toLocaleString(), p.mc.toLocaleString()) +
        r("Duplicate Rows", o.p.dup.size.toLocaleString(), p.dup.size.toLocaleString()) +
        (o.score || v.score
          ? r(
              "Lift vs Naive",
              o.score ? (lift(o.score) * 100).toFixed(1) + " pts" : "—",
              v.score ? (lift(v.score) * 100).toFixed(1) + " pts" : "—",
            )
          : "") +
        `</table>`;
    } else {
      cmpT.innerHTML = "";
    }
  }

  /* Latest Experiment Result Card */
  const R  = st.res;
  const rc = $("#res");
  if (rc) {
    if (R && st.V[R.to]) {
      const a = st.V[R.from];
      const b = st.V[R.to];
      ensure(a);
      ensure(b);
      let vd = "";
      if (a.score && b.score) {
        const d = lift(b.score) - lift(a.score);
        vd =
          d > 0.01
            ? `<div class="vd good">Improvement Measured: ${fmtS(b.score)} (lift increased by ${(d * 100).toFixed(1)} pts).</div>`
            : d < -0.01
              ? `<div class="vd bad">Score Decreased: ${fmtS(b.score)}. Consider branching back to v${a.id}.</div>`
              : `<div class="vd flat">Neutral outcome: No significant score difference (${fmtS(b.score)}).</div>`;
      }
      rc.hidden = false;
      rc.innerHTML =
        `<h2>Latest Transformation &middot; v${a.id} &rarr; v${b.id}</h2>` +
        `<p>${esc(R.msg)}</p>${vd}` +
        `<p class="sm2 mut">Rows: ${a.p.n.toLocaleString()} &rarr; ${b.p.n.toLocaleString()} &middot; ` +
        `Missing: ${a.p.mc} &rarr; ${b.p.mc} &middot; ` +
        `Duplicates: ${a.p.dup.size} &rarr; ${b.p.dup.size}</p>` +
        `<details><summary>View Pandas Equivalent Code</summary>` +
        `<pre class="mono sm2" style="background:var(--surface);padding:8px;border-radius:4px;overflow:auto;margin-top:6px">${esc(b.py)}</pre></details>`;
    } else {
      rc.hidden = true;
    }
  }
}
