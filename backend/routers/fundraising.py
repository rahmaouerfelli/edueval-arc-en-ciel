from fastapi import APIRouter, Form, HTTPException, Request
from pydantic import BaseModel
from typing import Optional

from config import settings
from services.fundraising_service import (
    draft_email_for_opportunity,
    preview_website_content,
    scan_all_websites,
    scan_website,
)
from services.persistence import (
    add_fundraising_website,
    create_fundraising_email,
    delete_fundraising_email,
    delete_fundraising_website,
    get_opportunity_by_id,
    get_org_profile,
    list_fundraising_emails,
    list_fundraising_opportunities,
    list_fundraising_websites,
    mark_opportunity_seen,
    update_fundraising_email,
    update_fundraising_email_status,
    update_org_profile,
)
from services.email_service import send_to_president, send_weekly_digest_email
from services.whatsapp_service import (
    format_daily_digest,
    format_opportunity_notification,
    send_whatsapp_message,
)

router = APIRouter(prefix="/fundraising", tags=["fundraising"])

_VALID_STATUSES = {"draft", "sent", "replied", "no_response"}


class AddWebsiteRequest(BaseModel):
    url: str
    label: str


class UpdateEmailStatusRequest(BaseModel):
    status: str


class UpdateEmailRequest(BaseModel):
    recipient_name: Optional[str] = None
    recipient_email: Optional[str] = None
    subject: Optional[str] = None
    body: Optional[str] = None
    notes: Optional[str] = None


class UpdateOrgProfileRequest(BaseModel):
    name: Optional[str] = None
    mission: Optional[str] = None
    activities: Optional[str] = None
    target_audience: Optional[str] = None
    team: Optional[str] = None
    contact_email: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None


# ---------------------------------------------------------------------------
# Websites
# ---------------------------------------------------------------------------

@router.get("/websites")
def get_websites():
    return {"websites": list_fundraising_websites()}


@router.post("/websites")
def add_website(req: AddWebsiteRequest):
    url = req.url.strip()
    label = req.label.strip()
    if not url or not label:
        raise HTTPException(400, "URL et nom sont requis.")
    try:
        website = add_fundraising_website(url, label)
    except Exception as exc:
        raise HTTPException(400, f"Impossible d'ajouter ce site : {exc}")
    return {"website": website}


@router.delete("/websites/{website_id}")
def remove_website(website_id: int):
    if not delete_fundraising_website(website_id):
        raise HTTPException(404, "Site introuvable.")
    return {"status": "deleted"}


@router.post("/websites/{website_id}/scan")
async def scan_one_website(website_id: int):
    """Scan a single website and return detailed results."""
    websites = list_fundraising_websites()
    website = next((w for w in websites if w["id"] == website_id), None)
    if not website:
        raise HTTPException(404, "Site introuvable.")
    result = await scan_website(website_id, website["url"])
    return {"status": "done", "new_opportunities": result["new_count"], **result}


@router.get("/websites/{website_id}/preview")
async def preview_website(website_id: int):
    """Return scraping diagnostics for a website without storing anything."""
    websites = list_fundraising_websites()
    website = next((w for w in websites if w["id"] == website_id), None)
    if not website:
        raise HTTPException(404, "Site introuvable.")
    info = await preview_website_content(website["url"])
    return {"url": website["url"], "label": website["label"], **info}


# ---------------------------------------------------------------------------
# Global scan
# ---------------------------------------------------------------------------

@router.post("/scan")
async def trigger_full_scan():
    """Scan all websites and return aggregate results."""
    result = await scan_all_websites()
    return {"status": "done", "new_opportunities": result["new_count"], **result}


# ---------------------------------------------------------------------------
# Opportunities
# ---------------------------------------------------------------------------

@router.get("/opportunities")
def get_opportunities(limit: int = 100):
    return {"opportunities": list_fundraising_opportunities(limit=limit)}


@router.patch("/opportunities/{opportunity_id}/seen")
def mark_seen(opportunity_id: int):
    mark_opportunity_seen(opportunity_id)
    return {"status": "ok"}


@router.post("/opportunities/{opportunity_id}/draft-email")
async def create_draft_email(opportunity_id: int):
    opportunity = get_opportunity_by_id(opportunity_id)
    if not opportunity:
        raise HTTPException(404, "Opportunité introuvable.")

    draft = await draft_email_for_opportunity(
        opportunity,
        org_name=settings.fundraising_org_name,
        org_profile=get_org_profile(),
    )

    email_id = create_fundraising_email(
        opportunity_id=opportunity_id,
        recipient_name=draft.get("recipient_name") or None,
        recipient_email=draft.get("recipient_email") or None,
        subject=draft["subject"],
        body=draft["body"],
    )

    emails = list_fundraising_emails()
    email = next((e for e in emails if e["id"] == email_id), None)
    return {"email": email}


# ---------------------------------------------------------------------------
# Org profile
# ---------------------------------------------------------------------------

@router.get("/org-profile")
def get_org_profile_endpoint():
    return {"profile": get_org_profile()}


@router.patch("/org-profile")
def update_org_profile_endpoint(req: UpdateOrgProfileRequest):
    profile = update_org_profile(**req.model_dump(exclude_none=True))
    return {"profile": profile}


# ---------------------------------------------------------------------------
# Emails
# ---------------------------------------------------------------------------

@router.get("/emails")
def get_emails(limit: int = 100):
    return {"emails": list_fundraising_emails(limit=limit)}


@router.patch("/emails/{email_id}/status")
def set_email_status(email_id: int, req: UpdateEmailStatusRequest):
    if req.status not in _VALID_STATUSES:
        raise HTTPException(400, f"Statut invalide. Valeurs acceptées : {sorted(_VALID_STATUSES)}")
    update_fundraising_email_status(email_id, req.status)
    return {"status": "updated"}


@router.patch("/emails/{email_id}")
def edit_email(email_id: int, req: UpdateEmailRequest):
    update_fundraising_email(
        email_id,
        recipient_name=req.recipient_name,
        recipient_email=req.recipient_email,
        subject=req.subject,
        body=req.body,
        notes=req.notes,
    )
    return {"status": "updated"}


@router.post("/emails/{email_id}/send")
def send_email_to_president(email_id: int):
    emails = list_fundraising_emails()
    email = next((e for e in emails if e["id"] == email_id), None)
    if not email:
        raise HTTPException(404, "Email introuvable.")
    try:
        send_to_president(email["subject"], email["body"])
    except Exception as exc:
        raise HTTPException(502, f"Erreur d'envoi : {str(exc)[:200]}")
    update_fundraising_email_status(email_id, "sent")
    return {"status": "sent", "to": settings.president_email}


@router.delete("/emails/{email_id}")
def remove_email(email_id: int):
    if not delete_fundraising_email(email_id):
        raise HTTPException(404, "Email introuvable.")
    return {"status": "deleted"}


# ---------------------------------------------------------------------------
# Weekly digest – manual trigger (for testing)
# ---------------------------------------------------------------------------

@router.post("/digest/send")
def trigger_weekly_digest():
    """Manually fire the Monday digest (email + WhatsApp). Use for testing."""
    opportunities = list_fundraising_opportunities(limit=20)
    results = {"opportunities_count": len(opportunities), "email": None, "whatsapp": None}

    if not opportunities:
        return results

    try:
        send_weekly_digest_email(opportunities)
        results["email"] = "sent"
    except Exception as exc:
        results["email"] = f"error: {str(exc)[:200]}"

    if settings.whatsapp_digest_to:
        try:
            body = format_daily_digest(opportunities, org_name=settings.fundraising_org_name)
            sid = send_whatsapp_message(settings.whatsapp_digest_to, body)
            results["whatsapp"] = f"sent ({sid})"
        except Exception as exc:
            results["whatsapp"] = f"error: {str(exc)[:200]}"

    return results


# ---------------------------------------------------------------------------
# WhatsApp (Twilio)
# ---------------------------------------------------------------------------

class WhatsAppNotifyRequest(BaseModel):
    to_number: str


@router.post("/opportunities/{opportunity_id}/notify-whatsapp")
def notify_opportunity_whatsapp(opportunity_id: int, req: WhatsAppNotifyRequest):
    """Send a WhatsApp notification for a specific opportunity."""
    opportunity = get_opportunity_by_id(opportunity_id)
    if not opportunity:
        raise HTTPException(404, "Opportunité introuvable.")

    body = format_opportunity_notification(opportunity, org_name=settings.fundraising_org_name)
    try:
        sid = send_whatsapp_message(req.to_number, body)
    except (ValueError, ImportError) as exc:
        raise HTTPException(400, str(exc))
    except Exception as exc:
        raise HTTPException(502, f"Erreur Twilio : {str(exc)[:200]}")

    return {"status": "sent", "message_sid": sid}


@router.post("/whatsapp/digest")
def send_whatsapp_digest(req: WhatsAppNotifyRequest, limit: int = 5):
    """Send a WhatsApp daily digest of the latest opportunities."""
    opportunities = list_fundraising_opportunities(limit=limit)
    body = format_daily_digest(opportunities, org_name=settings.fundraising_org_name)
    try:
        sid = send_whatsapp_message(req.to_number, body)
    except (ValueError, ImportError) as exc:
        raise HTTPException(400, str(exc))
    except Exception as exc:
        raise HTTPException(502, f"Erreur Twilio : {str(exc)[:200]}")

    return {"status": "sent", "message_sid": sid, "opportunities_count": len(opportunities)}


@router.post("/whatsapp/webhook")
async def twilio_whatsapp_webhook(request: Request):
    """
    Twilio webhook for inbound WhatsApp messages.
    Twilio sends form-encoded data; responds with TwiML.
    """
    form = await request.form()
    incoming_body = (form.get("Body") or "").strip()
    from_number = (form.get("From") or "").strip()

    # Simple keyword dispatch — extend as needed
    if "opportunit" in incoming_body.lower() or "financement" in incoming_body.lower():
        opportunities = list_fundraising_opportunities(limit=3)
        reply = format_daily_digest(opportunities, org_name=settings.fundraising_org_name)
    else:
        reply = (
            f"Bonjour ! Envoyez *opportunité* pour recevoir les dernières "
            f"opportunités de financement pour {settings.fundraising_org_name}."
        )

    twiml = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        "<Response>"
        f"<Message>{reply}</Message>"
        "</Response>"
    )
    from fastapi.responses import Response as FastAPIResponse
    return FastAPIResponse(content=twiml, media_type="application/xml")
