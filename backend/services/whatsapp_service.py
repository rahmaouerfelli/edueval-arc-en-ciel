from typing import Any, Dict

from config import settings


def _check_credentials() -> None:
    if not settings.twilio_account_sid or not settings.twilio_auth_token:
        raise ValueError(
            "Twilio non configure. "
            "Ajoutez TWILIO_ACCOUNT_SID et TWILIO_AUTH_TOKEN dans backend/.env"
        )


def _twilio_client():
    try:
        from twilio.rest import Client
    except ImportError as exc:
        raise ImportError(
            "Le package 'twilio' n'est pas installe. "
            "Executez : pip install twilio"
        ) from exc
    return Client(settings.twilio_account_sid, settings.twilio_auth_token)


def _normalize_number(number: str) -> str:
    if number.startswith("whatsapp:"):
        return number
    return f"whatsapp:{number}"


def send_whatsapp_message(to_number: str, body: str) -> str:
    """Send a WhatsApp message via Twilio. Returns the message SID."""
    _check_credentials()
    client = _twilio_client()
    message = client.messages.create(
        from_=settings.twilio_whatsapp_from,
        to=_normalize_number(to_number),
        body=body,
    )
    return message.sid


def format_opportunity_notification(
    opportunity: Dict[str, Any],
    org_name: str = "Arc en Ciel",
) -> str:
    title = opportunity.get("title") or "Opportunite de financement"
    deadline = opportunity.get("deadline") or "Non specifiee"
    amount = opportunity.get("amount") or "Non specifie"
    source = (opportunity.get("source_url") or "").strip()

    lines = [
        f"*{org_name} — Nouvelle opportunite*",
        "",
        f"*{title}*",
        f"Echeance : {deadline}",
        f"Montant : {amount}",
    ]
    if source:
        lines.append(f"Source : {source}")
    lines += ["", "Rendez-vous sur la plateforme pour rediger et envoyer l'email."]
    return "\n".join(lines)


def format_daily_digest(
    opportunities: list,
    org_name: str = "Arc en Ciel",
) -> str:
    count = len(opportunities)
    if count == 0:
        return f"*{org_name}* — Aucune nouvelle opportunite de financement aujourd'hui."

    lines = [
        f"*{org_name} — Resume du jour*",
        f"{count} nouvelle(s) opportunite(s) detectee(s) :",
        "",
    ]
    for i, opp in enumerate(opportunities[:5], 1):
        title = opp.get("title") or "Sans titre"
        deadline = opp.get("deadline") or "echeance inconnue"
        lines.append(f"{i}. {title} ({deadline})")

    if count > 5:
        lines.append(f"... et {count - 5} autre(s). Consultez la plateforme.")

    return "\n".join(lines)
