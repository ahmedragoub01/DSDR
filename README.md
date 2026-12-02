# Dataset Doctor

An interactive CSV diagnostics, data-cleaning, visualization, and baseline ML benchmarking workbench built with **Flask + Matplotlib + HTML/CSS/vanilla JavaScript**.

All CSV parsing, statistical profiling, cleaning transformations, version branching, and baseline ML training execute **locally in your browser**. The lightweight Flask backend serves static assets, renders publication-quality Matplotlib charts on demand, and optionally proxies sanitized aggregate metadata (never raw rows) to the Groq API for copilot suggestions.

## Features

- **In-Browser Data Processing:** Drag-and-drop local CSV/TSV files (up to 200,000 rows / 60 MB) or launch the built-in messy demo dataset.
- **Full Record Inspector:** Paginated, searchable, sortable table with missing/complete/duplicate filters, row-level JSON drawer inspection, and a multi-rule conditional query builder for bulk delete, keep, replace, or set-null operations.
- **Automated Diagnostics:** Detects exact duplicates, missing values, predominantly empty columns, zero-variance features, identifier leakage candidates, numbers formatted as text, casing/whitespace inconsistencies, skewed distributions, and IQR outliers.
- **Visualization Studio (Matplotlib Backend):** Generate Scatter & Bubble (with OLS trendlines, color/size mapping, log scales), Bar & Aggregations, Line & Area, Histogram & KDE, Box, Violin, Pie & Donut, Correlation Matrix Heatmap, and 2D Hexbin plots — with live generated Python/Matplotlib code and high-DPI PNG export.
- **In-Browser ML Benchmarks:** Train a deterministic 80/20 logistic or linear regression baseline directly in JavaScript to measure predictive lift against naive majority/mean baselines before and after cleaning.
- **Version Branching & Reproducible Export:** Immutable version tree with jump/compare support, cleaned CSV download, and a generated Python/Pandas script reproducing every cleaning step.
- **Optional Groq Copilot:** Context-aware Q&A and next-step recommendations with strict allowlist sanitization (aggregate stats and column names only — raw rows are never sent) and automatic local rule-based fallback when no API key is set.

## Project Structure

```text
dataset-doctor/
├── app.py              # Flask server, security headers, API routes
├── charts.py           # Matplotlib rendering engine & Python code generator
├── db.py               # Environment config, rate limiter, sanitization helpers
├── llm.py              # Groq API integration & strict context allowlist
├── index.html          # Single-page application shell
├── static/
│   ├── css/            # Modular white-mode design tokens and styles
│   ├── img/            # Brand logo
│   └── js/             # CSV parser, profiler, ML baseline, operations, UI
├── tests/              # Automated unit & route tests
├── Procfile            # Gunicorn entrypoint for deployment
├── requirements.txt    # Python backend dependencies
└── .env.example        # Environment variable template
```

## Quick Start

### Windows (PowerShell)

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
Copy-Item .env.example .env
python app.py
```

If PowerShell blocks script execution for activating the virtual environment:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
```

### macOS / Linux

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
cp .env.example .env
python app.py
```

Then open <http://127.0.0.1:5000> in your browser.

## Configuration (`.env`)

Copy `.env.example` to `.env` and customize as needed:

| Variable | Default | Description |
| --- | --- | --- |
| `GROQ_API_KEY` | _(empty)_ | Optional Groq API key for `/api/suggest`. When omitted, local rule-based recommendations remain active. |
| `GROQ_MODEL` | `llama-3.3-70b-versatile` | Groq chat completions model ID. |
| `RATE_LIMIT_PER_10MIN` | `15` | Per-IP request cap per 10-minute window on `/api/suggest`. |
| `DAILY_CALL_CAP` | `300` | Global daily request cap on `/api/suggest`. |
| `PORT` | `5000` | Port for the Flask development server. |
| `FLASK_DEBUG` | `0` | Set to `1` to enable Flask debug mode locally. |

## Running Tests

```bash
python -m unittest discover -s tests -v
```

## Production Deployment

A `Procfile` is included for Gunicorn-based platforms:

```text
web: gunicorn app:app
```

## Privacy & Limitations

- Raw dataset rows stay in browser memory for profiling, cleaning, and baseline ML; only selected chart payloads (up to 4,000 sampled points) are sent to `/api/chart` for Matplotlib rendering, and only sanitized aggregate summaries (column names, types, missing percentages, unique counts, and history metrics) are sent to Groq when you query the copilot.
- Column names themselves may carry sensitive context — avoid sending confidential schemas to hosted LLM providers unless permitted.
- The in-browser ML baseline uses a single deterministic 80/20 split as a directional benchmark rather than cross-validated production modeling.

## License

[MIT](LICENSE)
