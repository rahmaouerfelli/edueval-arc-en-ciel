from fastapi import APIRouter
from pydantic import BaseModel
from services.ai_service import chat_with_ai

router = APIRouter(prefix="/chat", tags=["ai-chat"])


class ChatRequest(BaseModel):
    message: str
    context: str = ""


@router.get("/")
async def chat_info():
    return {
        "status": "ok",
        "message": "Use POST /chat/ with JSON body: {\"message\": \"...\", \"context\": \"...\"}",
    }


@router.post("/")
async def chat(req: ChatRequest):
    try:
        response = await chat_with_ai(req.message, req.context)
    except Exception as exc:
        response = f"⚠ Assistant IA indisponible : {str(exc)}"
    return {"response": response}
