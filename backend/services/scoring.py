"""
Core scoring engine.
Computes score attainment against Excel-defined criterion thresholds,
and handles GS-Finale specialization comparison.
"""

from typing import List, Dict

SCORE_LABELS = {
    1: "très insuffisant",
    2: "insuffisant",
    3: "moyen",
    4: "bon",
    5: "Excellent",
}

def _resolve_target_score(criterion: Dict) -> int:
    raw_target = criterion.get("target_score", criterion.get("weight", 0))
    try:
        target_score = int(raw_target)
    except (TypeError, ValueError):
        target_score = 0
    return max(0, min(5, target_score))


def compute_weighted_score(
    scores: Dict[int, int],  # criterion_id -> score given by the evaluator (1-5)
    criteria: List[Dict],
) -> Dict:
    """
    Uses the Excel score column as the expected threshold for each criterion.

    Returns:
    {
        total_score: float,
        required_score: float,
        max_possible: float,
        percentage: float,                 # achieved score vs 5/5 on all criteria
        avg_score: float,                  # achieved average on 5
        required_avg_score: float,         # expected average from Excel
        threshold_attainment_pct: float,   # achieved total vs required total
        criteria_met: int,
        criteria_count: int,
        by_category: {
            category: {
                score,
                required_score,
                max,
                pct,
                avg,
                required_avg,
                threshold_attainment_pct,
                criteria_met,
                criteria_count,
                threshold_met,
            }
        },
        promotion_eligible: bool,
    }
    """
    total_score = 0.0
    total_required = 0.0
    total_max = 0.0
    criteria_met = 0
    by_category: Dict[str, Dict] = {}

    for crit in criteria:
        cid = crit["id"]
        target_score = _resolve_target_score(crit)
        score = int(scores.get(cid, 0) or 0)
        score = max(0, min(5, score))
        cat = crit["category"]

        total_score += score
        total_required += target_score
        total_max += 5
        if score >= target_score:
            criteria_met += 1

        if cat not in by_category:
            by_category[cat] = {
                "score": 0.0,
                "required_score": 0.0,
                "max": 0.0,
                "criteria_met": 0,
                "criteria_count": 0,
            }

        by_category[cat]["score"] += score
        by_category[cat]["required_score"] += target_score
        by_category[cat]["max"] += 5
        by_category[cat]["criteria_count"] += 1
        if score >= target_score:
            by_category[cat]["criteria_met"] += 1

    criteria_count = len(criteria)
    percentage = (total_score / total_max * 100) if total_max > 0 else 0
    avg_score = (total_score / criteria_count) if criteria_count > 0 else 0
    required_avg_score = (total_required / criteria_count) if criteria_count > 0 else 0
    threshold_attainment_pct = (total_score / total_required * 100) if total_required > 0 else 0

    for cat, vals in by_category.items():
        criteria_in_cat = vals["criteria_count"]
        vals["pct"] = (vals["score"] / vals["max"] * 100) if vals["max"] > 0 else 0
        vals["avg"] = (vals["score"] / criteria_in_cat) if criteria_in_cat > 0 else 0
        vals["required_avg"] = (
            vals["required_score"] / criteria_in_cat if criteria_in_cat > 0 else 0
        )
        vals["threshold_attainment_pct"] = (
            vals["score"] / vals["required_score"] * 100
            if vals["required_score"] > 0 else 0
        )
        vals["threshold_met"] = vals["score"] >= vals["required_score"]

    return {
        "total_score": round(total_score, 2),
        "required_score": round(total_required, 2),
        "max_possible": round(total_max, 2),
        "percentage": round(percentage, 1),
        "avg_score": round(avg_score, 2),
        "required_avg_score": round(required_avg_score, 2),
        "threshold_attainment_pct": round(threshold_attainment_pct, 1),
        "threshold_gap": round(total_score - total_required, 2),
        "criteria_met": criteria_met,
        "criteria_count": criteria_count,
        "by_category": by_category,
        "promotion_eligible": total_score >= total_required if total_required > 0 else False,
    }


def compute_specialization_scores(
    scores: Dict[int, int],
    criteria: List[Dict],
) -> Dict[str, float]:
    """
    For GS-Finale only.
    Groups criteria by specialization and computes avg score per domain.
    Returns: {"Chocolat": 3.4, "Faux bijoux": 4.1, "Pâtisserie": 2.8}
    """
    spec_scores: Dict[str, List[float]] = {}

    for crit in criteria:
        spec = crit.get("specialization")
        if not spec:
            continue
        cid = crit["id"]
        score = scores.get(cid, 0)
        spec_scores.setdefault(spec, []).append(score)

    return {
        spec: round(sum(vals) / len(vals), 2)
        for spec, vals in spec_scores.items()
        if vals
    }


def get_recommended_specialization(spec_scores: Dict[str, float]) -> str | None:
    if not spec_scores:
        return None
    return max(spec_scores, key=spec_scores.get)


def rank_students(student_results: List[Dict]) -> List[Dict]:
    """Sort students by percentage descending, add rank field."""
    sorted_results = sorted(
        student_results,
        key=lambda x: x.get("result", {}).get("percentage", 0),
        reverse=True,
    )
    for i, s in enumerate(sorted_results):
        s["rank"] = i + 1
    return sorted_results
