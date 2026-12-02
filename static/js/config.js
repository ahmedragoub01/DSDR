/* ═══════════════════════════════════════════════════════════════
   config.js — Global constants, state, and branding (Zero emojis)
   ═══════════════════════════════════════════════════════════════ */

const CFG = {
  brand: "Dataset Doctor",
  edition: "",
  tagline:
    "Autonomous dataset diagnostics, full record inspection, " +
    "and scientific outcome benchmarks.",
  foot: "",
};

/* Sentinel values that CSV columns might use for "missing" */
const NA = new Set([
  "", "na", "n/a", "nan", "null", "none", "?", "-", "--",
  "-999", "-9999",
]);

/* RegEx Patterns */
const NUM = /^-?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;
const DATE = /^\d{4}-\d{2}-\d{2}/;
const TXTNUM = /^[\$€£]?\s*-?[\d,]+(\.\d+)?\s*%?$/;

/* ── DOM Helpers ─────────────────────────────────────────────── */
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;",
      '"': "&quot;", "'": "&#39;"
    }[c]),
  );
const q = (n) => JSON.stringify(n);

/* ── App State ───────────────────────────────────────────────── */
const st = {
  V: [],                 // versions array
  cur: null,             // active version index
  mode: "explore",       // "explore" or "ml"
  target: "",            // ml target column
  file: "data.csv",      // loaded filename
  fl: null,              // active row filter { title, pred }
  sel: null,             // selected column name for column inspector
  q: "",                 // column search string
  res: null,             // last experiment result
  cmp: "",               // comparison target version ID
  AL: [],                // cached alerts array
  C: [],                 // candidates array

  /* UI / Inspection State */
  activeTab: "inspect",  // "inspect" | "quality" | "charts" | "ml" | "versions" | "ai"
  inspectPage: 1,        // 1-indexed page
  inspectPageSize: 25,   // 25, 50, 100, 250
  inspectSearch: "",     // row search query
  inspectFilterCol: "",  // column to filter, empty for all
  inspectFilterMode: "all", // "all" | "missing" | "complete" | "duplicates"
  inspectSortCol: null,  // column name
  inspectSortAsc: true,  // boolean direction
  inspectRow: null,      // index of row being viewed in drawer modal
};

const D = () => (st.cur !== null && st.V[st.cur] ? st.V[st.cur] : null);

/* ── Toast Notifications ─────────────────────────────────────── */
function toast(m, e) {
  const t = $("#toast");
  if (!t) return;
  t.textContent = m;
  t.className = e ? "e" : "";
  t.hidden = false;
  clearTimeout(toast.h);
  toast.h = setTimeout(() => (t.hidden = true), 4000);
}

/* ── Confirm Dialog ──────────────────────────────────────────── */
const ask = (m) =>
  new Promise((r) => {
    const dm = $("#dm");
    const d = $("#dlg");
    if (!d || !dm) return r(true);
    dm.textContent = m;
    d.onclose = () => r(d.returnValue === "yes");
    d.showModal();
  });
