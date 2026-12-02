/* ═══════════════════════════════════════════════════════════════
   charts-ui.js — Matplotlib Studio GUI (Coding via Visuals)
   Like GitHub Desktop for Git — all features of Matplotlib accessible
   via GUI with a live generated Python script and 1-click execution.
   Zero emojis, White Mode, itshover-style motion icons.
   ═══════════════════════════════════════════════════════════════ */

const chartState = {
  type: "scatter",          // "scatter" | "bar" | "line" | "histogram" | "box" | "violin" | "pie" | "heatmap" | "hexbin"
  outputMode: "visual",     // "visual" | "code"
  xCol: "",
  yCols: [],
  colorCol: "",             // 3rd attribute hue
  sizeCol: "",              // 4th attribute bubble
  groupCol: "",             // category grouping
  title: "",
  cmap: "viridis",
  alpha: 0.8,
  trendline: false,
  logX: false,
  logY: false,
  orientation: "vertical",
  aggregation: "mean",
  stacked: false,
  sortBars: "desc",
  bins: 20,
  kde: true,
  cumulative: false,
  density: false,
  donutHole: 0.0,
  notch: false,
  showOutliers: true,
  showMarkers: true,
  fillBelow: false,

  /* Figure & Axes Controls */
  figWidth: 7.8,
  figHeight: 4.5,
  dpi: 140,
  refH: "",
  refHLabel: "Target Ref",
  refV: "",
  refVLabel: "Baseline Ref",
  invertX: false,
  invertY: false,
  tickRotation: 30,
  gridStyle: "major",
  legendLoc: "best",

  busy: false,
  img: null,
  generatedCode: "",
};

function renderChartPanel() {
  const v = D();
  if (!v) {
    return '<div class="chart-empty">Load a dataset to use Matplotlib Studio.</div>';
  }

  const p = v.p;
  const cols = p.cols;
  const numCols = cols.filter((c) => c.num);

  /* Set initial defaults if not yet set */
  if (!chartState.xCol && numCols.length >= 2) {
    chartState.xCol = numCols[0].name;
    if (!chartState.yCols.length) chartState.yCols = [numCols[1].name];
  } else if (!chartState.yCols.length && cols.length > 0) {
    chartState.yCols = [cols[0].name];
  }

  const type = chartState.type;

  const optList = (selectedVal, allowAuto = false, filterNumOnly = false) => {
    const targetCols = filterNumOnly ? numCols : cols;
    let html = allowAuto ? '<option value="">— None / Auto —</option>' : '';
    html += targetCols.map((c) =>
      `<option value="${esc(c.name)}"${c.name === selectedVal ? " selected" : ""}>${esc(c.name)} (${c.type})</option>`
    ).join("");
    return html;
  };

  /* Column Pills for target series */
  const yPills = cols
    .map((c) => {
      const sel = chartState.yCols.includes(c.name);
      return `<button type="button" class="col-pill${sel ? " selected" : ""}"
                     data-chart-y="${esc(c.name)}"
                     aria-pressed="${sel ? "true" : "false"}">
                <span>${esc(c.name)}</span>
                <span class="badge ${c.type}" style="font-size:9.5px">${c.type}</span>
                ${sel ? '<span class="pill-remove-btn" title="Remove">x</span>' : ""}
              </button>`;
    })
    .join("");

  /* Chart Types Definition */
  const chartTypes = [
    { id: "scatter", label: "Scatter & Bubble" },
    { id: "bar", label: "Bar & Aggregations" },
    { id: "line", label: "Line & Area" },
    { id: "histogram", label: "Histogram & KDE" },
    { id: "box", label: "Box Plot" },
    { id: "violin", label: "Violin Plot" },
    { id: "pie", label: "Pie & Donut" },
    { id: "heatmap", label: "Correlation Matrix" },
    { id: "hexbin", label: "2D Hexbin Density" },
  ];

  const typePills = chartTypes
    .map((ct) =>
      `<button type="button" class="chart-type-pill ${type === ct.id ? "active" : ""}"
               data-chart-type="${ct.id}">
         ${esc(ct.label)}
       </button>`
    )
    .join("");

  /* Dynamic type-specific controls */
  let typeSpecificFields = "";

  if (type === "scatter" || type === "hexbin") {
    typeSpecificFields = `
      <div class="studio-section-title">Mapping &amp; Statistical Overlays</div>
      <div class="studio-row">
        <div class="studio-field">
          <label>Color By (3rd Attribute Hue)</label>
          <select id="chartColorCol">${optList(chartState.colorCol, true)}</select>
        </div>
        <div class="studio-field">
          <label>Size By (4th Attribute Bubble)</label>
          <select id="chartSizeCol">${optList(chartState.sizeCol, true, true)}</select>
        </div>
        <div class="studio-field">
          <label>Colormap Spectrum</label>
          <select id="chartCmap">
            <option value="viridis"${chartState.cmap === "viridis" ? " selected" : ""}>Viridis</option>
            <option value="plasma"${chartState.cmap === "plasma" ? " selected" : ""}>Plasma</option>
            <option value="coolwarm"${chartState.cmap === "coolwarm" ? " selected" : ""}>Coolwarm</option>
            <option value="magma"${chartState.cmap === "magma" ? " selected" : ""}>Magma</option>
            <option value="cividis"${chartState.cmap === "cividis" ? " selected" : ""}>Cividis</option>
            <option value="Blues"${chartState.cmap === "Blues" ? " selected" : ""}>Blues</option>
            <option value="Spectral"${chartState.cmap === "Spectral" ? " selected" : ""}>Spectral</option>
          </select>
        </div>
        <div class="studio-field">
          <label>Alpha (${Math.round(chartState.alpha * 100)}%)</label>
          <input type="range" id="chartAlpha" min="0.1" max="1.0" step="0.05" value="${chartState.alpha}">
        </div>
      </div>
      <div class="studio-checkbox-grid">
        <label class="studio-checkbox">
          <input type="checkbox" id="chartTrendline"${chartState.trendline ? " checked" : ""}>
          OLS Linear Regression Fit (Trendline with R²)
        </label>
        <label class="studio-checkbox">
          <input type="checkbox" id="chartLogX"${chartState.logX ? " checked" : ""}>
          Logarithmic X Scale
        </label>
        <label class="studio-checkbox">
          <input type="checkbox" id="chartLogY"${chartState.logY ? " checked" : ""}>
          Logarithmic Y Scale
        </label>
      </div>`;
  } else if (type === "bar") {
    typeSpecificFields = `
      <div class="studio-section-title">Bar Geometry &amp; Aggregations</div>
      <div class="studio-row">
        <div class="studio-field">
          <label>Orientation</label>
          <select id="chartOrientation">
            <option value="vertical"${chartState.orientation === "vertical" ? " selected" : ""}>Vertical Bars (bar)</option>
            <option value="horizontal"${chartState.orientation === "horizontal" ? " selected" : ""}>Horizontal Bars (barh)</option>
          </select>
        </div>
        <div class="studio-field">
          <label>Aggregation Function</label>
          <select id="chartAggregation">
            <option value="mean"${chartState.aggregation === "mean" ? " selected" : ""}>Mean / Average</option>
            <option value="sum"${chartState.aggregation === "sum" ? " selected" : ""}>Sum</option>
            <option value="median"${chartState.aggregation === "median" ? " selected" : ""}>Median</option>
            <option value="count"${chartState.aggregation === "count" ? " selected" : ""}>Frequency Count</option>
            <option value="min"${chartState.aggregation === "min" ? " selected" : ""}>Minimum</option>
            <option value="max"${chartState.aggregation === "max" ? " selected" : ""}>Maximum</option>
            <option value="raw"${chartState.aggregation === "raw" ? " selected" : ""}>Raw (No Aggregation)</option>
          </select>
        </div>
        <div class="studio-field">
          <label>Sorting</label>
          <select id="chartSortBars">
            <option value="desc"${chartState.sortBars === "desc" ? " selected" : ""}>Descending (Highest First)</option>
            <option value="asc"${chartState.sortBars === "asc" ? " selected" : ""}>Ascending (Lowest First)</option>
            <option value="none"${chartState.sortBars === "none" ? " selected" : ""}>Natural Order</option>
          </select>
        </div>
      </div>
      <div class="studio-checkbox-grid">
        <label class="studio-checkbox">
          <input type="checkbox" id="chartStacked"${chartState.stacked ? " checked" : ""}>
          Stack Series (Stacked Bar Chart)
        </label>
      </div>`;
  } else if (type === "line") {
    typeSpecificFields = `
      <div class="studio-section-title">Line Styling &amp; Area Fill</div>
      <div class="studio-checkbox-grid">
        <label class="studio-checkbox">
          <input type="checkbox" id="chartShowMarkers"${chartState.showMarkers ? " checked" : ""}>
          Data Point Markers
        </label>
        <label class="studio-checkbox">
          <input type="checkbox" id="chartFillBelow"${chartState.fillBelow ? " checked" : ""}>
          Fill Area Below Line (Area Chart)
        </label>
        <label class="studio-checkbox">
          <input type="checkbox" id="chartLogY"${chartState.logY ? " checked" : ""}>
          Logarithmic Y Scale
        </label>
      </div>`;
  } else if (type === "histogram") {
    typeSpecificFields = `
      <div class="studio-section-title">Distribution Parameters</div>
      <div class="studio-row">
        <div class="studio-field">
          <label>Bin Count</label>
          <select id="chartBins">
            <option value="10"${chartState.bins === 10 ? " selected" : ""}>10 Bins</option>
            <option value="15"${chartState.bins === 15 ? " selected" : ""}>15 Bins</option>
            <option value="20"${chartState.bins === 20 ? " selected" : ""}>20 Bins</option>
            <option value="30"${chartState.bins === 30 ? " selected" : ""}>30 Bins</option>
            <option value="50"${chartState.bins === 50 ? " selected" : ""}>50 Bins</option>
          </select>
        </div>
      </div>
      <div class="studio-checkbox-grid">
        <label class="studio-checkbox">
          <input type="checkbox" id="chartKde"${chartState.kde ? " checked" : ""}>
          KDE Kernel Density Estimate Curve
        </label>
        <label class="studio-checkbox">
          <input type="checkbox" id="chartCumulative"${chartState.cumulative ? " checked" : ""}>
          Cumulative Distribution
        </label>
        <label class="studio-checkbox">
          <input type="checkbox" id="chartDensity"${chartState.density ? " checked" : ""}>
          Probability Density (Normalized)
        </label>
      </div>`;
  } else if (type === "box" || type === "violin") {
    typeSpecificFields = `
      <div class="studio-section-title">Distribution Comparison</div>
      <div class="studio-row">
        <div class="studio-field">
          <label>Group By Category Column</label>
          <select id="chartGroupCol">${optList(chartState.groupCol, true)}</select>
        </div>
      </div>
      <div class="studio-checkbox-grid">
        <label class="studio-checkbox">
          <input type="checkbox" id="chartNotch"${chartState.notch ? " checked" : ""}>
          Confidence Interval Notch
        </label>
        <label class="studio-checkbox">
          <input type="checkbox" id="chartShowOutliers"${chartState.showOutliers ? " checked" : ""}>
          Display Outlier Fliers
        </label>
      </div>`;
  } else if (type === "pie") {
    typeSpecificFields = `
      <div class="studio-section-title">Donut &amp; Slice Geometry</div>
      <div class="studio-row">
        <div class="studio-field">
          <label>Donut Hole Ratio (${Math.round(chartState.donutHole * 100)}%)</label>
          <input type="range" id="chartDonutHole" min="0.0" max="0.7" step="0.05" value="${chartState.donutHole}">
        </div>
      </div>`;
  }

  return `
    <div class="chart-studio">
      <!-- 1. Chart Type Switcher Pills -->
      <div class="chart-type-selector">
        ${typePills}
      </div>

      <!-- 2. Split Workspace -->
      <div class="chart-workspace-grid">
        <!-- Left Column: Config Panel -->
        <div class="studio-card">
          <div class="studio-section-title">Variables &amp; Labels</div>
          <div class="studio-row">
            ${
              type !== "heatmap"
                ? `<div class="studio-field">
                     <label>X-Axis (Variable / Category)</label>
                     <select id="chartX">${optList(chartState.xCol, true)}</select>
                   </div>`
                : ""
            }
            <div class="studio-field">
              <label>Chart Title</label>
              <input type="text" id="chartTitle" placeholder="Automatic title" value="${esc(chartState.title)}">
            </div>
          </div>

          <!-- Type-Specific Parameters -->
          ${typeSpecificFields}

          <!-- Reference Lines & Limits -->
          <div class="studio-section-title">Reference Lines &amp; Axes Limits</div>
          <div class="studio-row">
            <div class="studio-field">
              <label>Horizontal Ref Line (Y-val)</label>
              <input type="number" step="any" id="chartRefH" placeholder="e.g. 50" value="${chartState.refH}">
            </div>
            <div class="studio-field">
              <label>Ref Line Label</label>
              <input type="text" id="chartRefHLabel" placeholder="Threshold" value="${esc(chartState.refHLabel)}">
            </div>
          </div>
          <div class="studio-row">
            <div class="studio-field">
              <label>Tick Label Rotation</label>
              <select id="chartTickRot">
                <option value="0"${chartState.tickRotation === 0 ? " selected" : ""}>0° (Horizontal)</option>
                <option value="30"${chartState.tickRotation === 30 ? " selected" : ""}>30°</option>
                <option value="45"${chartState.tickRotation === 45 ? " selected" : ""}>45°</option>
                <option value="90"${chartState.tickRotation === 90 ? " selected" : ""}>90° (Vertical)</option>
              </select>
            </div>
            <div class="studio-field">
              <label>Legend Position</label>
              <select id="chartLegendLoc">
                <option value="best"${chartState.legendLoc === "best" ? " selected" : ""}>Best Fit</option>
                <option value="upper right"${chartState.legendLoc === "upper right" ? " selected" : ""}>Upper Right</option>
                <option value="upper left"${chartState.legendLoc === "upper left" ? " selected" : ""}>Upper Left</option>
                <option value="lower right"${chartState.legendLoc === "lower right" ? " selected" : ""}>Lower Right</option>
                <option value="none"${chartState.legendLoc === "none" ? " selected" : ""}>Hide Legend</option>
              </select>
            </div>
          </div>

          <!-- Figure Quality & Resolution -->
          <div class="studio-section-title">Figure Settings (Resolution &amp; Size)</div>
          <div class="studio-row">
            <div class="studio-field">
              <label>DPI (Resolution)</label>
              <select id="chartDpi">
                <option value="100"${chartState.dpi === 100 ? " selected" : ""}>100 DPI (Draft)</option>
                <option value="140"${chartState.dpi === 140 ? " selected" : ""}>140 DPI (Standard)</option>
                <option value="200"${chartState.dpi === 200 ? " selected" : ""}>200 DPI (Retina)</option>
                <option value="300"${chartState.dpi === 300 ? " selected" : ""}>300 DPI (Publication Print)</option>
              </select>
            </div>
            <div class="studio-field">
              <label>Grid Mode</label>
              <select id="chartGridStyle">
                <option value="major"${chartState.gridStyle === "major" ? " selected" : ""}>Major Gridlines</option>
                <option value="off"${chartState.gridStyle === "off" ? " selected" : ""}>No Grid</option>
              </select>
            </div>
          </div>

          <!-- Target Columns Selector -->
          <div class="studio-section-title">
            ${type === "heatmap" ? "Included Matrix Columns:" : "Target Y-Series Columns:"}
          </div>
          <div class="studio-col-pills" id="chartPillContainer">
            ${yPills}
          </div>

          <div style="padding-top:6px">
            <button class="btn p icon-hover-scale" id="btnGenChart" data-act="genchart"
                    style="width:100%;height:42px"
                    ${chartState.busy || !chartState.yCols.length ? "disabled" : ""}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
              ${chartState.busy ? "Rendering via Matplotlib Engine…" : "Execute &amp; Render Chart"}
            </button>
          </div>
        </div>

        <!-- Right Column: Visual Canvas & Python Code Generator -->
        <div class="studio-output-container">
          <div class="studio-output-nav">
            <div class="output-mode-tabs">
              <button class="output-mode-btn ${chartState.outputMode === "visual" ? "active" : ""}"
                      data-act="setoutputmode" data-mode="visual">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>
                Visual Output
              </button>
              <button class="output-mode-btn ${chartState.outputMode === "code" ? "active" : ""}"
                      data-act="setoutputmode" data-mode="code">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg>
                Generated Python Code
              </button>
            </div>

            <div style="display:flex;gap:8px">
              ${
                chartState.img
                  ? `<button class="btn sm icon-hover-bounce" data-act="dlchart" title="Export high-resolution PNG">
                       <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
                       Download PNG
                     </button>`
                  : ""
              }
              ${
                chartState.generatedCode
                  ? `<button class="btn sm icon-hover-scale" data-act="copychartcode" title="Copy exact Python code">
                       <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                       Copy Code
                     </button>`
                  : ""
              }
            </div>
          </div>

          <!-- Tab Content 1: Visual Canvas -->
          <div class="chart-output" id="chartCanvas" style="${chartState.outputMode === "visual" ? "" : "display:none"}">
            ${
              chartState.busy
                ? '<div class="chart-spinner" role="status" aria-label="Rendering chart"></div>'
                : chartState.img
                  ? `<img src="data:image/png;base64,${chartState.img}" alt="Generated Matplotlib Visual">`
                  : `<div class="chart-empty">
                       <b>Matplotlib Studio Ready</b><br>
                       Pick your variables on the left and click <b>Execute &amp; Render Chart</b> to create publication-quality charts.
                     </div>`
            }
          </div>

          <!-- Tab Content 2: Live Python Code -->
          <div class="code-box-wrapper" id="chartCodeBox" style="${chartState.outputMode === "code" ? "" : "display:none"}">
            <div class="code-box-header">
              <span>Python Matplotlib Equivalent Code (Jupyter / Script Ready)</span>
              <button class="btn sm icon-hover-scale" data-act="copychartcode" style="color:#ffffff;background:#334155;border-color:#475569">
                Copy Python Script
              </button>
            </div>
            <pre class="code-box-pre"><code>${esc(chartState.generatedCode || "# Click 'Execute & Render Chart' to generate the exact Python code")}</code></pre>
          </div>
        </div>
      </div>
    </div>`;
}

async function generateChart() {
  const v = D();
  if (!v || !chartState.yCols.length) {
    toast("Please select at least one column to visualize.", 1);
    return;
  }

  chartState.busy = true;
  const canvas = $("#chartCanvas");
  const genBtn = $("#btnGenChart");
  if (canvas) canvas.innerHTML = '<div class="chart-spinner" role="status"></div>';
  if (genBtn) {
    genBtn.disabled = true;
    genBtn.textContent = "Rendering…";
  }

  const ds   = v.ds;
  const rows = ds.rows;
  const type = chartState.type;

  let x = [];
  if (chartState.xCol) {
    const j = ds.cols.indexOf(chartState.xCol);
    if (j >= 0) x = rows.map((r) => r[j]);
  }

  const yArrays = chartState.yCols.map((name) => {
    const j = ds.cols.indexOf(name);
    return j >= 0 ? rows.map((r) => r[j]) : [];
  });

  let colorBy = [];
  if (chartState.colorCol) {
    const j = ds.cols.indexOf(chartState.colorCol);
    if (j >= 0) colorBy = rows.map((r) => r[j]);
  }

  let sizeBy = [];
  if (chartState.sizeCol) {
    const j = ds.cols.indexOf(chartState.sizeCol);
    if (j >= 0) sizeBy = rows.map((r) => r[j]);
  }

  let groupBy = [];
  if (chartState.groupCol) {
    const j = ds.cols.indexOf(chartState.groupCol);
    if (j >= 0) groupBy = rows.map((r) => r[j]);
  }

  const allData = {};
  if (type === "heatmap") {
    chartState.yCols.forEach((cname) => {
      const j = ds.cols.indexOf(cname);
      if (j >= 0) allData[cname] = rows.map((r) => r[j]).slice(0, 3000);
    });
  }

  const sampleLimit = 4000;
  const spec = {
    chart_type:       type,
    title:            chartState.title || (type === "heatmap" ? "Correlation Matrix" : `${chartState.yCols.join(", ")}`),
    x_label:          chartState.xCol || (type === "histogram" ? chartState.yCols.join(", ") : ""),
    y_label:          chartState.yCols.length === 1 ? chartState.yCols[0] : "Values",
    x:                x.slice(0, sampleLimit),
    y:                yArrays.length === 1 ? yArrays[0].slice(0, sampleLimit) : yArrays.map((a) => a.slice(0, sampleLimit)),
    labels:           chartState.yCols,

    color_by:         colorBy.slice(0, sampleLimit),
    color_label:      chartState.colorCol,
    size_by:          sizeBy.slice(0, sampleLimit),
    size_label:       chartState.sizeCol,
    group_by:         groupBy.slice(0, sampleLimit),
    group_label:      chartState.groupCol,

    cmap:             chartState.cmap,
    alpha:            chartState.alpha,
    trendline:        chartState.trendline,
    log_x:            chartState.logX,
    log_y:            chartState.logY,
    orientation:      chartState.orientation,
    aggregation:      chartState.aggregation,
    stacked:          chartState.stacked,
    sort_bars:        chartState.sortBars,
    bins:             chartState.bins,
    kde:              chartState.kde,
    cumulative:       chartState.cumulative,
    density:          chartState.density,
    donut_hole:       chartState.donutHole,
    notch:            chartState.notch,
    show_outliers:    chartState.showOutliers,
    show_markers:     chartState.showMarkers,
    fill_below:       chartState.fillBelow,
    all_data:         allData,

    dpi:              chartState.dpi,
    fig_width:        chartState.figWidth,
    fig_height:       chartState.figHeight,
    ref_line_h:       chartState.refH,
    ref_line_h_label: chartState.refHLabel,
    ref_line_v:       chartState.refV,
    ref_line_v_label: chartState.refVLabel,
    tick_rotation:    chartState.tickRotation,
    grid_style:       chartState.gridStyle,
    legend_loc:       chartState.legendLoc,
  };

  try {
    const r = await fetch("/api/chart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(spec),
    });
    const j = await r.json();
    if (r.ok && j.image) {
      chartState.img = j.image;
      chartState.generatedCode = j.code || "";
      if (canvas) {
        canvas.innerHTML = `<img src="data:image/png;base64,${j.image}" alt="Generated Matplotlib Visual">`;
      }
      const codePre = $("#chartCodeBox pre code");
      if (codePre) {
        codePre.textContent = chartState.generatedCode;
      }
      toast("Chart & Python code generated successfully.");
    } else {
      const errMsg = j.error || "Failed to render chart.";
      toast(errMsg, 1);
      if (canvas) {
        canvas.innerHTML = `<div class="chart-empty" style="color:var(--bad)">${esc(errMsg)}</div>`;
      }
    }
  } catch (e) {
    toast("Could not reach backend chart engine.", 1);
    if (canvas) {
      canvas.innerHTML = `<div class="chart-empty" style="color:var(--bad)">Connection error. Ensure backend is running.</div>`;
    }
  }

  chartState.busy = false;
  if (genBtn) {
    genBtn.disabled = !chartState.yCols.length;
    genBtn.textContent = "Execute & Render Chart";
  }

  /* Re-render the actions row */
  const panel = $("#chartPanel");
  if (panel) {
    panel.innerHTML = renderChartPanel();
  }
}

function downloadChartPNG() {
  if (!chartState.img) return;
  const a = document.createElement("a");
  a.href = `data:image/png;base64,${chartState.img}`;
  a.download = `matplotlib_${chartState.type}_${Date.now()}.png`;
  a.click();
}

function copyPythonCode() {
  if (!chartState.generatedCode) {
    toast("No Python code generated yet.", 1);
    return;
  }
  navigator.clipboard.writeText(chartState.generatedCode).then(() => {
    toast("Python Matplotlib script copied to clipboard!");
  });
}

/* ── 120Hz Fast Studio Listener Setup ────────────────────────── */
function initChartListeners() {
  document.addEventListener("click", (e) => {
    /* Type pill */
    const typeBtn = e.target.closest("[data-chart-type]");
    if (typeBtn) {
      chartState.type = typeBtn.dataset.chartType;
      const panel = $("#chartPanel");
      if (panel) panel.innerHTML = renderChartPanel();
      return;
    }

    /* Output mode (visual vs code) */
    const modeBtn = e.target.closest("[data-act='setoutputmode']");
    if (modeBtn) {
      chartState.outputMode = modeBtn.dataset.mode;
      const vCanvas = $("#chartCanvas");
      const cBox    = $("#chartCodeBox");
      const btns    = document.querySelectorAll("[data-act='setoutputmode']");
      btns.forEach((b) => b.classList.toggle("active", b.dataset.mode === chartState.outputMode));
      if (vCanvas && cBox) {
        vCanvas.style.display = chartState.outputMode === "visual" ? "flex" : "none";
        cBox.style.display    = chartState.outputMode === "code"   ? "flex" : "none";
      }
      return;
    }

    /* Copy code button */
    if (e.target.closest("[data-act='copychartcode']")) {
      copyPythonCode();
      return;
    }

    /* Download PNG button */
    if (e.target.closest("[data-act='dlchart']")) {
      downloadChartPNG();
      return;
    }

    /* Column pills toggling */
    const pill = e.target.closest("[data-chart-y]");
    if (pill) {
      const col = pill.dataset.chartY;
      const idx = chartState.yCols.indexOf(col);
      if (idx >= 0) {
        chartState.yCols.splice(idx, 1);
        pill.classList.remove("selected");
        pill.setAttribute("aria-pressed", "false");
        const xSpan = pill.querySelector(".pill-remove-btn");
        if (xSpan) xSpan.remove();
      } else {
        chartState.yCols.push(col);
        pill.classList.add("selected");
        pill.setAttribute("aria-pressed", "true");
        if (!pill.querySelector(".pill-remove-btn")) {
          const xSpan = document.createElement("span");
          xSpan.className = "pill-remove-btn";
          xSpan.textContent = "x";
          pill.appendChild(xSpan);
        }
      }

      const genBtn = $("#btnGenChart");
      if (genBtn) genBtn.disabled = !chartState.yCols.length;
      return;
    }
  });

  document.addEventListener("change", (e) => {
    const id = e.target.id;
    if (id === "chartX")           chartState.xCol         = e.target.value;
    else if (id === "chartColorCol")    chartState.colorCol     = e.target.value;
    else if (id === "chartSizeCol")     chartState.sizeCol      = e.target.value;
    else if (id === "chartGroupCol")    chartState.groupCol     = e.target.value;
    else if (id === "chartCmap")        chartState.cmap         = e.target.value;
    else if (id === "chartOrientation") chartState.orientation  = e.target.value;
    else if (id === "chartAggregation") chartState.aggregation  = e.target.value;
    else if (id === "chartSortBars")    chartState.sortBars     = e.target.value;
    else if (id === "chartBins")        chartState.bins         = parseInt(e.target.value, 10) || 20;
    else if (id === "chartDpi")         chartState.dpi          = parseInt(e.target.value, 10) || 140;
    else if (id === "chartGridStyle")   chartState.gridStyle    = e.target.value;
    else if (id === "chartLegendLoc")   chartState.legendLoc    = e.target.value;
    else if (id === "chartTickRot")     chartState.tickRotation = parseInt(e.target.value, 10) || 0;
    else if (id === "chartTrendline")   chartState.trendline    = e.target.checked;
    else if (id === "chartLogX")        chartState.logX         = e.target.checked;
    else if (id === "chartLogY")        chartState.logY         = e.target.checked;
    else if (id === "chartStacked")     chartState.stacked      = e.target.checked;
    else if (id === "chartKde")         chartState.kde          = e.target.checked;
    else if (id === "chartCumulative")  chartState.cumulative   = e.target.checked;
    else if (id === "chartDensity")     chartState.density      = e.target.checked;
    else if (id === "chartNotch")       chartState.notch        = e.target.checked;
    else if (id === "chartShowOutliers") chartState.showOutliers = e.target.checked;
    else if (id === "chartShowMarkers") chartState.showMarkers  = e.target.checked;
    else if (id === "chartFillBelow")   chartState.fillBelow    = e.target.checked;
  });

  document.addEventListener("input", (e) => {
    const id = e.target.id;
    if (id === "chartTitle")      chartState.title     = e.target.value;
    else if (id === "chartAlpha")      chartState.alpha     = parseFloat(e.target.value) || 0.8;
    else if (id === "chartDonutHole") chartState.donutHole = parseFloat(e.target.value) || 0.0;
    else if (id === "chartRefH")      chartState.refH      = e.target.value;
    else if (id === "chartRefHLabel") chartState.refHLabel = e.target.value;
  });
}
