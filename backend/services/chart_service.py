"""
Server-side chart rendering helpers for image/PDF export.

The frontend still renders interactive Plotly charts client-side, but these
helpers allow the backend to generate static chart images when a PDF export or
server-rendered report is needed.
"""

import base64
import math
from html import escape
from typing import Any, Dict, Iterable, List, Sequence

import plotly.graph_objects as go
import plotly.io as pio

MAX_SCORE = 5.0
DEFAULT_IMAGE_FORMAT = "png"
DEFAULT_SCALE = 2
DEFAULT_RADAR_WIDTH = 960
DEFAULT_RADAR_HEIGHT = 720
DEFAULT_CLASS_WIDTH = 1100
DEFAULT_CLASS_HEIGHT = 680


def _coerce_labels(values: Iterable[Any]) -> List[str]:
    labels: List[str] = []
    for value in values or []:
        label = str(value or "").strip()
        if label:
            labels.append(label)
    return labels


def _coerce_scores(values: Iterable[Any], *, limit: int | None = None) -> List[float]:
    scores: List[float] = []
    for value in values or []:
        try:
            numeric = float(value)
        except (TypeError, ValueError):
            numeric = 0.0
        scores.append(max(0.0, min(MAX_SCORE, numeric)))

    if limit is None:
        return scores
    return scores[:limit]


def _color_for_percentage(percentage: float) -> str:
    if percentage >= 70:
        return "#1D9E75"
    if percentage >= 50:
        return "#EF9F27"
    return "#E24B4A"


def _ensure_closed(values: Sequence[Any]) -> List[Any]:
    seq = list(values or [])
    if len(seq) < 2:
        return seq
    return [*seq, seq[0]]


def _image_data_uri(
    fig: go.Figure,
    *,
    image_format: str = DEFAULT_IMAGE_FORMAT,
    width: int,
    height: int,
    scale: int = DEFAULT_SCALE,
) -> str:
    image_bytes = pio.to_image(
        fig,
        format=image_format,
        width=width,
        height=height,
        scale=scale,
    )
    encoded = base64.b64encode(image_bytes).decode("ascii")
    mime_type = "image/svg+xml" if image_format == "svg" else f"image/{image_format}"
    return f"data:{mime_type};base64,{encoded}"


def _svg_data_uri(svg_markup: str) -> str:
    encoded = base64.b64encode(svg_markup.encode("utf-8")).decode("ascii")
    return f"data:image/svg+xml;base64,{encoded}"


def _build_radar_chart_svg(
    student_name: str,
    labels: Sequence[str],
    actual_scores: Sequence[float],
    reference_scores: Sequence[float],
    threshold_scores: Sequence[float],
    *,
    title: str,
    width: int,
    height: int,
) -> str:
    center_x = width / 2
    center_y = height / 2 + 28
    radius = min(width, height) * 0.29
    angle_step = (2 * math.pi) / len(labels)
    start_angle = -math.pi / 2
    global_pct = (
        sum(actual_scores) / sum(reference_scores) * 100
        if reference_scores and sum(reference_scores) > 0
        else 0.0
    )
    accent_color = _color_for_percentage(global_pct)

    def point(score: float, index: int) -> tuple[float, float]:
        ratio = 0.0 if MAX_SCORE <= 0 else max(0.0, min(1.0, score / MAX_SCORE))
        angle = start_angle + index * angle_step
        x = center_x + math.cos(angle) * radius * ratio
        y = center_y + math.sin(angle) * radius * ratio
        return x, y

    def polygon_points(values: Sequence[float]) -> str:
        points = []
        for index, score in enumerate(values):
            x, y = point(score, index)
            points.append(f"{x:.2f},{y:.2f}")
        return " ".join(points)

    svg_parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">',
        '<rect width="100%" height="100%" fill="white"/>',
        f'<text x="36" y="42" font-size="24" font-weight="700" fill="#1A1640">{escape(title)}</text>',
        f'<text x="36" y="68" font-size="14" fill="{accent_color}">Score global : {global_pct:.1f}%</text>',
    ]

    for level in range(1, 6):
        level_ratio = level / MAX_SCORE
        level_points = []
        for index in range(len(labels)):
            angle = start_angle + index * angle_step
            x = center_x + math.cos(angle) * radius * level_ratio
            y = center_y + math.sin(angle) * radius * level_ratio
            level_points.append(f"{x:.2f},{y:.2f}")
        svg_parts.append(
            f'<polygon points="{" ".join(level_points)}" fill="none" stroke="#E8E8F0" stroke-width="1"/>'
        )

    for index, label in enumerate(labels):
        angle = start_angle + index * angle_step
        axis_x = center_x + math.cos(angle) * radius
        axis_y = center_y + math.sin(angle) * radius
        text_x = center_x + math.cos(angle) * (radius + 34)
        text_y = center_y + math.sin(angle) * (radius + 34)
        anchor = "middle"
        if math.cos(angle) > 0.25:
            anchor = "start"
        elif math.cos(angle) < -0.25:
            anchor = "end"

        svg_parts.append(
            f'<line x1="{center_x:.2f}" y1="{center_y:.2f}" x2="{axis_x:.2f}" y2="{axis_y:.2f}" '
            'stroke="#E8E8F0" stroke-width="1"/>'
        )
        svg_parts.append(
            f'<text x="{text_x:.2f}" y="{text_y:.2f}" text-anchor="{anchor}" font-size="12" fill="#555555">'
            f"{escape(label)}</text>"
        )

    for tick in range(1, 6):
        tick_y = center_y - radius * (tick / MAX_SCORE)
        svg_parts.append(
            f'<text x="{center_x + 8:.2f}" y="{tick_y:.2f}" font-size="10" fill="#8A8A99">{tick}</text>'
        )

    svg_parts.append(
        f'<polygon points="{polygon_points(reference_scores)}" fill="#E24B4A" fill-opacity="0.06" '
        'stroke="#E24B4A" stroke-width="1.5" stroke-dasharray="5 5"/>'
    )
    if threshold_scores:
        svg_parts.append(
            f'<polygon points="{polygon_points(threshold_scores)}" fill="none" '
            'stroke="#F59E0B" stroke-width="2" stroke-dasharray="8 6"/>'
        )
    svg_parts.append(
        f'<polygon points="{polygon_points(actual_scores)}" fill="#534AB7" fill-opacity="0.18" '
        f'stroke="{accent_color}" stroke-width="3"/>'
    )

    legend_y = height - 34
    svg_parts.extend(
        [
            '<line x1="36" y1="{0}" x2="64" y2="{0}" stroke="#E24B4A" stroke-width="2" stroke-dasharray="5 5"/>'.format(legend_y),
            f'<text x="72" y="{legend_y + 4}" font-size="11" fill="#555555">Référence max</text>',
            f'<line x1="190" y1="{legend_y}" x2="218" y2="{legend_y}" stroke="{accent_color}" stroke-width="3"/>',
            f'<text x="226" y="{legend_y + 4}" font-size="11" fill="#555555">{escape(student_name or "Élève")}</text>',
        ]
    )
    if threshold_scores:
        svg_parts.extend(
            [
                '<line x1="340" y1="{0}" x2="368" y2="{0}" stroke="#F59E0B" stroke-width="2" stroke-dasharray="8 6"/>'.format(legend_y),
                f'<text x="376" y="{legend_y + 4}" font-size="11" fill="#555555">Seuil attendu</text>',
            ]
        )

    svg_parts.append("</svg>")
    return _svg_data_uri("".join(svg_parts))


def _build_class_comparison_chart_svg(
    class_key: str,
    rows: Sequence[Dict[str, Any]],
    *,
    width: int,
    height: int,
) -> str:
    left = 210
    right = 90
    top = 120
    bottom = 60
    plot_width = width - left - right
    plot_height = height - top - bottom
    row_height = plot_height / max(len(rows), 1)
    average_pct = sum(row["percentage"] for row in rows) / len(rows)
    eligible_count = sum(1 for row in rows if row["promotion_eligible"])

    def x_from_pct(value: float) -> float:
        return left + (max(0.0, min(100.0, value)) / 100.0) * plot_width

    svg_parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">',
        '<rect width="100%" height="100%" fill="white"/>',
        f'<text x="36" y="42" font-size="24" font-weight="700" fill="#1A1640">{escape(f"Comparaison de classe — {class_key}")}</text>',
        f'<text x="36" y="68" font-size="14" fill="#4B5563">Moyenne de classe : {average_pct:.1f}% • Seuil atteint : {eligible_count}/{len(rows)}</text>',
    ]

    for tick in range(0, 101, 20):
        tick_x = x_from_pct(tick)
        svg_parts.append(
            f'<line x1="{tick_x:.2f}" y1="{top}" x2="{tick_x:.2f}" y2="{height - bottom}" stroke="#E8E8F0" stroke-width="1"/>'
        )
        svg_parts.append(
            f'<text x="{tick_x:.2f}" y="{height - bottom + 22}" text-anchor="middle" font-size="10" fill="#8A8A99">{tick}%</text>'
        )

    average_x = x_from_pct(average_pct)
    svg_parts.append(
        f'<line x1="{average_x:.2f}" y1="{top}" x2="{average_x:.2f}" y2="{height - bottom}" '
        'stroke="#534AB7" stroke-width="2" stroke-dasharray="8 6"/>'
    )

    for index, row in enumerate(rows):
        row_y = top + index * row_height + row_height / 2
        bar_height = min(22, row_height * 0.56)
        bar_top = row_y - bar_height / 2
        bar_x = x_from_pct(row["percentage"])
        bar_width = max(0.0, bar_x - left)
        color = _color_for_percentage(row["percentage"])
        status = "Seuil atteint" if row["promotion_eligible"] else "Sous le seuil"

        svg_parts.append(
            f'<text x="{left - 12}" y="{row_y - 4:.2f}" text-anchor="end" font-size="12" font-weight="600" fill="#333333">{escape(row["name"])}</text>'
        )
        svg_parts.append(
            f'<text x="{left - 12}" y="{row_y + 12:.2f}" text-anchor="end" font-size="10" fill="#8A8A99">{status}</text>'
        )
        svg_parts.append(
            f'<rect x="{left}" y="{bar_top:.2f}" width="{plot_width}" height="{bar_height:.2f}" rx="6" fill="#F3F4F6"/>'
        )
        svg_parts.append(
            f'<rect x="{left}" y="{bar_top:.2f}" width="{bar_width:.2f}" height="{bar_height:.2f}" rx="6" fill="{color}"/>'
        )
        svg_parts.append(
            f'<text x="{min(width - right + 10, bar_x + 8):.2f}" y="{row_y + 4:.2f}" font-size="11" font-weight="700" fill="{color}">{row["percentage"]:.1f}%</text>'
        )

    svg_parts.append("</svg>")
    return _svg_data_uri("".join(svg_parts))


def build_radar_chart(
    student_name: str,
    categories: List[str],
    scores: List[float],
    **kwargs,
) -> str:
    """
    Render a static radar chart image and return it as a base64 data URI.

    Supported kwargs:
    - max_scores / reference_scores: optional sequence of reference maxima
    - threshold_scores / required_scores: optional expected threshold line
    - title: custom chart title
    - image_format: png | jpg | webp | svg | pdf
    - width / height / scale: Plotly export sizing options
    """
    labels = _coerce_labels(categories)
    actual_scores = _coerce_scores(scores, limit=len(labels))
    if not labels or not actual_scores:
        return ""

    point_count = min(len(labels), len(actual_scores))
    labels = labels[:point_count]
    actual_scores = actual_scores[:point_count]

    reference_input = kwargs.get("max_scores") or kwargs.get("reference_scores")
    reference_scores = _coerce_scores(reference_input, limit=point_count) if reference_input else []
    if len(reference_scores) != point_count:
        reference_scores = [MAX_SCORE] * point_count

    threshold_input = kwargs.get("threshold_scores") or kwargs.get("required_scores")
    threshold_scores = _coerce_scores(threshold_input, limit=point_count) if threshold_input else []
    has_threshold_trace = len(threshold_scores) == point_count

    closed_labels = _ensure_closed(labels)
    closed_actual = _ensure_closed(actual_scores)
    closed_reference = _ensure_closed(reference_scores)
    closed_threshold = _ensure_closed(threshold_scores) if has_threshold_trace else []

    global_pct = (
        sum(actual_scores) / sum(reference_scores) * 100
        if reference_scores and sum(reference_scores) > 0
        else 0.0
    )
    accent_color = _color_for_percentage(global_pct)
    title = kwargs.get("title") or f"Profil de compétences — {student_name}"

    fig = go.Figure()
    fig.add_trace(
        go.Scatterpolar(
            r=closed_reference,
            theta=closed_labels,
            fill="toself",
            name="Référence max",
            line={"color": "#E24B4A", "width": 1.5, "dash": "dot"},
            fillcolor="rgba(226,75,74,0.06)",
            hovertemplate="<b>%{theta}</b><br>Maximum : %{r}/5<extra></extra>",
        )
    )
    if has_threshold_trace:
        fig.add_trace(
            go.Scatterpolar(
                r=closed_threshold,
                theta=closed_labels,
                fill="none",
                name="Seuil attendu",
                line={"color": "#F59E0B", "width": 2, "dash": "dash"},
                hovertemplate="<b>%{theta}</b><br>Seuil : %{r}/5<extra></extra>",
            )
        )
    fig.add_trace(
        go.Scatterpolar(
            r=closed_actual,
            theta=closed_labels,
            fill="toself",
            name=student_name or "Élève",
            line={"color": accent_color, "width": 3},
            fillcolor="rgba(83,74,183,0.18)",
            hovertemplate="<b>%{theta}</b><br>Score : %{r}/5<extra></extra>",
        )
    )

    fig.update_layout(
        title={
            "text": title,
            "x": 0.03,
            "xanchor": "left",
            "font": {"size": 22, "color": "#1A1640"},
        },
        showlegend=True,
        legend={
            "orientation": "h",
            "yanchor": "bottom",
            "y": 1.08,
            "xanchor": "right",
            "x": 1,
            "font": {"size": 11},
        },
        paper_bgcolor="white",
        plot_bgcolor="white",
        margin={"l": 70, "r": 70, "t": 120, "b": 70},
        annotations=[
            {
                "text": f"Score global : {global_pct:.1f}%",
                "xref": "paper",
                "yref": "paper",
                "x": 0.03,
                "y": 1.02,
                "showarrow": False,
                "font": {"size": 14, "color": accent_color},
            }
        ],
        polar={
            "bgcolor": "white",
            "radialaxis": {
                "visible": True,
                "range": [0, MAX_SCORE],
                "tickvals": [1, 2, 3, 4, 5],
                "ticktext": ["1", "2", "3", "4", "5"],
                "gridcolor": "#E8E8F0",
                "linecolor": "#E8E8F0",
                "tickfont": {"size": 10, "color": "#8A8A99"},
            },
            "angularaxis": {
                "gridcolor": "#E8E8F0",
                "linecolor": "#E8E8F0",
                "tickfont": {"size": 11, "color": "#555555"},
            },
        },
    )

    image_format = kwargs.get("image_format", DEFAULT_IMAGE_FORMAT)
    width = int(kwargs.get("width", DEFAULT_RADAR_WIDTH))
    height = int(kwargs.get("height", DEFAULT_RADAR_HEIGHT))
    scale = int(kwargs.get("scale", DEFAULT_SCALE))

    try:
        return _image_data_uri(
            fig,
            image_format=image_format,
            width=width,
            height=height,
            scale=scale,
        )
    except Exception:
        return _build_radar_chart_svg(
            student_name,
            labels,
            actual_scores,
            reference_scores,
            threshold_scores if has_threshold_trace else [],
            title=title,
            width=width,
            height=height,
        )


def build_class_comparison_chart(class_key: str, student_results: List[Dict]) -> str:
    """
    Render a static class comparison chart image and return it as a base64 data URI.

    Expected entries look like the class evaluation payload:
    {
        "student": {"name": "..."},
        "result": {"percentage": 72.4, "promotion_eligible": True}
    }
    """
    rows: List[Dict[str, Any]] = []
    for entry in student_results or []:
        student = entry.get("student") if isinstance(entry, dict) else None
        result = entry.get("result") if isinstance(entry, dict) else None

        name = ""
        if isinstance(student, dict):
            name = str(student.get("name") or "").strip()
        if not name and isinstance(entry, dict):
            name = str(entry.get("student_name") or entry.get("name") or "").strip()
        if not name:
            continue

        percentage_raw = 0.0
        promotion_eligible = False
        if isinstance(result, dict):
            percentage_raw = result.get("percentage", 0.0)
            promotion_eligible = bool(result.get("promotion_eligible"))
        elif isinstance(entry, dict):
            percentage_raw = entry.get("percentage", 0.0)
            promotion_eligible = bool(entry.get("promotion_eligible"))

        try:
            percentage = max(0.0, min(100.0, float(percentage_raw)))
        except (TypeError, ValueError):
            percentage = 0.0

        rows.append(
            {
                "name": name,
                "percentage": percentage,
                "promotion_eligible": promotion_eligible,
            }
        )

    if not rows:
        return ""

    rows.sort(key=lambda item: item["percentage"], reverse=True)
    names = [row["name"] for row in rows]
    percentages = [row["percentage"] for row in rows]
    colors = [_color_for_percentage(value) for value in percentages]
    average_pct = sum(percentages) / len(percentages)
    eligible_count = sum(1 for row in rows if row["promotion_eligible"])

    fig = go.Figure(
        data=[
            go.Bar(
                x=percentages,
                y=names,
                orientation="h",
                marker={"color": colors, "line": {"color": "#FFFFFF", "width": 1}},
                text=[f"{value:.1f}%" for value in percentages],
                textposition="outside",
                hovertemplate="<b>%{y}</b><br>Score global : %{x:.1f}%<extra></extra>",
            )
        ]
    )

    fig.update_layout(
        title={
            "text": f"Comparaison de classe — {class_key}",
            "x": 0.03,
            "xanchor": "left",
            "font": {"size": 22, "color": "#1A1640"},
        },
        paper_bgcolor="white",
        plot_bgcolor="white",
        margin={"l": 160, "r": 80, "t": 120, "b": 70},
        showlegend=False,
        xaxis={
            "title": "Score global (%)",
            "range": [0, max(100, max(percentages) + 8)],
            "gridcolor": "#E8E8F0",
            "zerolinecolor": "#E8E8F0",
        },
        yaxis={
            "title": "",
            "autorange": "reversed",
            "tickfont": {"size": 11, "color": "#444444"},
        },
        annotations=[
            {
                "text": f"Moyenne de classe : {average_pct:.1f}% • Seuil atteint : {eligible_count}/{len(rows)}",
                "xref": "paper",
                "yref": "paper",
                "x": 0.03,
                "y": 1.02,
                "showarrow": False,
                "font": {"size": 14, "color": "#4B5563"},
            }
        ],
        shapes=[
            {
                "type": "line",
                "xref": "x",
                "yref": "paper",
                "x0": average_pct,
                "x1": average_pct,
                "y0": 0,
                "y1": 1,
                "line": {"color": "#534AB7", "width": 2, "dash": "dash"},
            }
        ],
    )

    dynamic_height = max(DEFAULT_CLASS_HEIGHT, 120 + len(rows) * 42)
    try:
        return _image_data_uri(
            fig,
            image_format=DEFAULT_IMAGE_FORMAT,
            width=DEFAULT_CLASS_WIDTH,
            height=dynamic_height,
            scale=DEFAULT_SCALE,
        )
    except Exception:
        return _build_class_comparison_chart_svg(
            class_key,
            rows,
            width=DEFAULT_CLASS_WIDTH,
            height=dynamic_height,
        )
