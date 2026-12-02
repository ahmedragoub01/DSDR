/* ═══════════════════════════════════════════════════════════════
   csv.js — CSV parsing and initial data loading
   ═══════════════════════════════════════════════════════════════ */

/**
 * Parse raw CSV text into an array-of-arrays.
 * Auto-detects the delimiter (comma, semi, tab, pipe).
 */
function parseCSV(t) {
  t = t.replace(/^\uFEFF/, "");
  const nl = t.indexOf("\n");
  const f0 = t.slice(0, nl > 0 ? nl : t.length);
  const d = [",", ";", "\t", "|"]
    .map((c) => [c, f0.split(c).length])
    .sort((a, b) => b[1] - a[1])[0][0];

  const R = [];
  let r = [], f = "", qo = false;

  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (qo) {
      if (c === '"') {
        if (t[i + 1] === '"') { f += '"'; i++; }
        else qo = false;
      } else f += c;
    } else if (c === '"') {
      qo = true;
    } else if (c === d) {
      r.push(f); f = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      r.push(f); f = "";
      R.push(r); r = [];
    } else {
      f += c;
    }
  }
  if (f !== "" || r.length) { r.push(f); R.push(r); }

  return R.filter((x) => x.length > 1 || x[0] !== "");
}


/**
 * Load parsed CSV text into the global state.
 * Creates version 0 ("Original upload").
 */
function load(text, name) {
  const R = parseCSV(text);

  if (R.length < 2)
    throw Error("A CSV needs a header and at least one data row.");
  if (R.length > 200_001)
    throw Error("This browser build supports up to 200,000 rows.");

  const seen = {};
  const cols = R[0]
    .map((c, i) => c.trim() || "col" + (i + 1))
    .map((c) => {
      seen[c] = (seen[c] || 0) + 1;
      return seen[c] > 1 ? c + "_" + seen[c] : c;
    });

  const rows = R.slice(1).map((r) =>
    cols.map((_, j) => {
      const x = (r[j] ?? "").trim();
      return NA.has(x.toLowerCase()) ? null : x;
    }),
  );

  /* Auto-convert numeric columns */
  cols.forEach((_, j) => {
    const nn = rows.filter((r) => r[j] !== null);
    if (nn.length && nn.every((r) => NUM.test(r[j])))
      nn.forEach((r) => (r[j] = +r[j]));
  });

  st.V = [];
  st.cur = null;
  st.file = name;
  st.mode = "explore";
  st.target = "";
  st.fl = null;
  st.sel = null;
  st.res = null;
  st.cmp = "";

  addV({ cols, rows }, "Original upload", "", null);
}


/**
 * Open a file from the file picker / drag-drop.
 */
async function openFile(f) {
  if (!f) return;
  if (f.size > 60e6)
    return toast("File is over 60 MB; the browser build can't hold it.", 1);
  if (
    D() &&
    !(await ask(
      "Open a new file? The current investigation and its " +
      "version history will be discarded.",
    ))
  )
    return;

  try {
    load(await f.text(), f.name);
    toast("Loaded locally — nothing was uploaded.");
  } catch (e) {
    toast(e.message, 1);
  }
  render();
}


/**
 * Generate messy demo data for tryouts.
 */
function demo() {
  let s = 7;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const n = () =>
    Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(6.283 * r());

  const L = ["Monthly", "Monthly", "Monthly", "One year", "Two year"];
  const out = [
    "CustomerID,Age,Income,Contract,MonthlyCharges," +
    "Tenure,Tickets,SignupDate,RetentionCall,Churn",
  ];
  const rows = [];

  for (let i = 0; i < 300; i++) {
    const ct = L[Math.floor(r() * 5)];
    const mc = Math.exp(4.15 + 0.5 * n());
    const tn = 1 + Math.floor(r() * 72);
    const tk = Math.floor(-Math.log(r() || 1e-9) * 1.4);
    const z =
      -1.7 + 0.012 * (mc - 60) - 0.028 * (tn - 24) +
      0.95 * (ct === "Monthly") + 0.24 * tk;
    const ch = r() < 1 / (1 + Math.exp(-z)) ? 1 : 0;
    const cv =
      r() < 0.12
        ? [ct.toLowerCase() + " ", ct.toUpperCase()][Math.floor(r() * 2)]
        : ct;

    rows.push(
      [
        1000 + i,
        r() < 0.08 ? "" : Math.round(Math.min(78, Math.max(18, 39 + 12 * n()))),
        '"$' + Math.round(25e3 + r() * 6e4).toLocaleString("en-US") + '"',
        cv, mc.toFixed(2), tn,
        r() < 0.06 ? "N/A" : tk,
        `20${20 + Math.floor(r() * 4)}-0${1 + Math.floor(r() * 9)}-1${Math.floor(r() * 9)}`,
        (ch + (r() - 0.5) * 0.05).toFixed(3),
        ch ? "Yes" : "No",
      ].join(","),
    );
  }

  [3, 9, 15].forEach((i) => rows.push(rows[i]));

  load(out.concat(rows).join("\n"), "messy_demo.csv");
  toast(
    "Demo loaded: it hides duplicates, text-numbers, messy labels, " +
    "an ID column and a leaky feature. " +
    "Set mode → Prepare for ML, target = Churn.",
  );
  render();
}
