from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from apscheduler.schedulers.asyncio import AsyncIOScheduler

from config import settings
from routers import ai_chat, enseignates, eval, fundraising, students
from services.email_service import send_weekly_digest_email
from services.fundraising_service import scan_all_websites
from services.persistence import bootstrap_database, list_fundraising_opportunities
from services.whatsapp_service import format_daily_digest, send_whatsapp_message


app = FastAPI(
    title=settings.app_name,
    description="Educational Evaluation Platform MVP",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:3000",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(students.router)
app.include_router(eval.router)
app.include_router(ai_chat.router)
app.include_router(enseignates.router)
app.include_router(fundraising.router)

_scheduler = AsyncIOScheduler()


async def _weekly_digest_job() -> None:
    opportunities = list_fundraising_opportunities(limit=20)
    if opportunities:
        send_weekly_digest_email(opportunities)
        if settings.whatsapp_digest_to:
            body = format_daily_digest(opportunities, org_name=settings.fundraising_org_name)
            send_whatsapp_message(settings.whatsapp_digest_to, body)


@app.on_event("startup")
async def startup() -> None:
    bootstrap_database()
    _scheduler.add_job(
        scan_all_websites,
        "interval",
        hours=settings.fundraising_scan_interval_hours,
        id="fundraising_scan",
        replace_existing=True,
        misfire_grace_time=300,
    )
    _scheduler.add_job(
        _weekly_digest_job,
        "cron",
        day_of_week="mon",
        hour=8,
        minute=0,
        id="weekly_digest",
        replace_existing=True,
        misfire_grace_time=3600,
    )
    _scheduler.start()


@app.on_event("shutdown")
async def shutdown() -> None:
    _scheduler.shutdown(wait=False)


@app.get("/")
def root():
    return {"status": "ok", "app": settings.app_name}


@app.get("/health")
def health():
    return {"status": "healthy"}


@app.get("/favicon.ico", include_in_schema=False)
def favicon():
    return Response(status_code=204)
