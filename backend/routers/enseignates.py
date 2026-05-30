from fastapi import APIRouter, HTTPException
from services.persistence import (
    get_enseignante_by_id,
    list_enseignantes as list_enseignantes_from_store,
)

router = APIRouter(prefix="/enseignantes", tags=["enseignantes"])

@router.get("/")
def list_enseignantes():
    return list_enseignantes_from_store()

@router.get("/{ens_id}")
def get_enseignante(ens_id: str):
    e = get_enseignante_by_id(ens_id)
    if not e:
        raise HTTPException(404, "Enseignante non trouvée")
    return e
