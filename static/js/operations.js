/* ═══════════════════════════════════════════════════════════════
   operations.js — Data Operations Query Builder & Executor
   Conditional row filtering with bulk actions (delete, keep, replace, etc.)
   Integrates with the version tree system for undo/redo.
   ═══════════════════════════════════════════════════════════════ */

/* ── Operation State ────────────────────────────────────────── */
const ops = {
  open: false,           // panel open/closed
  rules: [],             // array of { col, op, val }
  logic: "and",          // "and" | "or"
  matchedIndices: null,   // cached Set of matched row indices
  previewCount: 0,       // cached count
};

const OPS_OPERATORS = {
  numeric: [
    { key: "eq",  label: "equals" },
    { key: "neq", label: "does not equal" },
    { key: "gt",  label: "greater than" },
    { key: "gte", label: "greater than or equal" },
    { key: "lt",  label: "less than" },
    { key: "lte", label: "less than or equal" },
    { key: "between", label: "between" },
    { key: "isnull",  label: "is missing" },
    { key: "notnull", label: "is not missing" },
  ],
  text: [
    { key: "eq",       label: "equals" },
    { key: "neq",      label: "does not equal" },
    { key: "contains", label: "contains" },
    { key: "ncontains", label: "does not contain" },
    { key: "starts",   label: "starts with" },
    { key: "ends",     label: "ends with" },
    { key: "isnull",   label: "is missing" },
    { key: "notnull",  label: "is not missing" },
  ],
};

/* ── Rule Evaluation ────────────────────────────────────────── */
function evalRule(rule, row, cols) {
  const cIdx = cols.indexOf(rule.col);
  if (cIdx < 0) return false;
  const cellVal = row[cIdx];

  if (rule.op === "isnull")  return cellVal === null;
  if (rule.op === "notnull") return cellVal !== null;
  if (cellVal === null) return false;

  const val = rule.val;

  if (typeof cellVal === "number") {
    const num = parseFloat(val);
    if (isNaN(num) && rule.op !== "between") return false;
    switch (rule.op) {
      case "eq":  return cellVal === num;
      case "neq": return cellVal !== num;
      case "gt":  return cellVal > num;
      case "gte": return cellVal >= num;
      case "lt":  return cellVal < num;
      case "lte": return cellVal <= num;
      case "between": {
        const parts = String(val).split(",").map((s) => parseFloat(s.trim()));
        if (parts.length < 2 || parts.some(isNaN)) return false;
        return cellVal >= parts[0] && cellVal <= parts[1];
      }
      default: return false;
    }
  }

  /* Text comparison (case-insensitive) */
  const s = String(cellVal).toLowerCase();
  const v = String(val).toLowerCase();
  switch (rule.op) {
    case "eq":        return s === v;
    case "neq":       return s !== v;
    case "contains":  return s.includes(v);
    case "ncontains": return !s.includes(v);
    case "starts":    return s.startsWith(v);
    case "ends":      return s.endsWith(v);
    default:          return false;
  }
}

function evalAllRules(row, cols) {
  if (!ops.rules.length) return false;
  if (ops.logic === "and") {
    return ops.rules.every((r) => evalRule(r, row, cols));
  }
  return ops.rules.some((r) => evalRule(r, row, cols));
}

function computeMatches() {
  const v = D();
  if (!v || !ops.rules.length) {
    ops.matchedIndices = new Set();
    ops.previewCount = 0;
    return;
  }
  const matched = new Set();
  v.ds.rows.forEach((row, i) => {
    if (evalAllRules(row, v.ds.cols)) matched.add(i);
  });
  ops.matchedIndices = matched;
  ops.previewCount = matched.size;
}

/* ── Bulk Actions ───────────────────────────────────────────── */
function opsDeleteMatched() {
  const v = D();
  if (!v || !ops.matchedIndices || !ops.matchedIndices.size) return;
  const count = ops.matchedIndices.size;
  const rows = v.ds.rows.filter((_, i) => !ops.matchedIndices.has(i));
  const ds = { ...v.ds, rows };
  const label = `Delete ${count} matching rows`;
  const ruleSummary = opsRuleSummary();
  const py = `# ${ruleSummary}\n` +
    `_mask = ${opsBuildPandasMask()}\n` +
    `df = df[~_mask].reset_index(drop=True)`;
  addV(ds, label, py, v.id);
  st.fl = null;
  st.res = { msg: `Deleted ${count.toLocaleString()} rows matching the condition.`, from: v.id, to: st.cur };
  ops.rules = [];
  ops.matchedIndices = null;
  ops.previewCount = 0;
  render();
}

function opsKeepMatched() {
  const v = D();
  if (!v || !ops.matchedIndices || !ops.matchedIndices.size) return;
  const count = ops.matchedIndices.size;
  const rows = v.ds.rows.filter((_, i) => ops.matchedIndices.has(i));
  const ds = { ...v.ds, rows };
  const label = `Keep ${count} matching rows`;
  const py = `# ${opsRuleSummary()}\n` +
    `_mask = ${opsBuildPandasMask()}\n` +
    `df = df[_mask].reset_index(drop=True)`;
  addV(ds, label, py, v.id);
  st.fl = null;
  st.res = { msg: `Kept ${count.toLocaleString()} rows, removed ${(v.ds.rows.length - count).toLocaleString()}.`, from: v.id, to: st.cur };
  ops.rules = [];
  ops.matchedIndices = null;
  ops.previewCount = 0;
  render();
}

function opsReplaceInMatched(targetCol, newValue) {
  const v = D();
  if (!v || !ops.matchedIndices || !ops.matchedIndices.size) return;
  const cIdx = v.ds.cols.indexOf(targetCol);
  if (cIdx < 0) { toast("Column not found.", 1); return; }
  const count = ops.matchedIndices.size;

  /* Determine parsed value */
  let parsed = newValue;
  if (newValue === "" || newValue.toLowerCase() === "null") {
    parsed = null;
  } else if (!isNaN(Number(newValue)) && newValue.trim() !== "") {
    parsed = Number(newValue);
  }

  const rows = v.ds.rows.map((r, i) => {
    if (!ops.matchedIndices.has(i)) return r;
    const n = r.slice();
    n[cIdx] = parsed;
    return n;
  });
  const ds = { ...v.ds, rows };
  const label = `Set ${targetCol} = ${parsed === null ? "null" : parsed} for ${count} rows`;
  const pyVal = parsed === null ? "np.nan" : (typeof parsed === "number" ? String(parsed) : `"${parsed}"`);
  const py = `# ${opsRuleSummary()}\n` +
    `_mask = ${opsBuildPandasMask()}\n` +
    `df.loc[_mask, ${q(targetCol)}] = ${pyVal}`;
  addV(ds, label, py, v.id);
  st.fl = null;
  st.res = { msg: `Set ${targetCol} to ${parsed === null ? "null" : parsed} in ${count.toLocaleString()} matching rows.`, from: v.id, to: st.cur };
  ops.rules = [];
  ops.matchedIndices = null;
  ops.previewCount = 0;
  render();
}

function opsSetNullInMatched(targetCol) {
  opsReplaceInMatched(targetCol, "null");
}

/* ── Python Mask Builder ────────────────────────────────────── */
function opsBuildPandasMask() {
  const parts = ops.rules.map((r) => {
    const col = `df[${q(r.col)}]`;
    switch (r.op) {
      case "eq":        return `(${col} == ${opsQuotePy(r.val)})`;
      case "neq":       return `(${col} != ${opsQuotePy(r.val)})`;
      case "gt":        return `(${col} > ${opsQuotePy(r.val)})`;
      case "gte":       return `(${col} >= ${opsQuotePy(r.val)})`;
      case "lt":        return `(${col} < ${opsQuotePy(r.val)})`;
      case "lte":       return `(${col} <= ${opsQuotePy(r.val)})`;
      case "contains":  return `(${col}.astype(str).str.contains(${q(r.val)}, case=False, na=False))`;
      case "ncontains": return `(~${col}.astype(str).str.contains(${q(r.val)}, case=False, na=False))`;
      case "starts":    return `(${col}.astype(str).str.startswith(${q(r.val)}, na=False))`;
      case "ends":      return `(${col}.astype(str).str.endswith(${q(r.val)}, na=False))`;
      case "isnull":    return `(${col}.isna())`;
      case "notnull":   return `(${col}.notna())`;
      case "between": {
        const parts = String(r.val).split(",").map((s) => s.trim());
        return `(${col}.between(${parts[0]}, ${parts[1]}))`;
      }
      default: return "True";
    }
  });
  const joiner = ops.logic === "and" ? " & " : " | ";
  return parts.join(joiner);
}

function opsQuotePy(val) {
  const n = Number(val);
  if (!isNaN(n) && String(val).trim() !== "") return String(n);
  return `"${val}"`;
}

function opsRuleSummary() {
  return ops.rules
    .map((r) => `${r.col} ${r.op} ${r.val || ""}`.trim())
    .join(ops.logic === "and" ? " AND " : " OR ");
}

/* ── UI Rendering ───────────────────────────────────────────── */
function renderOpsPanel(v) {
  if (!ops.open || !v) return "";

  const cols = v.ds.cols;
  const p = v.p;

  const rulesHtml = ops.rules.length
    ? ops.rules.map((rule, idx) => {
        const colInfo = by(p, rule.col) || { type: "unknown" };
        const isNumeric = colInfo.num || colInfo.type === "numeric" || colInfo.type === "id";
        const operators = isNumeric ? OPS_OPERATORS.numeric : OPS_OPERATORS.text;
        const needsValue = !["isnull", "notnull"].includes(rule.op);
        const valuePlaceholder = rule.op === "between" ? "min, max" : "Value...";

        return `
          <div class="ops-rule" data-rule-idx="${idx}">
            ${idx > 0 ? `<span class="ops-logic-badge">${ops.logic.toUpperCase()}</span>` : '<span class="ops-logic-badge ops-where-badge">WHERE</span>'}
            <select class="ops-rule-col" data-idx="${idx}">
              ${cols.map((c) => `<option value="${esc(c)}"${rule.col === c ? " selected" : ""}>${esc(c)}</option>`).join("")}
            </select>
            <select class="ops-rule-op" data-idx="${idx}">
              ${operators.map((o) => `<option value="${o.key}"${rule.op === o.key ? " selected" : ""}>${o.label}</option>`).join("")}
            </select>
            ${needsValue
              ? `<input type="text" class="ops-rule-val" data-idx="${idx}" placeholder="${valuePlaceholder}" value="${esc(rule.val)}">`
              : ""}
            <button class="ops-rule-remove" data-act="opsremoverule" data-idx="${idx}" title="Remove this condition">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
          </div>`;
      }).join("")
    : `<div class="ops-empty-state">No conditions defined yet. Add a condition to start filtering rows.</div>`;

  const matchText = ops.rules.length && ops.matchedIndices
    ? `<span class="ops-match-count">${ops.previewCount.toLocaleString()} of ${v.ds.rows.length.toLocaleString()} rows match</span>`
    : "";

  const hasMatches = ops.previewCount > 0;

  return `
    <div class="ops-panel">
      <div class="ops-panel-header">
        <div class="ops-panel-title-row">
          <h3 class="ops-panel-title">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"></polygon></svg>
            Data Operations
          </h3>
          <button class="btn sm" data-act="opsclose" title="Close operations panel">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            Close
          </button>
        </div>
        <p class="ops-panel-desc">Build conditions to select rows, then apply bulk actions. Every change is versioned and reversible.</p>
      </div>

      <div class="ops-rules-section">
        <div class="ops-rules-header">
          <div class="ops-rules-header-left">
            <span class="ops-rules-label">Conditions</span>
            ${ops.rules.length > 1
              ? `<div class="ops-logic-toggle">
                  <button class="ops-logic-btn ${ops.logic === 'and' ? 'active' : ''}" data-act="opslogic" data-v="and">All match (AND)</button>
                  <button class="ops-logic-btn ${ops.logic === 'or' ? 'active' : ''}" data-act="opslogic" data-v="or">Any match (OR)</button>
                </div>`
              : ""}
          </div>
          <button class="btn sm p" data-act="opsaddrule" title="Add a new condition">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
            Add Condition
          </button>
        </div>

        <div class="ops-rules-list">
          ${rulesHtml}
        </div>

        ${matchText ? `<div class="ops-match-bar">${matchText}</div>` : ""}
      </div>

      ${ops.rules.length
        ? `<div class="ops-actions-section">
            <div class="ops-actions-label">Apply to ${ops.previewCount.toLocaleString()} matching rows:</div>
            <div class="ops-actions-grid">
              <button class="btn sm ops-action-btn danger" data-act="opsdelete" ${!hasMatches ? "disabled" : ""} title="Permanently delete all matching rows">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                Delete Rows
              </button>
              <button class="btn sm ops-action-btn" data-act="opskeep" ${!hasMatches ? "disabled" : ""} title="Keep only matching rows, remove the rest">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg>
                Keep Only
              </button>
              <button class="btn sm ops-action-btn" data-act="opsreplace" ${!hasMatches ? "disabled" : ""} title="Set a column value for all matching rows">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
                Set Value
              </button>
              <button class="btn sm ops-action-btn" data-act="opssetnull" ${!hasMatches ? "disabled" : ""} title="Set a column to null for matching rows">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"></line></svg>
                Set Null
              </button>
            </div>
          </div>

          <div class="ops-replace-form" id="opsReplaceForm" hidden>
            <div class="ops-replace-row">
              <label class="sm2 mut">Target Column:</label>
              <select id="opsReplaceCol">
                ${cols.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("")}
              </select>
            </div>
            <div class="ops-replace-row">
              <label class="sm2 mut">New Value:</label>
              <input type="text" id="opsReplaceVal" placeholder="Enter new value (or 'null')">
            </div>
            <div class="ops-replace-row">
              <button class="btn sm p" data-act="opsconfirmreplace">Apply to ${ops.previewCount.toLocaleString()} rows</button>
              <button class="btn sm" data-act="opscancelreplace">Cancel</button>
            </div>
          </div>

          <div class="ops-setnull-form" id="opsSetNullForm" hidden>
            <div class="ops-replace-row">
              <label class="sm2 mut">Column to set null:</label>
              <select id="opsSetNullCol">
                ${cols.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("")}
              </select>
            </div>
            <div class="ops-replace-row">
              <button class="btn sm p" data-act="opsconfirmsetnull">Set null in ${ops.previewCount.toLocaleString()} rows</button>
              <button class="btn sm" data-act="opscancelsetnull">Cancel</button>
            </div>
          </div>`
        : ""}
    </div>`;
}
