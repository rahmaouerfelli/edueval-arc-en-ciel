from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from services.persistence import (
    get_student_by_id,
    list_class_keys,
    list_students_by_class,
    upsert_student,
)

router = APIRouter(prefix="/students", tags=["students"])


class AdmittedCandidateRequest(BaseModel):
    student_id: str
    name: str
    class_key: str


@router.get("/classes")
def list_classes():
    return {"classes": list_class_keys()}


@router.get("/class/{class_key}")
def get_students(class_key: str):
    students = list_students_by_class(class_key)
    if not students:
        raise HTTPException(404, f"Class '{class_key}' not found")
    return {"class_key": class_key, "students": students}


@router.get("/{student_id}")
def get_student(student_id: str):
    student = get_student_by_id(student_id)
    if not student:
        raise HTTPException(404, f"Student '{student_id}' not found")
    return student


@router.post("/admitted-candidate")
def create_or_update_admitted_candidate(req: AdmittedCandidateRequest):
    try:
        student = upsert_student(
            student_id=req.student_id,
            name=req.name,
            class_key=req.class_key,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return {"student": student}
