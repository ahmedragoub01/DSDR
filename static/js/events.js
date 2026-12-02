/* ═══════════════════════════════════════════════════════════════
   events.js — Event Listeners & Interaction Dispatcher
   Zero emojis, 120Hz silky feel, keyboard & click delegation.
   ═══════════════════════════════════════════════════════════════ */

/* ── Download Helpers ────────────────────────────────────────── */
function dl(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

const cell = (x) =>
  x === null
    ? ""
    : /[",\n]/.test(String(x))
      ? '"' + String(x).replace(/"/g, '""') + '"'
      : String(x);

function script() {
  const path = [];
  for (let v = D(); v; v = st.V[v.parent]) path.unshift(v);
  return (
    `import numpy as np\nimport pandas as pd\n\n` +
    `# Reproduces the data-cleaning steps from Dataset Doctor\n` +
    `df = pd.read_csv(${q(st.file)}, ` +
    `na_values=["","NA","N/A","nan","null","None","?","-","--","-999","-9999"], ` +
    `skipinitialspace=True)\n\n` +
    path
      .filter((v) => v.py)
      .map((v) => `# ${v.label}\n${v.py}`)
      .join("\n\n") +
    `\n\ndf.to_csv("cleaned.csv", index=False)\nprint("Cleaned data saved to cleaned.csv")\n`
  );
}

/* ── Master Click Delegation ─────────────────────────────────── */
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-act]");
  if (!b) {
    /* Handle drawer backdrop click to close */
    if (e.target.id === "drawerBackdrop") {
      closeRowDrawer();
    }
    return;
  }
  const d = b.dataset;
  const a = d.act;

  if (a === "pick") {
    $("#fi").click();
  } else if (a === "demo") {
    if (D() && !(await ask("Replace the current investigation with the demo?"))) {
      return;
    }
    demo();
  } else if (a === "tab") {
    st.activeTab = d.tab;
    render();
  } else if (a === "sortcol") {
    const col = d.c;
    if (st.inspectSortCol === col) {
      if (st.inspectSortAsc) {
        st.inspectSortAsc = false;
      } else {
        st.inspectSortCol = null;
        st.inspectSortAsc = true;
      }
    } else {
      st.inspectSortCol = col;
      st.inspectSortAsc = true;
    }
    render();
  } else if (a === "inspectrow") {
    openOrUpdateRowDrawer(+d.row);
  } else if (a === "closerow") {
    closeRowDrawer();
  } else if (a === "rowprev") {
    if (st.inspectRow !== null && st.inspectRow > 0) {
      openOrUpdateRowDrawer(st.inspectRow - 1);
    }
  } else if (a === "rownext") {
    const v = D();
    if (st.inspectRow !== null && v && st.inspectRow < v.ds.rows.length - 1) {
      openOrUpdateRowDrawer(st.inspectRow + 1);
    }
  } else if (a === "resetinspectfilter") {
    st.inspectFilterCol = "";
    st.inspectFilterMode = "all";
    st.inspectSearch = "";
    st.inspectPage = 1;
    render();
  } else if (a === "copyrecord") {
    const v = D();
    if (st.inspectRow !== null && v) {
      const row = v.ds.rows[st.inspectRow];
      const record = {};
      v.ds.cols.forEach((col, idx) => {
        record[col] = row[idx];
      });
      navigator.clipboard.writeText(JSON.stringify(record, null, 2)).then(() => {
        toast("Record copied to clipboard as JSON.");
      });
    }
  } else if (a === "page") {
    const v = D();
    if (!v) return;
    const total = v.ds.rows.length;
    const maxPage = Math.max(1, Math.ceil(total / st.inspectPageSize));
    if (d.p === "first") st.inspectPage = 1;
    else if (d.p === "prev") st.inspectPage = Math.max(1, st.inspectPage - 1);
    else if (d.p === "next") st.inspectPage = Math.min(maxPage, st.inspectPage + 1);
    else if (d.p === "last") st.inspectPage = maxPage;
    render();
  } else if (a === "clearsearch") {
    st.inspectSearch = "";
    st.inspectPage = 1;
    render();
  } else if (a === "clearcolsearch") {
    st.q = "";
    render();
  } else if (a === "sendchat") {
    sendChatQuery();
  } else if (a === "promptstarter") {
    sendChatQuery(d.prompt);
  } else if (a === "clearchat") {
    AI.messages = [];
    renderAI(D(), st.AL);
    toast("Chat conversation cleared.");
  } else if (a === "run") {
    run(d.a, JSON.parse(d.p || "{}"));
  } else if (a === "show") {
    const x = st.AL[+d.i];
    st.fl = { title: x.title, pred: x.pred };
    st.activeTab = "inspect";
    st.inspectPage = 1;
    render();
  } else if (a === "unfl") {
    st.fl = null;
    render();
  } else if (a === "sel") {
    st.sel = d.c;
    render();
  } else if (a === "unsel") {
    st.sel = null;
    render();
  } else if (a === "jump") {
    st.cur = +d.id;
    st.res = null;
    st.fl = null;
    st.inspectRow = null;
    render();
  } else if (a === "mode") {
    st.mode = d.m;
    if (d.m === "explore") st.target = "";
    render();
  } else if (a === "dlcsv") {
    const v = D();
    if (!v) return;
    dl(
      st.file.replace(/\.\w+$/, "") + "_cleaned.csv",
      [
        v.ds.cols.map(cell).join(","),
        ...v.ds.rows.map((r) => r.map(cell).join(",")),
      ].join("\n"),
      "text/csv",
    );
    toast("Cleaned dataset downloaded as CSV.");
  } else if (a === "dlpy") {
    dl("clean_dataset.py", script(), "text/x-python");
    toast("Reproducible pandas script downloaded.");
  } else if (a === "ask") {
    sendChatQuery();
  } else if (a === "genchart") {
    generateChart();
  } else if (a === "dlchart") {
    downloadChartPNG();
  } else if (
    a === "clear" &&
    (await ask("Clear the active dataset and version history?"))
  ) {
    st.V = [];
    st.cur = null;
    st.mode = "explore";
    st.target = "";
    st.sel = null;
    st.res = null;
    st.fl = null;
    st.cmp = "";
    st.activeTab = "inspect";
    st.inspectRow = null;
    AI.messages = [];
    chartState.img = null;
    chartState.generatedCode = "";
    ops.open = false;
    ops.rules = [];
    ops.matchedIndices = null;
    ops.previewCount = 0;
    render();
  } else if (a === "opstoggle") {
    ops.open = !ops.open;
    if (ops.open && !ops.rules.length) {
      const v = D();
      if (v && v.ds.cols.length) {
        ops.rules.push({ col: v.ds.cols[0], op: "eq", val: "" });
      }
    }
    computeMatches();
    render();
  } else if (a === "opsclose") {
    ops.open = false;
    ops.rules = [];
    ops.matchedIndices = null;
    ops.previewCount = 0;
    render();
  } else if (a === "opsaddrule") {
    const v = D();
    if (v && v.ds.cols.length) {
      ops.rules.push({ col: v.ds.cols[0], op: "eq", val: "" });
      computeMatches();
      render();
    }
  } else if (a === "opsremoverule") {
    ops.rules.splice(+d.idx, 1);
    computeMatches();
    render();
  } else if (a === "opslogic") {
    ops.logic = d.v;
    computeMatches();
    render();
  } else if (a === "opsdelete") {
    if (ops.previewCount > 0 && await ask(`Delete ${ops.previewCount.toLocaleString()} matching rows? This creates a new version.`)) {
      opsDeleteMatched();
    }
  } else if (a === "opskeep") {
    const v = D();
    const removeCount = v ? v.ds.rows.length - ops.previewCount : 0;
    if (ops.previewCount > 0 && await ask(`Keep ${ops.previewCount.toLocaleString()} matching rows and remove ${removeCount.toLocaleString()} others?`)) {
      opsKeepMatched();
    }
  } else if (a === "opsreplace") {
    const form = $("#opsReplaceForm");
    if (form) form.hidden = !form.hidden;
    const snForm = $("#opsSetNullForm");
    if (snForm) snForm.hidden = true;
  } else if (a === "opssetnull") {
    const form = $("#opsSetNullForm");
    if (form) form.hidden = !form.hidden;
    const rpForm = $("#opsReplaceForm");
    if (rpForm) rpForm.hidden = true;
  } else if (a === "opsconfirmreplace") {
    const col = $("#opsReplaceCol");
    const val = $("#opsReplaceVal");
    if (col && val) opsReplaceInMatched(col.value, val.value);
  } else if (a === "opscancelreplace") {
    const form = $("#opsReplaceForm");
    if (form) form.hidden = true;
  } else if (a === "opsconfirmsetnull") {
    const col = $("#opsSetNullCol");
    if (col) opsSetNullInMatched(col.value);
  } else if (a === "opscancelsetnull") {
    const form = $("#opsSetNullForm");
    if (form) form.hidden = true;
  }
});

/* ── 120Hz Snappy Input Delegation (requestAnimationFrame debounced) ── */
let searchRaf = null;
document.addEventListener("input", (e) => {
  if (e.target.id === "inspectSearchInput") {
    cancelAnimationFrame(searchRaf);
    searchRaf = requestAnimationFrame(() => {
      st.inspectSearch = e.target.value;
      st.inspectPage = 1;
      const v = D();
      if (v) {
        const tableContainer = $(".tw");
        if (tableContainer) {
          /* Targeted update for 120Hz feel */
          const content = $("#tabContent");
          if (content && st.activeTab === "inspect") {
            content.innerHTML = `<div class="card"><div class="card-header"><h2 style="margin:0">Full Dataset Inspection</h2></div>${renderInspectionTable(v)}</div>`;
            const inp = $("#inspectSearchInput");
            if (inp) {
              inp.focus();
              inp.setSelectionRange(inp.value.length, inp.value.length);
            }
          }
        }
      }
    });
  } else if (e.target.id === "colSearchInput") {
    st.q = e.target.value;
    const v = D();
    if (v) {
      const tbody = $("#colsTbody");
      if (tbody) {
        const qq = (st.q || "").toLowerCase();
        const cs = v.p.cols.filter((c) => c.name.toLowerCase().includes(qq));
        tbody.innerHTML = cs
          .map(
            (c) =>
              `<tr>
                <td><b>${esc(c.name)}</b></td>
                <td><span class="badge ${c.type}">${c.type}</span></td>
                <td class="mono sm2">${c.u.toLocaleString()}</td>
                <td>
                  <span class="mono sm2">${c.mp.toFixed(1)}%</span>
                  <div class="bar"><i style="width:${c.mp}%"></i></div>
                </td>
                <td class="mono sm2">${c.s && c.s.skew !== null ? c.s.skew.toFixed(2) : "—"}</td>
                <td>
                  <button class="btn sm" data-act="sel" data-c="${esc(c.name)}"
                          aria-label="Inspect ${esc(c.name)}">
                    Details
                  </button>
                </td>
              </tr>`,
          )
          .join("");
      }
    }
  } else if (e.target.classList.contains("ops-rule-val")) {
    const idx = +e.target.dataset.idx;
    if (ops.rules[idx]) {
      ops.rules[idx].val = e.target.value;
      cancelAnimationFrame(searchRaf);
      searchRaf = requestAnimationFrame(() => {
        computeMatches();
        /* Update match bar in-place without full re-render */
        const matchBar = document.querySelector(".ops-match-bar");
        const v = D();
        if (matchBar && v) {
          matchBar.innerHTML = `<span class="ops-match-count">${ops.previewCount.toLocaleString()} of ${v.ds.rows.length.toLocaleString()} rows match</span>`;
        }
        /* Update highlighted rows */
        const content = $("#tabContent");
        if (content && st.activeTab === "inspect") {
          content.innerHTML = `<div class="card"><div class="card-header"><h2 style="margin:0">Full Dataset Inspection</h2></div>${renderInspectionTable(v)}</div>`;
          /* Restore focus on the value input */
          const inp = document.querySelector(`.ops-rule-val[data-idx="${idx}"]`);
          if (inp) {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
          }
        }
      });
    }
  }
});
/* ── Ops Rule Input Delegation ───────────────────────────────── */
document.addEventListener("change", (e) => {
  if (e.target.classList.contains("ops-rule-col")) {
    const idx = +e.target.dataset.idx;
    if (ops.rules[idx]) {
      ops.rules[idx].col = e.target.value;
      /* Reset operator based on column type */
      const v = D();
      if (v) {
        const colInfo = by(v.p, e.target.value) || {};
        const isNum = colInfo.num || colInfo.type === "numeric" || colInfo.type === "id";
        const validOps = isNum ? OPS_OPERATORS.numeric : OPS_OPERATORS.text;
        if (!validOps.find((o) => o.key === ops.rules[idx].op)) {
          ops.rules[idx].op = validOps[0].key;
        }
      }
      computeMatches();
      render();
    }
  } else if (e.target.classList.contains("ops-rule-op")) {
    const idx = +e.target.dataset.idx;
    if (ops.rules[idx]) {
      ops.rules[idx].op = e.target.value;
      computeMatches();
      render();
    }
  }
});

/* ── Change Listeners ────────────────────────────────────────── */
document.addEventListener("change", (e) => {
  if (e.target.id === "inspectPageSizeSelect") {
    st.inspectPageSize = parseInt(e.target.value, 10) || 25;
    st.inspectPage = 1;
    render();
  } else if (e.target.id === "inspectFilterCol") {
    st.inspectFilterCol = e.target.value;
    st.inspectPage = 1;
    render();
  } else if (e.target.id === "inspectFilterMode") {
    st.inspectFilterMode = e.target.value;
    st.inspectPage = 1;
    render();
  } else if (e.target.id === "tsel") {
    st.target = e.target.value;
    st.res = null;
    render();
  } else if (e.target.id === "cmp") {
    st.cmp = e.target.value;
    const v = D();
    if (v) renderSidebar(v, v.p, st.AL, st.mode === "ml");
  } else if (e.target.id === "fi") {
    if (e.target.files && e.target.files[0]) {
      openFile(e.target.files[0]);
      e.target.value = "";
    }
  }
});

/* ── 120Hz Smooth Drawer Controller ──────────────────────────── */
function closeRowDrawer() {
  const panel = $(".drawer-panel");
  const backdrop = $(".drawer-backdrop");
  if (panel && backdrop) {
    panel.style.transition = "transform 150ms cubic-bezier(0.16, 1, 0.3, 1)";
    backdrop.style.transition = "opacity 150ms cubic-bezier(0.16, 1, 0.3, 1)";
    panel.style.transform = "translate3d(100%, 0, 0)";
    backdrop.style.opacity = "0";
    setTimeout(() => {
      st.inspectRow = null;
      document.body.classList.remove("drawer-open");
      const dc = $("#drawerContainer");
      if (dc) dc.innerHTML = "";
    }, 150);
  } else {
    st.inspectRow = null;
    document.body.classList.remove("drawer-open");
    const dc = $("#drawerContainer");
    if (dc) dc.innerHTML = "";
  }
}

/* ── Drag & Drop Handlers ────────────────────────────────────── */
["dragenter", "dragover"].forEach((t) =>
  addEventListener(t, (e) => {
    e.preventDefault();
    document.body.classList.add("over");
  }),
);

["dragleave", "drop"].forEach((t) =>
  addEventListener(t, (e) => {
    e.preventDefault();
    document.body.classList.remove("over");
  }),
);

addEventListener("drop", (e) =>
  openFile(e.dataTransfer && e.dataTransfer.files[0]),
);

/* ── Keyboard Shortcuts (Escape to close drawer, / to focus search) ── */
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (st.inspectRow !== null) {
      closeRowDrawer();
    }
  } else if (e.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) {
    e.preventDefault();
    if (st.activeTab !== "inspect") {
      st.activeTab = "inspect";
      render();
    }
    const inp = $("#inspectSearchInput");
    if (inp) {
      inp.focus();
      inp.select();
    }
  } else if (e.key === "Enter" && !e.shiftKey && e.target && e.target.id === "chatInput") {
    e.preventDefault();
    sendChatQuery();
  }
});

/* ── Initialization ──────────────────────────────────────────── */
fetch("/api/status")
  .then((r) => (r.ok ? r.json() : null))
  .then((j) => {
    if (j) {
      AI.has = true;
      AI.on = !!j.groq;
    }
  })
  .catch(() => {});

initChartListeners();

const brandTitle = $("#brandTitle");
if (brandTitle) brandTitle.textContent = CFG.brand;
const brandBadge = $("#brandBadge");
if (brandBadge) {
  if (CFG.edition) brandBadge.textContent = CFG.edition;
  else brandBadge.remove();
}
const tag = $("#tag");
if (tag) tag.textContent = CFG.tagline;
const foot = $("#foot");
if (foot) {
  if (CFG.foot) foot.textContent = CFG.foot;
  else foot.remove();
}

render();
