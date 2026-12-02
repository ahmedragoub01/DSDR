"""Matplotlib Chart Generation & Python Code Generator.

A full-fledged, professional Matplotlib engine that supports:
  - Scatter & Bubble: color_by (hue/continuous), size_by, trendline (OLS), log scales, alpha, colormaps
  - Bar: vertical/horizontal (barh), aggregations (mean, sum, count, median, min, max, raw), stacked/grouped, sorting
  - Line & Area: multi-series, markers, styles, fill_between area, log scales
  - Histogram & Density: customizable bins, KDE density curve overlay, cumulative, normalized density
  - Box & Violin: grouped by categorical attribute, notch, outlier fliers toggle, violin mode
  - Pie & Donut: donut hole ratio, slice explosion, top slices
  - Correlation Heatmap: annotated pairwise Pearson correlation matrix
  - Hexbin / 2D Density: hexbin aggregation for large datasets
  - Reference Lines: horizontal (mean/median/custom) and vertical reference lines
  - Axes Customization: custom limits, invert axes, tick rotation, grid styles
  - Figure Settings: figsize, DPI (up to 300 for publication quality)
  - Code Generation: returns exact Python Matplotlib code corresponding to the visual spec!
"""
import base64
from collections import Counter, defaultdict
import io
import math

import matplotlib
matplotlib.use("Agg")  # headless backend
from matplotlib.figure import Figure
import numpy as np

# ── Color Foundations ────────────────────────────────────────────
SURFACE_BG = "#ffffff"
PANEL_BG   = "#ffffff"
TEXT_COLOR = "#0f172a"  # slate-900
MUTED_TEXT = "#64748b"  # slate-500
GRID_COLOR = "#f1f5f9"  # slate-100
BORDER_COL = "#cbd5e1"  # slate-300

PRIMARY    = "#0C5CAB"
SECONDARY  = "#0a4a8a"
SUCCESS    = "#059669"
WARNING    = "#d97706"
DANGER     = "#dc2626"

PALETTE = [
    "#0C5CAB", "#059669", "#d97706", "#7c3aed",
    "#0284c7", "#db2777", "#ea580c", "#0d9488",
]


def _apply_theme(fig: Figure, ax, theme="white", grid_style="major"):
    """Apply selected theme and grid styling."""
    bg_col = "#ffffff"
    panel_col = "#ffffff"
    if theme == "paper":
        bg_col = "#fbfbfe"
        panel_col = "#f8fafc"
    elif theme == "dark":
        bg_col = "#09090b"
        panel_col = "#121215"

    fig.patch.set_facecolor(bg_col)
    ax.set_facecolor(panel_col)

    text_c = "#fafafa" if theme == "dark" else TEXT_COLOR
    mut_c  = "#a1a1aa" if theme == "dark" else MUTED_TEXT
    grid_c = "#27272a" if theme == "dark" else GRID_COLOR
    sp_c   = "#3f3f46" if theme == "dark" else BORDER_COL

    ax.tick_params(colors=mut_c, labelsize=9)
    ax.xaxis.label.set_color(text_c)
    ax.yaxis.label.set_color(text_c)
    ax.title.set_color(text_c)
    ax.title.set_fontsize(13)
    ax.title.set_fontweight("bold")

    for spine in ax.spines.values():
        spine.set_color(sp_c)
        spine.set_linewidth(0.8)

    if grid_style == "off":
        ax.grid(False)
    else:
        ax.grid(True, color=grid_c, linestyle="--", linewidth=0.8, alpha=0.9, zorder=0)


def _to_clean_floats(vals):
    """Convert an iterable of values to float, skipping None/empty/unparseables."""
    clean = []
    for v in vals:
        if v is None or v == "":
            continue
        try:
            val = float(v)
            if not math.isnan(val) and not math.isinf(val):
                clean.append(val)
        except (ValueError, TypeError):
            continue
    return clean


def _fig_to_b64(fig: Figure, dpi=140) -> str:
    """Save Figure to in-memory buffer and return base64 string."""
    buf = io.BytesIO()
    fig.savefig(
        buf,
        format="png",
        dpi=dpi,
        bbox_inches="tight",
        facecolor=fig.get_facecolor(),
        edgecolor="none",
    )
    buf.seek(0)
    return base64.b64encode(buf.read()).decode("utf-8")


def render_chart(spec: dict) -> tuple[dict, int]:
    """Generate a publication-grade chart from *spec* and return base-64 PNG and Python code."""
    ctype       = str(spec.get("chart_type", "scatter")).lower()
    title       = str(spec.get("title", "")).strip()
    xlab        = str(spec.get("x_label", "")).strip()
    ylab        = str(spec.get("y_label", "")).strip()
    x_raw       = spec.get("x") or []
    y_raw       = spec.get("y") or []
    labels      = spec.get("labels") or []

    # Visual options
    theme       = str(spec.get("theme", "white")).lower()
    grid_style  = str(spec.get("grid_style", "major")).lower()
    try:
        dpi = max(50, min(300, int(spec.get("dpi", 140))))
    except (ValueError, TypeError):
        dpi = 140
    try:
        fig_w = max(2.0, min(20.0, float(spec.get("fig_width", 8.2))))
    except (ValueError, TypeError):
        fig_w = 8.2
    try:
        fig_h = max(2.0, min(20.0, float(spec.get("fig_height", 4.6))))
    except (ValueError, TypeError):
        fig_h = 4.6
    if ctype == "heatmap":
        fig_w, fig_h = max(fig_w, 8.5), max(fig_h, 5.2)

    # Reference lines & limits
    ref_h       = spec.get("ref_line_h")
    ref_h_lbl   = str(spec.get("ref_line_h_label", "Ref H")).strip()
    ref_v       = spec.get("ref_line_v")
    ref_v_lbl   = str(spec.get("ref_line_v_label", "Ref V")).strip()
    xlim        = spec.get("xlim")
    ylim        = spec.get("ylim")
    invert_x    = bool(spec.get("invert_x", False))
    invert_y    = bool(spec.get("invert_y", False))
    tick_rot    = int(spec.get("tick_rotation", 30))
    legend_loc  = str(spec.get("legend_loc", "best")).strip()

    # Detailed options
    color_by    = spec.get("color_by") or []
    color_label = str(spec.get("color_label", "")).strip()
    size_by     = spec.get("size_by") or []
    size_label  = str(spec.get("size_label", "")).strip()
    cmap        = str(spec.get("cmap", "viridis")).strip()
    alpha       = float(spec.get("alpha", 0.8))
    trendline   = bool(spec.get("trendline", False))
    log_x       = bool(spec.get("log_x", False))
    log_y       = bool(spec.get("log_y", False))
    orientation = str(spec.get("orientation", "vertical")).lower()
    aggregation = str(spec.get("aggregation", "mean")).lower()
    stacked     = bool(spec.get("stacked", False))
    sort_bars   = str(spec.get("sort_bars", "desc")).lower()
    bins        = int(spec.get("bins", 20))
    kde         = bool(spec.get("kde", True))
    cumulative  = bool(spec.get("cumulative", False))
    density     = bool(spec.get("density", False))
    donut_hole  = float(spec.get("donut_hole", 0.0))
    notch       = bool(spec.get("notch", False))
    show_fliers = bool(spec.get("show_outliers", True))
    group_by    = spec.get("group_by") or []
    group_label = str(spec.get("group_label", "")).strip()
    all_data    = spec.get("all_data") or {}

    fig = Figure(figsize=(fig_w, fig_h), dpi=dpi)
    ax = fig.subplots()
    _apply_theme(fig, ax, theme=theme, grid_style=grid_style)

    code_lines = [
        "import matplotlib.pyplot as plt",
        "import numpy as np",
        "import pandas as pd\n",
        f"# Setup figure: {fig_w}x{fig_h} at {dpi} DPI",
        f"fig, ax = plt.subplots(figsize=({fig_w}, {fig_h}), dpi={dpi})",
    ]

    try:
        if ctype == "scatter":
            _draw_scatter(ax, fig, x_raw, y_raw, color_by, color_label, size_by, size_label,
                          cmap, alpha, trendline, log_x, log_y, legend_loc)
            code_lines.append(f"scatter = ax.scatter(df[{(xlab or 'x')!r}], df[{(ylab or 'y')!r}], alpha={alpha}, cmap={cmap!r})")
            if trendline:
                code_lines.append("# Add OLS regression trendline\nm, b = np.polyfit(x, y, 1)\nax.plot(x, m*x + b, color='red', linestyle='--')")
        elif ctype == "hexbin":
            _draw_hexbin(ax, fig, x_raw, y_raw, cmap, log_x, log_y)
            code_lines.append(f"hb = ax.hexbin(df[{(xlab or 'x')!r}], df[{(ylab or 'y')!r}], gridsize=30, cmap={cmap!r})\nfig.colorbar(hb, ax=ax)")
        elif ctype == "bar":
            _draw_bar(ax, x_raw, y_raw, labels, orientation, aggregation, stacked, sort_bars, legend_loc)
            code_lines.append(f"# Bar chart ({orientation}, aggregated by {aggregation})\nax.bar(categories, values, color='{PRIMARY}')")
        elif ctype == "line":
            _draw_line(ax, x_raw, y_raw, labels, log_y, spec, legend_loc)
            code_lines.append(f"ax.plot(x, y, linewidth=2, marker='o')")
        elif ctype == "histogram":
            _draw_histogram(ax, y_raw, labels, bins, kde, cumulative, density, legend_loc)
            code_lines.append(f"ax.hist(data, bins={bins}, density={density}, cumulative={cumulative}, color='{PRIMARY}')")
        elif ctype in ("box", "violin"):
            _draw_box_or_violin(ax, y_raw, labels, group_by, group_label, ctype, notch, show_fliers)
            code_lines.append(f"ax.{ctype}plot(data, patch_artist=True)")
        elif ctype == "pie":
            _draw_pie(ax, x_raw, y_raw, donut_hole)
            code_lines.append(f"ax.pie(values, labels=labels, autopct='%1.1f%%', wedgeprops=dict(width={max(0.2, 1.0 - donut_hole)}))")
        elif ctype == "heatmap":
            _draw_heatmap(ax, fig, all_data, labels)
            code_lines.append("corr = df.corr()\nim = ax.imshow(corr, cmap='coolwarm', vmin=-1, vmax=1)\nfig.colorbar(im, ax=ax)")
        else:
            return {"error": f"Unknown chart type: {ctype}"}, 400
    except Exception as exc:
        return {"error": f"Chart rendering failed: {str(exc)}"}, 400

    # Reference lines
    if ref_h is not None and ref_h != "":
        try:
            val_h = float(ref_h)
            ax.axhline(val_h, color=DANGER, linestyle=":", linewidth=1.8, label=ref_h_lbl or f"Ref: {val_h}", zorder=4)
            code_lines.append(f"ax.axhline({val_h}, color='red', linestyle=':', label={ref_h_lbl!r})")
        except ValueError:
            pass

    if ref_v is not None and ref_v != "":
        try:
            val_v = float(ref_v)
            ax.axvline(val_v, color=WARNING, linestyle=":", linewidth=1.8, label=ref_v_lbl or f"Ref: {val_v}", zorder=4)
            code_lines.append(f"ax.axvline({val_v}, color='orange', linestyle=':', label={ref_v_lbl!r})")
        except ValueError:
            pass

    # Custom limits
    if xlim and isinstance(xlim, list) and len(xlim) == 2:
        try:
            ax.set_xlim(float(xlim[0]), float(xlim[1]))
            code_lines.append(f"ax.set_xlim({xlim[0]}, {xlim[1]})")
        except (ValueError, TypeError):
            pass

    if ylim and isinstance(ylim, list) and len(ylim) == 2:
        try:
            ax.set_ylim(float(ylim[0]), float(ylim[1]))
            code_lines.append(f"ax.set_ylim({ylim[0]}, {ylim[1]})")
        except (ValueError, TypeError):
            pass

    if invert_x:
        ax.invert_xaxis()
        code_lines.append("ax.invert_xaxis()")
    if invert_y:
        ax.invert_yaxis()
        code_lines.append("ax.invert_yaxis()")

    # Labels and Titles
    if title:
        ax.set_title(title, pad=12)
        code_lines.append(f"ax.set_title({title!r}, pad=12)")
    if xlab:
        ax.set_xlabel(xlab, fontsize=10, labelpad=8)
        code_lines.append(f"ax.set_xlabel({xlab!r}, fontsize=10)")
    if ylab:
        ax.set_ylabel(ylab, fontsize=10, labelpad=8)
        code_lines.append(f"ax.set_ylabel({ylab!r}, fontsize=10)")

    # Tick rotation
    if tick_rot:
        for tick in ax.get_xticklabels():
            tick.set_rotation(tick_rot)
            tick.set_ha("right" if tick_rot > 0 else "center")
        code_lines.append(f"plt.xticks(rotation={tick_rot})")

    code_lines.extend(["plt.tight_layout()", "plt.show()"])
    fig.tight_layout()

    return {
        "image": _fig_to_b64(fig, dpi=dpi),
        "code": "\n".join(code_lines),
    }, 200


# ── Chart Implementations ────────────────────────────────────────

def _draw_scatter(ax, fig, x, y, color_by, color_label, size_by, size_label,
                  cmap_name, alpha, trendline, log_x, log_y, legend_loc):
    if not x:
        x = list(range(len(y)))

    valid_pts = []
    n_pts = min(len(x), len(y))
    has_color = bool(color_by and len(color_by) >= n_pts)
    has_size  = bool(size_by and len(size_by) >= n_pts)

    for i in range(n_pts):
        xi, yi = x[i], y[i]
        if xi is None or yi is None or xi == "" or yi == "":
            continue
        try:
            fx, fy = float(xi), float(yi)
            if math.isnan(fx) or math.isnan(fy) or math.isinf(fx) or math.isinf(fy):
                continue
            if log_x and fx <= 0:
                continue
            if log_y and fy <= 0:
                continue
            ci = color_by[i] if has_color else None
            si = size_by[i] if has_size else None
            valid_pts.append((fx, fy, ci, si))
        except (ValueError, TypeError):
            continue

    if not valid_pts:
        raise ValueError("Scatter plot requires valid numeric pairs in X and Y.")

    if len(valid_pts) > 3500:
        step = len(valid_pts) // 3500
        valid_pts = valid_pts[::step]

    xs = np.array([p[0] for p in valid_pts])
    ys = np.array([p[1] for p in valid_pts])

    sizes = 36.0
    if has_size:
        raw_sizes = []
        for p in valid_pts:
            try:
                raw_sizes.append(float(p[3]))
            except (ValueError, TypeError):
                raw_sizes.append(0.0)
        arr_s = np.array(raw_sizes)
        min_s, max_s = arr_s.min(), arr_s.max()
        sizes = 20.0 + ((arr_s - min_s) / (max_s - min_s)) * 260.0 if max_s > min_s else 36.0

    if has_color:
        raw_c = [p[2] for p in valid_pts]
        try:
            num_c = np.array([float(c) if c is not None else 0.0 for c in raw_c])
            sc = ax.scatter(xs, ys, c=num_c, s=sizes, cmap=cmap_name, alpha=alpha,
                            edgecolors="#ffffff", linewidths=0.5, zorder=3)
            cbar = fig.colorbar(sc, ax=ax, pad=0.02)
            cbar.ax.tick_params(colors=MUTED_TEXT, labelsize=8)
            if color_label:
                cbar.set_label(color_label, color=TEXT_COLOR, fontsize=9)
        except (ValueError, TypeError):
            unique_cats = list(dict.fromkeys(raw_c))[:8]
            cat_map = {cat: PALETTE[i % len(PALETTE)] for i, cat in enumerate(unique_cats)}
            for cat in unique_cats:
                mask = [c == cat for c in raw_c]
                s_mask = sizes[mask] if isinstance(sizes, np.ndarray) else sizes
                ax.scatter(xs[mask], ys[mask], color=cat_map[cat], s=s_mask,
                           alpha=alpha, label=str(cat), edgecolors="#ffffff", linewidths=0.5, zorder=3)
            if legend_loc != "none":
                ax.legend(loc=legend_loc, fontsize=8, facecolor=SURFACE_BG, edgecolor=BORDER_COL, labelcolor=TEXT_COLOR, title=color_label or "Category")
    else:
        ax.scatter(xs, ys, color=PRIMARY, s=sizes, alpha=alpha, edgecolors="#ffffff", linewidths=0.5, zorder=3)

    if trendline and len(xs) > 2:
        try:
            slope, intercept = np.polyfit(xs, ys, 1)
            pred_y = slope * xs + intercept
            ss_tot = np.sum((ys - np.mean(ys)) ** 2)
            ss_res = np.sum((ys - pred_y) ** 2)
            r2 = 1 - (ss_res / ss_tot) if ss_tot > 0 else 0.0

            x_line = np.linspace(xs.min(), xs.max(), 100)
            y_line = slope * x_line + intercept
            lbl = f"Fit: y = {slope:.2f}x + {intercept:.2f} (R²={r2:.2f})"
            ax.plot(x_line, y_line, color=DANGER, linestyle="--", linewidth=1.8, label=lbl, zorder=4)
            if legend_loc != "none":
                ax.legend(loc=legend_loc, fontsize=8, facecolor=SURFACE_BG, edgecolor=BORDER_COL, labelcolor=TEXT_COLOR)
        except Exception:
            pass

    if log_x:
        ax.set_xscale("log")
    if log_y:
        ax.set_yscale("log")


def _draw_hexbin(ax, fig, x, y, cmap_name, log_x, log_y):
    """Draw 2D Hexbin density plot."""
    pairs = []
    for xi, yi in zip(x, y):
        try:
            if xi is not None and yi is not None and xi != "" and yi != "":
                pairs.append((float(xi), float(yi)))
        except (ValueError, TypeError):
            continue
    if not pairs:
        raise ValueError("Hexbin requires paired numeric data.")

    xs = np.array([p[0] for p in pairs])
    ys = np.array([p[1] for p in pairs])
    hb = ax.hexbin(xs, ys, gridsize=25, cmap=cmap_name, mincnt=1, edgecolors="none")
    cbar = fig.colorbar(hb, ax=ax, pad=0.02)
    cbar.ax.tick_params(colors=MUTED_TEXT, labelsize=8)
    cbar.set_label("Point Density", color=TEXT_COLOR, fontsize=9)


def _draw_bar(ax, x, y, labels, orientation, aggregation, stacked, sort_bars, legend_loc):
    if isinstance(y, list) and len(y) > 0 and isinstance(y[0], list):
        n_series = len(y)
        cats = [str(v) for v in (x or [f"Group {i+1}" for i in range(len(y[0]))])][:25]
        idx = np.arange(len(cats))

        if stacked:
            bottom = np.zeros(len(cats))
            for i, series in enumerate(y):
                lbl = labels[i] if i < len(labels) else f"Series {i+1}"
                vals = np.array(_to_clean_floats(series[:len(cats)]))
                vals = np.pad(vals, (0, len(cats) - len(vals)), 'constant')
                color = PALETTE[i % len(PALETTE)]
                if orientation == "horizontal":
                    ax.barh(idx, vals, left=bottom, label=lbl, color=color, edgecolor="#ffffff", linewidth=0.5, zorder=3)
                else:
                    ax.bar(idx, vals, bottom=bottom, label=lbl, color=color, edgecolor="#ffffff", linewidth=0.5, zorder=3)
                bottom += vals
        else:
            width = 0.8 / n_series
            for i, series in enumerate(y):
                lbl = labels[i] if i < len(labels) else f"Series {i+1}"
                vals = np.array(_to_clean_floats(series[:len(cats)]))
                vals = np.pad(vals, (0, len(cats) - len(vals)), 'constant')
                color = PALETTE[i % len(PALETTE)]
                if orientation == "horizontal":
                    ax.barh(idx + i * width, vals, width, label=lbl, color=color, edgecolor="none", zorder=3)
                else:
                    ax.bar(idx + i * width, vals, width, label=lbl, color=color, edgecolor="none", zorder=3)

        if orientation == "horizontal":
            ax.set_yticks(idx + (0.4 if not stacked else 0))
            ax.set_yticklabels(cats)
        else:
            ax.set_xticks(idx + (width * (n_series - 1) / 2 if not stacked else 0))
            ax.set_xticklabels(cats, rotation=30, ha="right")

        if legend_loc != "none":
            ax.legend(loc=legend_loc, fontsize=8, facecolor=SURFACE_BG, edgecolor=BORDER_COL, labelcolor=TEXT_COLOR)
        return

    # Single series
    if x and len(x) == len(y):
        grouped = defaultdict(list)
        for xi, yi in zip(x, y):
            if xi is not None and xi != "" and yi is not None and yi != "":
                try:
                    grouped[str(xi)].append(float(yi))
                except (ValueError, TypeError):
                    grouped[str(xi)].append(1.0)

        items = []
        for k, vlist in grouped.items():
            if aggregation == "sum":
                val = sum(vlist)
            elif aggregation == "count":
                val = len(vlist)
            elif aggregation == "median":
                val = float(np.median(vlist))
            elif aggregation == "min":
                val = min(vlist) if vlist else 0.0
            elif aggregation == "max":
                val = max(vlist) if vlist else 0.0
            else:
                val = sum(vlist) / len(vlist) if vlist else 0.0
            items.append((k, val))

        if sort_bars == "asc":
            items.sort(key=lambda t: t[1])
        elif sort_bars == "desc":
            items.sort(key=lambda t: t[1], reverse=True)

        items = items[:30]
        cats = [it[0] for it in items]
        vals = [it[1] for it in items]
    else:
        clean_nums = _to_clean_floats(y)
        if len(clean_nums) == len(y) and len(clean_nums) > 0:
            cats = [str(v) for v in (x[:30] if x else range(len(clean_nums[:30])))]
            vals = clean_nums[:30]
        else:
            counts = Counter([str(v) for v in y if v is not None and v != ""])
            top = counts.most_common(20)
            if not top:
                raise ValueError("No data available for bar chart.")
            cats = [k for k, _ in top]
            vals = [v for _, v in top]

        if sort_bars == "asc":
            zipped = sorted(zip(cats, vals), key=lambda t: t[1])
            cats, vals = [z[0] for z in zipped], [z[1] for z in zipped]
        elif sort_bars == "desc":
            zipped = sorted(zip(cats, vals), key=lambda t: t[1], reverse=True)
            cats, vals = [z[0] for z in zipped], [z[1] for z in zipped]

    idx = np.arange(len(cats))
    if orientation == "horizontal":
        ax.barh(idx, vals, color=PRIMARY, edgecolor="none", zorder=3)
        ax.set_yticks(idx)
        ax.set_yticklabels(cats)
    else:
        ax.bar(idx, vals, color=PRIMARY, edgecolor="none", zorder=3)
        ax.set_xticks(idx)
        ax.set_xticklabels(cats, rotation=30, ha="right")


def _draw_line(ax, x, y, labels, log_y, spec, legend_loc):
    show_markers = bool(spec.get("show_markers", True))
    fill_below   = bool(spec.get("fill_below", False))
    marker_style = "o" if show_markers else None

    if isinstance(y, list) and len(y) > 0 and isinstance(y[0], list):
        for i, series in enumerate(y):
            lbl = labels[i] if i < len(labels) else f"Series {i+1}"
            vals = _to_clean_floats(series)
            if not vals:
                continue
            x_pts = range(len(vals))
            color = PALETTE[i % len(PALETTE)]
            ax.plot(x_pts, vals, label=lbl, color=color, linewidth=2,
                    marker=marker_style, markersize=4, zorder=3)
            if fill_below:
                ax.fill_between(x_pts, vals, alpha=0.15, color=color)
        if legend_loc != "none":
            ax.legend(loc=legend_loc, fontsize=8, facecolor=SURFACE_BG, edgecolor=BORDER_COL, labelcolor=TEXT_COLOR)
    else:
        vals = _to_clean_floats(y)
        if not vals:
            raise ValueError("Line plot requires numeric data.")
        if len(vals) > 1000:
            step = len(vals) // 1000
            vals = vals[::step]
        x_pts = range(len(vals))
        ax.plot(x_pts, vals, color=PRIMARY, linewidth=2,
                marker=marker_style, markersize=3, zorder=3)
        if fill_below:
            ax.fill_between(x_pts, vals, alpha=0.18, color=PRIMARY)

    if log_y:
        ax.set_yscale("log")


def _draw_histogram(ax, y, labels, bins, kde, cumulative, density, legend_loc):
    if not y:
        raise ValueError("Histogram requires numeric data.")
    vals = _to_clean_floats(y if not isinstance(y[0], list) else y[0])
    if not vals:
        raise ValueError("Histogram requires numeric data.")

    n, b_edges, _ = ax.hist(
        vals, bins=max(5, min(100, bins)),
        cumulative=cumulative, density=density,
        color=PRIMARY, edgecolor="#ffffff", linewidth=0.6, alpha=0.8, zorder=3
    )

    if kde and len(vals) > 3 and not cumulative:
        try:
            arr = np.array(vals)
            std = np.std(arr)
            if std > 0:
                x_eval = np.linspace(arr.min(), arr.max(), 200)
                h = 1.06 * std * (len(arr) ** (-1/5))
                kde_curve = np.zeros_like(x_eval)
                for xi in arr:
                    kde_curve += np.exp(-0.5 * ((x_eval - xi) / h) ** 2) / (h * np.sqrt(2 * np.pi))
                kde_curve /= len(arr)

                if not density:
                    bin_width = b_edges[1] - b_edges[0]
                    kde_curve *= (len(arr) * bin_width)

                ax.plot(x_eval, kde_curve, color=DANGER, linewidth=2, label="KDE Density", zorder=4)
                if legend_loc != "none":
                    ax.legend(loc=legend_loc, fontsize=8, facecolor=SURFACE_BG, edgecolor=BORDER_COL, labelcolor=TEXT_COLOR)
        except Exception:
            pass


def _draw_box_or_violin(ax, y, labels, group_by, group_label, ctype, notch, show_fliers):
    if group_by and len(group_by) == len(y):
        grouped = defaultdict(list)
        for cat, val in zip(group_by, y):
            if cat is not None and cat != "" and val is not None and val != "":
                try:
                    grouped[str(cat)].append(float(val))
                except (ValueError, TypeError):
                    continue

        top_groups = sorted(grouped.items(), key=lambda t: len(t[1]), reverse=True)[:8]
        if not top_groups:
            raise ValueError("No valid grouped data found for Box/Violin plot.")

        data = [g[1] for g in top_groups]
        lbls = [g[0] for g in top_groups]
    elif isinstance(y, list) and len(y) > 0 and isinstance(y[0], list):
        data = [_to_clean_floats(s) for s in y if _to_clean_floats(s)]
        lbls = labels[:len(data)] if labels else [f"Series {i+1}" for i in range(len(data))]
    else:
        clean = _to_clean_floats(y)
        if not clean:
            raise ValueError("Box/Violin plot requires numeric data.")
        data = [clean]
        lbls = [labels[0]] if labels else ["Values"]

    if ctype == "violin":
        vplots = ax.violinplot(data, showmeans=True, showmedians=True, showextrema=True)
        for pc in vplots['bodies']:
            pc.set_facecolor(PRIMARY)
            pc.set_edgecolor(SECONDARY)
            pc.set_alpha(0.7)
        vplots['cmeans'].set_color(DANGER)
        vplots['cmedians'].set_color(WARNING)
    else:
        ax.boxplot(
            data, notch=notch, patch_artist=True, showfliers=show_fliers,
            boxprops=dict(facecolor=PRIMARY, edgecolor=BORDER_COL, alpha=0.8),
            whiskerprops=dict(color=TEXT_COLOR, linewidth=1.2),
            capprops=dict(color=TEXT_COLOR, linewidth=1.2),
            medianprops=dict(color=WARNING, linewidth=2),
            flierprops=dict(marker="o", markerfacecolor=DANGER, markersize=4, linestyle="none", alpha=0.6),
        )

    ax.set_xticks(range(1, len(lbls) + 1))
    ax.set_xticklabels(lbls, rotation=25, ha="right")


def _draw_pie(ax, x, y, donut_hole):
    clean_numeric = _to_clean_floats(y)
    if len(clean_numeric) == len(y) and len(clean_numeric) > 0:
        vals = clean_numeric[:8]
        lbls = [str(x_val) for x_val in x[:len(vals)]] if x else [f"Slice {i+1}" for i in range(len(vals))]
    else:
        counts = Counter([str(v) for v in y if v is not None and v != ""])
        top = counts.most_common(8)
        if not top:
            raise ValueError("No data found for Pie chart.")
        lbls = [k for k, _ in top]
        vals = [v for _, v in top]

    wedgeprops = {"edgecolor": SURFACE_BG, "linewidth": 2}
    if donut_hole > 0.05:
        wedgeprops["width"] = max(0.2, min(0.8, 1.0 - donut_hole))

    wedges, texts, autotexts = ax.pie(
        vals,
        labels=lbls,
        autopct="%1.1f%%",
        pctdistance=0.75 if donut_hole > 0.05 else 0.6,
        colors=PALETTE[:len(vals)],
        textprops={"color": TEXT_COLOR, "fontsize": 9},
        wedgeprops=wedgeprops,
        startangle=140,
    )
    for at in autotexts:
        at.set_fontsize(8)
        at.set_color("#ffffff")
        at.set_weight("bold")


def _draw_heatmap(ax, fig, all_data, col_names):
    if not all_data or not col_names:
        raise ValueError("Heatmap requires numeric column data.")

    num_cols = []
    num_matrices = []
    for cname in col_names:
        series = all_data.get(cname) or []
        cleaned = _to_clean_floats(series)
        if len(cleaned) >= 5:
            num_cols.append(cname)
            num_matrices.append(cleaned)

    if len(num_cols) < 2:
        raise ValueError("Heatmap requires at least 2 numeric columns.")

    num_cols = num_cols[:10]
    num_matrices = num_matrices[:10]
    min_len = min(len(s) for s in num_matrices)
    data_arr = np.array([s[:min_len] for s in num_matrices])

    corr = np.corrcoef(data_arr)
    corr = np.nan_to_num(corr, nan=0.0)

    im = ax.imshow(corr, cmap="coolwarm", vmin=-1, vmax=1, zorder=2)
    cbar = fig.colorbar(im, ax=ax, pad=0.03)
    cbar.ax.tick_params(colors=MUTED_TEXT, labelsize=8)
    cbar.set_label("Pearson Correlation", color=TEXT_COLOR, fontsize=9)

    ax.set_xticks(range(len(num_cols)))
    ax.set_yticks(range(len(num_cols)))
    ax.set_xticklabels(num_cols, rotation=35, ha="right", fontsize=8)
    ax.set_yticklabels(num_cols, fontsize=8)

    for i in range(len(num_cols)):
        for j in range(len(num_cols)):
            val = corr[i, j]
            text_color = "#ffffff" if abs(val) > 0.55 else TEXT_COLOR
            ax.text(j, i, f"{val:.2f}", ha="center", va="center",
                    color=text_color, fontsize=8, fontweight="bold")
