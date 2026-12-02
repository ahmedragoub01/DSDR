/* ═══════════════════════════════════════════════════════════════
   render.js — Enterprise UI Engine with Full Record Inspector
   Zero emojis, 120Hz smooth targeted updates, pagination, sorting.
   ═══════════════════════════════════════════════════════════════ */

/* ── SVG Histogram for numeric columns ───────────────────────── */
function hist(c) {
  if (c.num && c.n) {
    const v  = c.all.filter((x) => x !== null);
    const mn = c.s.min, mx = c.s.max;
    const B = 14, w = mx - mn || 1;
    const b = new Array(B).fill(0);
    v.forEach((x) => b[Math.min(B - 1, Math.floor(((x - mn) / w) * B))]++);
    const m = Math.max(...b, 1);
    return (
      `<div style="margin:10px 0">` +
      `<svg viewBox="0 0 320 80" role="img" aria-label="Histogram of ${esc(c.name)}" ` +
      `style="width:100%;max-width:480px;background:var(--surface);border:1px solid var(--line);border-radius:var(--r-sm);padding:6px">` +
      b.map((x, i) =>
        `<rect x="${i * 22 + 4}" y="${70 - (x / m) * 62}" ` +
        `width="18" height="${Math.max(2, (x / m) * 62)}" fill="var(--primary)" rx="2">` +
        `<title>Bin ${i+1} (${(mn + (i * w) / B).toFixed(2)}): ${x} items</title></rect>`,
      ).join("") +
      `<text x="4" y="78" font-size="8" fill="var(--mut)" font-family="var(--font-mono)">${mn.toPrecision(3)}</text>` +
      `<text x="316" y="78" font-size="8" text-anchor="end" fill="var(--mut)" font-family="var(--font-mono)">${mx.toPrecision(3)}</text>` +
      `</svg></div>`
    );
  }
  return (c.top || [])
    .map(
      ([k, n]) =>
        `<div class="sm2" style="margin:4px 0">${esc(k)} <span class="mut mono">(${n})</span>` +
        `<div class="bar"><i style="width:${(n / c.n) * 100}%;background:var(--primary)"></i></div></div>`,
    )
    .join("");
}

/* ── Full Data Inspector Table Renderer ──────────────────────── */
function renderInspectionTable(v) {
  const ds = v.ds;
  const cols = ds.cols;
  let rows = ds.rows.map((r, i) => ({ r, i }));

  /* 1. Apply alert filter if active */
  if (st.fl && st.fl.pred) {
    rows = rows.filter(({ r, i }) => st.fl.pred(r, i));
  }

  /* 2. Apply Column / Quality Mode filter */
  if (st.inspectFilterMode === "missing") {
    if (st.inspectFilterCol) {
      const cIdx = cols.indexOf(st.inspectFilterCol);
      if (cIdx >= 0) rows = rows.filter(({ r }) => r[cIdx] === null);
    } else {
      rows = rows.filter(({ r }) => r.some((cell) => cell === null));
    }
  } else if (st.inspectFilterMode === "complete") {
    if (st.inspectFilterCol) {
      const cIdx = cols.indexOf(st.inspectFilterCol);
      if (cIdx >= 0) rows = rows.filter(({ r }) => r[cIdx] !== null);
    } else {
      rows = rows.filter(({ r }) => r.every((cell) => cell !== null));
    }
  } else if (st.inspectFilterMode === "duplicates" && v.p && v.p.dup) {
    rows = rows.filter(({ i }) => v.p.dup.has(i));
  }

  /* 3. Apply search filter across specified column or all cells */
  const sq = (st.inspectSearch || "").trim().toLowerCase();
  if (sq) {
    if (st.inspectFilterCol) {
      const cIdx = cols.indexOf(st.inspectFilterCol);
      if (cIdx >= 0) {
        rows = rows.filter(({ r }) => {
          const cell = r[cIdx];
          return cell !== null && String(cell).toLowerCase().includes(sq);
        });
      }
    } else {
      rows = rows.filter(({ r }) =>
        r.some((cell) => cell !== null && String(cell).toLowerCase().includes(sq)),
      );
    }
  }

  /* 4. Apply sorting if column selected */
  if (st.inspectSortCol) {
    const colIdx = cols.indexOf(st.inspectSortCol);
    if (colIdx >= 0) {
      const asc = st.inspectSortAsc ? 1 : -1;
      rows.sort((a, b) => {
        const va = a.r[colIdx];
        const vb = b.r[colIdx];
        if (va === null && vb === null) return 0;
        if (va === null) return 1;
        if (vb === null) return -1;
        if (typeof va === "number" && typeof vb === "number") {
          return (va - vb) * asc;
        }
        return String(va).localeCompare(String(vb)) * asc;
      });
    }
  }

  const totalFiltered = rows.length;
  const pageSize = st.inspectPageSize;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));

  /* Ensure page in bounds */
  if (st.inspectPage > totalPages) st.inspectPage = totalPages;
  if (st.inspectPage < 1) st.inspectPage = 1;

  const startIdx = (st.inspectPage - 1) * pageSize;
  const pageRows = rows.slice(startIdx, startIdx + pageSize);

  /* Headers with sort indicators */
  const ths = [
    '<th class="td-idx">#</th>',
    ...cols.map((col) => {
      const isSorted = st.inspectSortCol === col;
      const sortClass = isSorted ? (st.inspectSortAsc ? "sorted-asc" : "sorted-desc") : "";
      const arrow = isSorted ? (st.inspectSortAsc ? "▲" : "▼") : "↕";
      return `<th class="th-sort ${sortClass}" data-act="sortcol" data-c="${esc(col)}">
                ${esc(col)} <span class="sort-arrow">${arrow}</span>
              </th>`;
    }),
    '<th class="td-action">Action</th>',
  ].join("");

  /* Check for ops matched rows */
  const opsActive = typeof ops !== 'undefined' && ops.open && ops.matchedIndices && ops.matchedIndices.size > 0;

  /* Body rows */
  const trs = pageRows.length
    ? pageRows
        .map(({ r, i }) => {
          const isFlagged = st.fl && st.fl.pred && st.fl.pred(r, i);
          const isOpsMatch = opsActive && ops.matchedIndices.has(i);
          const rowClass = [isFlagged ? 'hl' : '', isOpsMatch ? 'ops-matched-row' : ''].filter(Boolean).join(' ');
          const tds = [
            `<td class="td-idx">${i + 1}</td>`,
            ...r.map((x) => {
              if (x === null) {
                return '<td><span class="null-pill">null</span></td>';
              }
              const isNum = typeof x === "number";
              const formatted = isNum ? +x.toPrecision(6) : esc(x);
              return `<td class="${isNum ? "td-num" : ""}">${formatted}</td>`;
            }),
            `<td class="td-action">
               <button class="btn sm icon-hover-scale" data-act="inspectrow" data-row="${i}" title="Inspect row ${i + 1}">
                 <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                 Inspect
               </button>
             </td>`,
          ].join("");
          return `<tr class="${rowClass}">${tds}</tr>`;
        })
        .join("")
    : `<tr><td colspan="${cols.length + 2}" style="text-align:center;padding:24px" class="mut">No matching records found.</td></tr>`;

  /* Filter banner if active */
  const banner = st.fl
    ? `<div class="inspect-filter-banner">
         <span><b>Filtered View:</b> ${esc(st.fl.title)} (${totalFiltered.toLocaleString()} records match)</span>
         <button class="btn sm" data-act="unfl">Clear Filter</button>
       </div>`
    : "";

  const hasCustomFilter = st.inspectFilterCol || st.inspectFilterMode !== "all" || st.inspectSearch;

  /* Render the ops panel if open */
  const opsPanelHtml = typeof renderOpsPanel === 'function' ? renderOpsPanel(v) : '';

  return `
    ${banner}
    <div class="inspect-toolbar">
      <div class="inspect-toolbar-filters">
        <!-- Search Bar with Column Scope -->
        <div class="search-bar-container" style="max-width:260px;flex:1">
          <svg class="search-icon icon-hover-scale" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="11" cy="11" r="8"></circle>
            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
          </svg>
          <input type="search" id="inspectSearchInput" class="search-input-field"
                 placeholder="${st.inspectFilterCol ? `Search in ${esc(st.inspectFilterCol)}…` : 'Search all fields…'}"
                 value="${esc(st.inspectSearch)}">
          ${st.inspectSearch
            ? '<button class="search-clear-btn" data-act="clearsearch" title="Clear search">&times;</button>'
            : '<span class="search-kbd-hint">/</span>'}
        </div>

        <!-- Filter By Column -->
        <div class="inspect-filter-group">
          <label class="sm2 mut" for="inspectFilterCol">Column:</label>
          <select id="inspectFilterCol">
            <option value="">All Columns</option>
            ${cols.map((c) => `<option value="${esc(c)}"${st.inspectFilterCol === c ? " selected" : ""}>${esc(c)}</option>`).join("")}
          </select>
        </div>

        <!-- Filter Mode / Condition -->
        <div class="inspect-filter-group">
          <label class="sm2 mut" for="inspectFilterMode">Show:</label>
          <select id="inspectFilterMode">
            <option value="all"${st.inspectFilterMode === "all" ? " selected" : ""}>All Records</option>
            <option value="missing"${st.inspectFilterMode === "missing" ? " selected" : ""}>Missing / Nulls Only</option>
            <option value="complete"${st.inspectFilterMode === "complete" ? " selected" : ""}>Complete Records Only</option>
            <option value="duplicates"${st.inspectFilterMode === "duplicates" ? " selected" : ""}>Duplicate Records Only</option>
          </select>
        </div>

        ${
          hasCustomFilter
            ? `<button class="btn sm secondary-action icon-hover-scale" data-act="resetinspectfilter" title="Reset all search &amp; filters">
                 <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path><polyline points="3 3 3 8 8 8"></polyline></svg>
                 Reset Filters
               </button>`
            : ""
        }
      </div>

      <div style="display:flex;align-items:center;gap:12px;flex-shrink:0">
        <button class="btn sm ${typeof ops !== 'undefined' && ops.open ? 'p' : ''}" data-act="opstoggle" title="Open data operations panel">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"></polygon></svg>
          Operations
        </button>
        <label class="sm2 mut" style="display:flex;align-items:center;gap:6px">
          Rows:
          <select id="inspectPageSizeSelect">
            <option value="25"${pageSize === 25 ? " selected" : ""}>25</option>
            <option value="50"${pageSize === 50 ? " selected" : ""}>50</option>
            <option value="100"${pageSize === 100 ? " selected" : ""}>100</option>
            <option value="250"${pageSize === 250 ? " selected" : ""}>250</option>
          </select>
        </label>
        <span class="sm2 mut">
          Showing <b>${totalFiltered ? startIdx + 1 : 0}–${Math.min(startIdx + pageSize, totalFiltered)}</b> of <b>${totalFiltered.toLocaleString()}</b>
        </span>
      </div>
    </div>

    ${opsPanelHtml}

    <div class="tw">
      <table>
        <thead><tr>${ths}</tr></thead>
        <tbody>${trs}</tbody>
      </table>
    </div>

    <div class="pagination-bar">
      <div>Page <b>${st.inspectPage}</b> of <b>${totalPages}</b></div>
      <div class="pagination-controls">
        <button class="btn sm" data-act="page" data-p="first" ${st.inspectPage <= 1 ? "disabled" : ""}>&laquo;</button>
        <button class="btn sm" data-act="page" data-p="prev" ${st.inspectPage <= 1 ? "disabled" : ""}>Previous</button>
        <button class="btn sm" data-act="page" data-p="next" ${st.inspectPage >= totalPages ? "disabled" : ""}>Next</button>
        <button class="btn sm" data-act="page" data-p="last" ${st.inspectPage >= totalPages ? "disabled" : ""}>&raquo;</button>
      </div>
    </div>`;
}

/* ── Row Inspector Drawer Modal Renderer ─────────────────────── */
/* ── Row Inspector Drawer Modal Renderer (120Hz In-Place Performance) ─── */
function renderRecordsHtml(r, cols, p) {
  return cols
    .map((name, j) => {
      const colInfo = by(p, name) || { type: "unknown" };
      const val = r[j];
      const valFormatted =
        val === null
          ? '<span class="null-pill">null</span>'
          : typeof val === "number"
            ? `<span class="td-num">${val}</span>`
            : esc(val);

      return `
        <div class="record-row">
          <div class="record-key">
            <div>${esc(name)}</div>
            <span class="badge ${colInfo.type}" style="font-size:9px">${colInfo.type}</span>
          </div>
          <div class="record-val">${valFormatted}</div>
        </div>`;
    })
    .join("");
}

function renderRowDrawer(v) {
  if (st.inspectRow === null || !v) return "";
  const r = v.ds.rows[st.inspectRow];
  if (!r) return "";

  const cols = v.ds.cols;
  const p = v.p;
  const recordsHtml = renderRecordsHtml(r, cols, p);

  return `
    <div class="drawer-backdrop" id="drawerBackdrop" data-act="closerow">
      <div class="drawer-panel" onclick="event.stopPropagation()" role="dialog" aria-label="Row Record Inspector">
        <div class="drawer-header">
          <div>
            <h3 class="drawer-header-title">Record Inspector</h3>
            <span class="sm2 mut" id="drawerRowIdx">Row Index #${st.inspectRow + 1} of ${v.ds.rows.length.toLocaleString()}</span>
          </div>
          <div class="drawer-header-actions">
            <button class="btn sm" id="btnRowPrev" data-act="rowprev" ${st.inspectRow <= 0 ? "disabled" : ""}>&larr; Prev</button>
            <button class="btn sm" id="btnRowNext" data-act="rownext" ${st.inspectRow >= v.ds.rows.length - 1 ? "disabled" : ""}>Next &rarr;</button>
            <button class="btn sm" data-act="closerow">Close</button>
          </div>
        </div>
        <div class="drawer-body">
          <div style="margin-bottom:12px;display:flex;justify-content:space-between;align-items:center">
            <span class="sm2 mut" id="drawerColCount">${cols.length} Columns in this Record</span>
            <button class="btn sm" data-act="copyrecord">Copy JSON</button>
          </div>
          <div id="drawerBodyRecords" class="drawer-records-container">
            ${recordsHtml}
          </div>
        </div>
      </div>
    </div>`;
}

function updateRowDrawerContent(v) {
  if (st.inspectRow === null || !v) return;
  const rowIdxEl = $("#drawerRowIdx");
  if (rowIdxEl) {
    rowIdxEl.textContent = `Row Index #${st.inspectRow + 1} of ${v.ds.rows.length.toLocaleString()}`;
  }
  const prevBtn = $("#btnRowPrev");
  if (prevBtn) prevBtn.disabled = st.inspectRow <= 0;
  const nextBtn = $("#btnRowNext");
  if (nextBtn) nextBtn.disabled = st.inspectRow >= v.ds.rows.length - 1;

  const recordsContainer = $("#drawerBodyRecords");
  if (recordsContainer) {
    const r = v.ds.rows[st.inspectRow];
    if (r) {
      recordsContainer.innerHTML = renderRecordsHtml(r, v.ds.cols, v.p);
      recordsContainer.classList.remove("record-swap-anim");
      void recordsContainer.offsetWidth;
      recordsContainer.classList.add("record-swap-anim");
    }
  }
}

function openOrUpdateRowDrawer(rowIndex) {
  const v = D();
  if (!v || rowIndex === null || rowIndex < 0 || rowIndex >= v.ds.rows.length) return;
  st.inspectRow = rowIndex;

  const backdrop = $("#drawerBackdrop");
  const panel = $(".drawer-panel");

  if (backdrop && panel) {
    updateRowDrawerContent(v);
  } else {
    const dc = $("#drawerContainer");
    if (dc) {
      dc.innerHTML = renderRowDrawer(v);
      document.body.classList.add("drawer-open");
    }
  }
}

/* ── Columns Tab Renderer ────────────────────────────────────── */
function renderColumnsTab(p) {
  const qq = (st.q || "").toLowerCase();
  const cs = p.cols.filter((c) => c.name.toLowerCase().includes(qq));

  const tableRows = cs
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

  const sc = st.sel && by(p, st.sel);
  const detailPanel = sc
    ? `<div class="card" style="margin-top:16px;border-color:var(--primary)">
        <div class="card-header">
          <h3 style="margin:0">${esc(sc.name)} <span class="badge ${sc.type}">${sc.type}</span></h3>
          <button class="btn sm" data-act="unsel">Close Details</button>
        </div>
        ${
          sc.s
            ? `<p class="sm2 mut mono">
                 min: ${+sc.s.min.toPrecision(4)} &middot;
                 median: ${+sc.s.median.toPrecision(4)} &middot;
                 mean: ${+sc.s.mean.toPrecision(4)} &middot;
                 max: ${+sc.s.max.toPrecision(4)} &middot;
                 std: ${+sc.s.std.toPrecision(4)} &middot;
                 IQR outliers: ${sc.out}
               </p>`
            : `<p class="sm2 mut">${sc.n.toLocaleString()} non-null values &middot; ${sc.u.toLocaleString()} distinct categories</p>`
        }
        ${hist(sc)}
        <div style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap">
          <span class="sm2 mut" style="width:100%">Quick Actions on ${esc(sc.name)}:</span>
          ${[
            ["impute", { how: "median" }, "Impute Median"],
            ["impute", { how: "mean" }, "Impute Mean"],
            ["impute", { how: "mode" }, "Impute Mode"],
            ["dropna", {}, "Drop Missing Rows"],
            ["clip", {}, "Clip IQR Outliers"],
            ["log1p", {}, "Log1p Transform"],
            ["norm", {}, "Trim & Lowercase"],
            ["tonum", {}, "Parse to Number"],
            ["drop", {}, "Drop Column"],
          ]
            .map(
              ([a, x, l]) =>
                `<button class="btn sm" data-act="run" data-a="${a}"
                         data-p="${esc(JSON.stringify({ ...x, col: sc.name }))}">${l}</button>`,
            )
            .join("")}
        </div>
      </div>`
    : "";

  return `
    <div class="card">
      <div class="card-header">
        <h2 style="margin:0">Columns &amp; Distributions</h2>
        <div class="search-bar-container" style="max-width:280px">
          <svg class="search-icon icon-hover-scale" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="11" cy="11" r="8"></circle>
            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
          </svg>
          <input type="search" id="colSearchInput" class="search-input-field" placeholder="Search column names…" value="${esc(st.q)}">
          ${st.q ? '<button class="search-clear-btn" data-act="clearcolsearch" title="Clear search">&times;</button>' : ""}
        </div>
      </div>
      <div class="tw">
        <table>
          <thead>
            <tr>
              <th>Column Name</th>
              <th>Detected Type</th>
              <th>Unique Values</th>
              <th>Missing Cells</th>
              <th>Skewness</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody id="colsTbody">${tableRows}</tbody>
        </table>
      </div>
      ${detailPanel}
    </div>`;
}

/* ── Quality & Remediation Tab Renderer (No Generic Borders) ─── */
function renderQualityTab(AL) {
  const alHtml = AL.length
    ? AL.map((a, i) => {
        let statusIcon = "";
        let statusText = "Observation";
        if (a.sev === "bad") {
          statusText = "Critical";
          statusIcon = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`;
        } else if (a.sev === "warn") {
          statusText = "Attention";
          statusIcon = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
        } else {
          statusText = "Advisory";
          statusIcon = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`;
        }

        return `
          <div class="health-card health-${a.sev}">
            <div class="health-card-status">
              <span class="health-status-tag ${a.sev}">
                ${statusIcon}
                ${statusText}
              </span>
            </div>

            <div class="health-card-body">
              <div class="health-card-title-group">
                ${a.column ? `<span class="health-column-pill">${esc(a.column)}</span>` : ""}
                <h4 class="health-card-title">${esc(a.title)}</h4>
                ${a.badge ? `<span class="health-badge ${a.sev}">${esc(a.badge)}</span>` : ""}
              </div>
              <div class="health-card-detail">${esc(a.detail)}</div>
            </div>

            <div class="health-card-actions">
              ${
                a.pred
                  ? `<button class="btn sm secondary-action icon-hover-scale" data-act="show" data-i="${i}" title="View matching records in table">
                       <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                       Inspect Rows
                     </button>`
                  : ""
              }
              ${a.fix
                .map(
                  (f) =>
                    `<button class="btn sm ${f.danger ? "danger" : "p"} action-execute-btn icon-hover-bounce"
                             data-act="run" data-a="${f.a}" data-p="${esc(JSON.stringify(f.p || {}))}">
                       ${
                         f.danger
                           ? `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`
                           : `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>`
                       }
                       ${esc(f.l)}
                     </button>`,
                )
                .join("")}
            </div>
          </div>`;
      }).join("")
    : `<div class="vd good">
         <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right:8px"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
         All diagnostic checks passed. Dataset is structurally clean and ready for exploration or modeling.
       </div>`;

  return `
    <div class="card">
      <div class="card-header">
        <div>
          <h2 style="margin:0">Data Quality &amp; Remediation Plan</h2>
          <p class="mut sm2" style="margin:4px 0 0">Prioritized checklist of structural risks, outliers, and inconsistencies ready for one-click resolution.</p>
        </div>
        <span class="health-summary-chip">${AL.length} ${AL.length === 1 ? "Item" : "Items"} Need Review</span>
      </div>
      <div class="health-card-list" id="alList">${alHtml}</div>
    </div>`;
}

/* ── Main Render Loop (120Hz Smooth Execution) ───────────────── */
function render() {
  const v = D();
  const has = !!v;

  $("#empty").hidden = has;
  $("#ws").hidden    = !has;
  if (!has) return;

  ensure(v);
  const p  = v.p;
  const AL = alerts(v);
  st.AL = AL;

  /* Header summary with pill and version chips */
  const hero = $("#hero");
  if (hero) {
    hero.innerHTML = `
      <span class="workspace-file-pill">${esc(st.file)}</span>
      <span class="workspace-version-chip">v${v.id}</span>
      <span class="mut sm2" style="font-size:12px">${esc(v.label)}</span>
    `;
  }

  /* KPI Metrics Strip */
  const m = $("#m");
  if (m) {
    m.innerHTML = [
      ["Total Rows", p.n.toLocaleString()],
      ["Columns", p.cols.length.toLocaleString()],
      ["Missing Cells", `${p.mc.toLocaleString()} (${p.n ? ((p.mc / (p.n * p.cols.length)) * 100).toFixed(1) : 0}%)`],
      ["Duplicate Rows", p.dup.size.toLocaleString()],
      ["Model Lift", v.score ? (lift(v.score) * 100).toFixed(1) + " pts" : "Explore Mode"],
    ]
      .map(
        ([a, b]) =>
          `<div class="metric"><span>${a}</span><b>${b}</b></div>`,
      )
      .join("");
  }

  /* Tab Navigation bar with motion-ready SVG icons (compact & responsive) */
  const tab = st.activeTab;
  const tabNav = $("#tabNav");
  if (tabNav) {
    tabNav.innerHTML = `
      <div class="tabs-bar">
        <button class="tab-btn icon-hover-scale ${tab === "inspect" ? "active" : ""}" data-act="tab" data-tab="inspect" title="Data Inspector">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M9 3v18"/></svg>
          <span>Data Inspector</span>
          <span class="tab-count">${p.n.toLocaleString()}</span>
        </button>
        <button class="tab-btn icon-hover-bounce ${tab === "quality" ? "active" : ""}" data-act="tab" data-tab="quality" title="Diagnostics & Fixes">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
          <span>Diagnostics</span>
          <span class="tab-count">${AL.length}</span>
        </button>
        <button class="tab-btn icon-hover-tilt ${tab === "columns" ? "active" : ""}" data-act="tab" data-tab="columns" title="Columns & Stats">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>
          <span>Columns &amp; Stats</span>
          <span class="tab-count">${p.cols.length}</span>
        </button>
        <button class="tab-btn icon-hover-scale ${tab === "charts" ? "active" : ""}" data-act="tab" data-tab="charts" title="Visualization Studio">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
          <span>Visualization Studio</span>
        </button>
        <button class="tab-btn icon-hover-spin ${tab === "ml" ? "active" : ""}" data-act="tab" data-tab="ml" title="ML Benchmark">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>
          <span>ML Benchmark</span>
        </button>
        <button class="tab-btn icon-hover-tilt ${tab === "versions" ? "active" : ""}" data-act="tab" data-tab="versions" title="Versions & Export">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="6" y1="3" x2="6" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/></svg>
          <span>Versions &amp; Export</span>
          <span class="tab-count">v${v.id}</span>
        </button>
        <button class="tab-btn icon-hover-bounce ${tab === "ai" ? "active" : ""}" data-act="tab" data-tab="ai" title="Copilot Insights">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h3.5l2.5-6 4 13 3-9 2.5 5 2-3H22"/><circle cx="12" cy="12" r="2" fill="currentColor"/></svg>
          <span>Copilot Insights</span>
        </button>
      </div>`;
  }

  /* Render Tab Content Container */
  const content = $("#tabContent");
  if (content) {
    if (tab === "inspect") {
      content.innerHTML = `<div class="card"><div class="card-header"><h2 style="margin:0">Full Dataset Inspection</h2></div>${renderInspectionTable(v)}</div>`;
    } else if (tab === "quality") {
      content.innerHTML = renderQualityTab(AL);
    } else if (tab === "columns") {
      content.innerHTML = renderColumnsTab(p);
    } else if (tab === "charts") {
      content.innerHTML = `<div class="card"><div class="card-header"><h2 style="margin:0">Visualization Studio (Matplotlib Backend)</h2></div><div id="chartPanel">${renderChartPanel()}</div></div>`;
    } else if (tab === "ml") {
      content.innerHTML = `
        <div class="card">
          <h2>Predictive Modeling Benchmark</h2>
          <p class="mut sm2">Train an in-browser logistic/linear regression baseline with an 80/20 split and compare lift against naive guessing.</p>
          <div style="margin:12px 0">
            <label for="tsel" class="sm2" style="font-weight:600">Select Prediction Target Column:</label><br>
            <select id="tsel" style="margin-top:4px;min-width:260px">
              <option value="">— Choose Target Column —</option>
              ${p.cols.map((c) => `<option value="${esc(c.name)}"${c.name === st.target ? " selected" : ""}>${esc(c.name)} (${c.type})</option>`).join("")}
            </select>
          </div>
          <div id="nx"></div>
        </div>`;
      renderSidebar(v, p, AL, true);
    } else if (tab === "versions") {
      content.innerHTML = `
        <div class="card">
          <h2>Version History &amp; Branching</h2>
          <div id="vs" style="margin-bottom:16px"></div>
          <div class="card-header">
            <h3>Side-by-Side Version Comparison</h3>
          </div>
          <div style="margin-bottom:8px">
            <label for="cmp" class="sm2 mut">Compare current with:</label>
            <select id="cmp" style="margin-left:6px"></select>
          </div>
          <div id="cmpT" class="sm2"></div>
        </div>
        <div class="card">
          <h2>Data Export</h2>
          <div style="display:flex;gap:8px;margin-bottom:8px">
            <button class="btn sm p" data-act="dlcsv">Download Cleaned CSV</button>
            <button class="btn sm" data-act="dlpy">Download Python / Pandas Script</button>
          </div>
          <p class="mut sm2">The generated script accurately reproduces every data-cleaning transformation from raw data.</p>
        </div>`;
      renderSidebar(v, p, AL, st.mode === "ml");
    } else if (tab === "ai") {
      renderAI(v, AL);
    }
  }

  /* Render Drawer Modal if viewing a row (120Hz guarded) */
  const drawerContainer = $("#drawerContainer");
  if (drawerContainer) {
    if (st.inspectRow === null) {
      drawerContainer.innerHTML = "";
      document.body.classList.remove("drawer-open");
    } else if (!$("#drawerBackdrop")) {
      drawerContainer.innerHTML = renderRowDrawer(v);
      document.body.classList.add("drawer-open");
    } else {
      updateRowDrawerContent(v);
    }
  }

  /* Right-panel / aside metrics if visible */
  const ml = st.mode === "ml";
  renderSidebar(v, p, AL, ml);
}
