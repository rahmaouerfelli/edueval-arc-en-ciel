import asyncio

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel
from typing import Dict, List, Optional

from config import settings
from services.excel_parser import get_criteria_for_class
from services.persistence import (
    get_evaluation_detail,
    get_student_by_id,
    list_class_evaluation_batches,
    list_student_evaluation_history,
    save_class_evaluation_batch,
    save_individual_evaluation,
)
from services.scoring import (
    compute_weighted_score,
    compute_specialization_scores,
    get_recommended_specialization,
    rank_students,
)
from services.ai_service import (
    generate_student_report,
    generate_chart_explanation,
    generate_class_summary,
    generate_orientation_recommendation,
)

router = APIRouter(prefix="/eval", tags=["evaluation"])
INDIVIDUAL_AI_TIMEOUT_SECONDS = settings.individual_ai_timeout_seconds

class StudentEvalRequest(BaseModel):
    student_id: str
    class_key: str
    scores: Dict[int, int]
    teacher_id: Optional[str] = None
    persist: bool = True
    orientation_only: bool = False


class ClassEvalRequest(BaseModel):
    class_key: str
    evaluations: List[StudentEvalRequest]
    teacher_id: Optional[str] = None
    persist: bool = True


async def _safe_ai_text(coro, unavailable_message: str) -> str:
    try:
        return await asyncio.wait_for(coro, timeout=INDIVIDUAL_AI_TIMEOUT_SECONDS)
    except asyncio.TimeoutError:
        return (
            f"{unavailable_message} : delai depasse "
            f"({INDIVIDUAL_AI_TIMEOUT_SECONDS}s)."
        )
    except Exception as e:
        return f"{unavailable_message} : {str(e)}"


@router.get("/criteria/{class_key}")
def get_criteria(class_key: str):
    from services.excel_parser import SHEET_MAP
    if class_key not in SHEET_MAP:
        raise HTTPException(
            status_code=404,
            detail=f"Classe '{class_key}' inconnue. Classes valides : {list(SHEET_MAP.keys())}"
        )
    criteria = get_criteria_for_class(class_key)
    if not criteria:
        raise HTTPException(
            status_code=500,
            detail=f"Aucun critère chargé pour '{class_key}'. Vérifiez le fichier Excel."
        )
    return {"class_key": class_key, "criteria": criteria}


@router.post("/individual")
async def evaluate_individual(req: StudentEvalRequest):
    student = get_student_by_id(req.student_id)
    if not student:
        raise HTTPException(404, "Élève introuvable")

    criteria = get_criteria_for_class(req.class_key)
    if not criteria:
        raise HTTPException(404, "Critères introuvables")

    result = compute_weighted_score(req.scores, criteria)

    # Radar data — per category avg vs max (5)
    categories = list(result["by_category"].keys())
    student_scores = [round(result["by_category"][c]["avg"], 2) for c in categories]
    max_scores = [5.0] * len(categories)

    # GS-Finale specialization
    spec_data = None
    spec_scores = None
    recommended = None
    orientation_task = None
    orientation_only = req.class_key == "GS-FINALE" and req.orientation_only
    if req.class_key == "GS-FINALE":
        spec_scores = compute_specialization_scores(req.scores, criteria)
        recommended = get_recommended_specialization(spec_scores)

        orientation_task = _safe_ai_text(
            generate_orientation_recommendation(
                student["name"], spec_scores, recommended
            ),
            "⚠ Recommandation indisponible",
        )

    ai_report_task = None
    chart_explanation_task = None
    if not orientation_only:
        ai_report_task = _safe_ai_text(
            generate_student_report(student, result, criteria, req.scores),
            "⚠ Rapport IA indisponible",
        )
        chart_explanation_task = _safe_ai_text(
            generate_chart_explanation(
                student["name"], categories, student_scores, result
            ),
            "⚠ Interprétation indisponible",
        )

    if orientation_task is not None:
        if orientation_only:
            ai_report = ""
            chart_explanation = ""
            orient_report = await orientation_task
        else:
            ai_report, chart_explanation, orient_report = await asyncio.gather(
                ai_report_task,
                chart_explanation_task,
                orientation_task,
            )
        spec_data = {
            "scores": spec_scores,
            "recommended": recommended,
            "report": orient_report,
        }
    else:
        ai_report, chart_explanation = await asyncio.gather(
            ai_report_task,
            chart_explanation_task,
        )

    radar = {
        "categories": categories,
        "student_scores": student_scores,
        "max_scores": max_scores,
    }
    evaluation_id = None
    if req.persist:
        evaluation_id = save_individual_evaluation(
            student=student,
            class_key=req.class_key,
            criteria=criteria,
            scores=req.scores,
            result=result,
            radar=radar,
            chart_explanation=chart_explanation,
            ai_report=ai_report,
            specialization=spec_data,
            teacher_id=req.teacher_id,
        )

    return {
        "evaluation_id": evaluation_id,
        "student": student,
        "result": result,
        "radar": radar,
        "chart_explanation": chart_explanation,
        "ai_report": ai_report,
        "specialization": spec_data,
        "promotion_eligible": result["promotion_eligible"],
    }


@router.post("/class")
async def evaluate_class(req: ClassEvalRequest):
    criteria = get_criteria_for_class(req.class_key)
    if not criteria:
        raise HTTPException(404, "Critères introuvables")

    student_results = []

    for eval_req in req.evaluations:
        student = get_student_by_id(eval_req.student_id)
        if not student:
            continue
        result = compute_weighted_score(eval_req.scores, criteria)
        categories = list(result["by_category"].keys())
        student_scores = [round(result["by_category"][c]["avg"], 2) for c in categories]

        student_results.append({
            "student": student,
            "result": result,
            "radar": {
                "categories": categories,
                "student_scores": student_scores,
                "max_scores": [5.0] * len(categories),
            },
            "scores": eval_req.scores,
        })

    ranked = rank_students(student_results)
    class_average = (
        sum(r["result"]["percentage"] for r in ranked) / len(ranked)
        if ranked else 0
    )

    async def _safe_class_summary(mode: str) -> str:
        try:
            return await asyncio.wait_for(
                generate_class_summary(req.class_key, ranked, mode),
                timeout=25,
            )
        except Exception as e:
            return f"⚠ {str(e)}"

    educator_summary, director_summary = await asyncio.gather(
        _safe_class_summary("educator"),
        _safe_class_summary("director"),
    )
    batch_id = None
    if req.persist:
        batch_id = save_class_evaluation_batch(
            class_key=req.class_key,
            criteria=criteria,
            ranked_students=ranked,
            educator_summary=educator_summary,
            director_summary=director_summary,
            teacher_id=req.teacher_id,
        )

    return {
        "batch_id": batch_id,
        "class_key": req.class_key,
        "ranked_students": ranked,
        "educator_summary": educator_summary,
        "director_summary": director_summary,
        "class_average": class_average,
    }


@router.get("/history/student/{student_id}")
def get_student_history(
    student_id: str,
    limit: int = Query(default=10, ge=1, le=100),
):
    student = get_student_by_id(student_id)
    if not student:
        raise HTTPException(404, "Élève introuvable")

    return {
        "student": student,
        "history": list_student_evaluation_history(student_id, limit=limit),
    }


@router.get("/history/class/{class_key}")
def get_class_history(
    class_key: str,
    limit: int = Query(default=10, ge=1, le=100),
):
    history = list_class_evaluation_batches(class_key, limit=limit)
    return {
        "class_key": class_key,
        "history": history,
    }


@router.get("/history/evaluation/{evaluation_id}")
def get_evaluation_history(evaluation_id: int):
    evaluation = get_evaluation_detail(evaluation_id)
    if not evaluation:
        raise HTTPException(404, "Évaluation introuvable")
    return evaluation
