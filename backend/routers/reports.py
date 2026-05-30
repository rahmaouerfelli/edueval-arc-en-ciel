from fastapi import APIRouter, HTTPException
from typing import Optional
from backend.mock.students import STUDENTS, SAMPLE_EVALUATIONS
from backend.services.scoring import calculate_overall_score, get_score_grade
from backend.services.chart_service import generate_radar_data, generate_class_comparison

router = APIRouter()

@router.get("/student/{student_id}")
async def get_student_report(student_id: int):
    """Generate a comprehensive report for a student"""
    student = next((s for s in STUDENTS if s["id"] == student_id), None)
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    
    if student_id not in SAMPLE_EVALUATIONS:
        raise HTTPException(status_code=404, detail="No evaluation data found")
    
    evaluations = SAMPLE_EVALUATIONS[student_id]
    overall_score = calculate_overall_score(evaluations)
    grade = get_score_grade(overall_score)
    radar_data = generate_radar_data(evaluations)
    
    return {
        "student": student,
        "evaluations": evaluations,
        "overall_score": overall_score,
        "grade": grade,
        "radar_data": radar_data
    }

@router.get("/class/{class_name}")
async def get_class_report(class_name: str):
    """Generate a report for an entire class"""
    class_students = [s for s in STUDENTS if s["class"] == class_name]
    
    if not class_students:
        raise HTTPException(status_code=404, detail="Class not found")
    
    student_reports = []
    for student in class_students:
        if student["id"] in SAMPLE_EVALUATIONS:
            evaluations = SAMPLE_EVALUATIONS[student["id"]]
            overall_score = calculate_overall_score(evaluations)
            student_reports.append({
                "student": student,
                "overall_score": overall_score,
                "grade": get_score_grade(overall_score)
            })
    
    comparison_data = generate_class_comparison(class_students, SAMPLE_EVALUATIONS)
    
    return {
        "class": class_name,
        "students": student_reports,
        "comparison": comparison_data
    }

@router.get("/summary/director")
async def get_director_summary():
    """Get summary report for school director"""
    class_summaries = []
    
    for class_name in set(s["class"] for s in STUDENTS):
        class_students = [s for s in STUDENTS if s["class"] == class_name]
        scores = []
        for student in class_students:
            if student["id"] in SAMPLE_EVALUATIONS:
                scores.append(calculate_overall_score(SAMPLE_EVALUATIONS[student["id"]]))
        
        avg_score = sum(scores) / len(scores) if scores else 0
        class_summaries.append({
            "class": class_name,
            "student_count": len(class_students),
            "average_score": round(avg_score, 1)
        })
    
    return {
        "classes": class_summaries,
        "total_students": len(STUDENTS)
    }