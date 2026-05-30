import smtplib
import ssl
from datetime import datetime
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from typing import List, Dict, Any

from config import settings


def send_to_president(subject: str, body: str) -> None:
    if not settings.smtp_user or not settings.smtp_password:
        raise ValueError(
            "SMTP non configuré. Ajoutez SMTP_USER et SMTP_PASSWORD dans backend/.env"
        )
    if not settings.president_email:
        raise ValueError(
            "Email du président non configuré. Ajoutez PRESIDENT_EMAIL dans backend/.env"
        )

    msg = MIMEMultipart()
    msg["Subject"] = subject
    msg["From"] = settings.smtp_user
    msg["To"] = settings.president_email
    msg.attach(MIMEText(body, "plain", "utf-8"))

    context = ssl.create_default_context()
    with smtplib.SMTP(settings.smtp_host, settings.smtp_port) as server:
        server.starttls(context=context)
        server.login(settings.smtp_user, settings.smtp_password)
        server.sendmail(settings.smtp_user, settings.president_email, msg.as_string())


def send_weekly_digest_email(opportunities: List[Dict[str, Any]]) -> None:
    if not settings.smtp_user or not settings.smtp_password:
        raise ValueError(
            "SMTP non configuré. Ajoutez SMTP_USER et SMTP_PASSWORD dans backend/.env"
        )
    if not settings.president_email:
        raise ValueError(
            "Email du président non configuré. Ajoutez PRESIDENT_EMAIL dans backend/.env"
        )

    today = datetime.now().strftime("%d/%m/%Y")
    count = len(opportunities)

    lines = [
        "Bonjour,",
        "",
        f"Voici les {count} opportunité(s) de financement suggérées cette semaine pour {settings.fundraising_org_name} :",
        "",
    ]
    for i, opp in enumerate(opportunities, 1):
        lines.append(f"{i}. {opp['title']}")
        if opp.get("description"):
            lines.append(f"   {opp['description']}")
        if opp.get("amount"):
            lines.append(f"   Montant : {opp['amount']}")
        if opp.get("deadline"):
            lines.append(f"   Échéance : {opp['deadline']}")
        if opp.get("source_url"):
            lines.append(f"   Lien : {opp['source_url']}")
        lines.append("")

    lines += [
        "Ces opportunités ont été détectées automatiquement par l'agent de financement.",
        "Pour rédiger un email de candidature, connectez-vous à l'interface de gestion.",
        "",
        "Bonne semaine,",
        f"L'agent de financement — {settings.fundraising_org_name}",
    ]

    subject = f"[{settings.fundraising_org_name}] Opportunités de financement — semaine du {today}"
    body = "\n".join(lines)

    msg = MIMEMultipart()
    msg["Subject"] = subject
    msg["From"] = settings.smtp_user
    msg["To"] = settings.president_email
    msg.attach(MIMEText(body, "plain", "utf-8"))

    context = ssl.create_default_context()
    with smtplib.SMTP(settings.smtp_host, settings.smtp_port) as server:
        server.starttls(context=context)
        server.login(settings.smtp_user, settings.smtp_password)
        server.sendmail(settings.smtp_user, settings.president_email, msg.as_string())
