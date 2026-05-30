import asyncio
import json
import re
from typing import Any, Dict, List, Optional, Tuple

import httpx

from config import settings
from services.mistral_service import call_mistral
from services.persistence import (
    add_fundraising_opportunity,
    list_fundraising_websites,
    update_website_last_checked,
)

def _clean_source_url(ai_url: Optional[str], website_url: str) -> Optional[str]:
    """Return the AI-supplied URL only when it's a real sub-page, not the scanned root."""
    cleaned = (ai_url or "").strip()
    if not cleaned:
        return None
    if cleaned.rstrip("/") == website_url.rstrip("/"):
        return None
    return cleaned


_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/120.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,*/*",
    "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8",
}

_JS_MARKERS = [
    "id=\"root\"", 'id="app"', "__NEXT_DATA__", "ng-version", "data-reactroot",
    "__nuxt", "window.__INITIAL_STATE__", "Vue.config",
]


async def _fetch_page_content(url: str) -> Tuple[str, Optional[str]]:
    """
    Fetch a URL and return (extracted_text, warning_or_error).
    Uses several strategies to maximise content on both static and semi-dynamic pages.
    """
    try:
        from bs4 import BeautifulSoup
    except ImportError:
        return "", "beautifulsoup4 non installé"

    # ── 1. HTTP fetch ──────────────────────────────────────────────────────
    try:
        async with httpx.AsyncClient(timeout=30.0, follow_redirects=True) as client:
            response = await client.get(url, headers=_HEADERS)
            response.raise_for_status()
        html = response.text
    except httpx.HTTPStatusError as exc:
        return "", f"Erreur HTTP {exc.response.status_code} en récupérant la page."
    except httpx.TimeoutException:
        return "", "Délai dépassé lors du chargement de la page (>30 s)."
    except Exception as exc:
        return "", f"Impossible de charger la page : {str(exc)[:120]}"

    soup = BeautifulSoup(html, "html.parser")
    parts: List[str] = []

    # ── 2. Title + meta description ────────────────────────────────────────
    title_tag = soup.find("title")
    if title_tag:
        parts.append(f"[TITRE] {title_tag.get_text(strip=True)}")

    for meta in soup.find_all("meta"):
        name = (meta.get("name") or meta.get("property") or "").lower()
        content = meta.get("content", "").strip()
        if name in ("description", "og:description", "twitter:description") and content:
            parts.append(f"[META] {content}")

    # ── 3. JSON-LD structured data (present even in SPAs) ─────────────────
    for script in soup.find_all("script", type="application/ld+json"):
        try:
            data = json.loads(script.string or "")
            parts.append(f"[JSON-LD] {json.dumps(data, ensure_ascii=False)[:1500]}")
        except (json.JSONDecodeError, TypeError):
            pass

    # ── 4. Main body text ──────────────────────────────────────────────────
    for tag in soup(["script", "style", "noscript", "nav", "footer",
                     "header", "aside", "meta", "link"]):
        tag.decompose()

    body_lines = [
        line.strip()
        for line in soup.get_text(separator="\n").splitlines()
        if len(line.strip()) > 5
    ]
    parts.append("\n".join(body_lines[:600]))

    # ── 5. Heading + link text (useful when body is sparse) ───────────────
    headings = [
        tag.get_text(strip=True)
        for tag in soup.find_all(["h1", "h2", "h3"])
        if tag.get_text(strip=True)
    ]
    if headings:
        parts.append("[TITRES DE SECTIONS] " + " | ".join(headings[:40]))

    full_text = "\n\n".join(parts)[:15000]

    # ── 6. JS-render detection ─────────────────────────────────────────────
    plain_body_len = len("\n".join(body_lines))
    if plain_body_len < 300:
        js_detected = any(marker.lower() in html.lower() for marker in _JS_MARKERS)
        if js_detected:
            warning = (
                "⚠ Page probablement rendue en JavaScript "
                f"({plain_body_len} caractères de texte statique trouvés). "
                "Le contenu dynamique n'est pas visible par le scraper. "
                "Essayez de fournir l'URL d'une page de liste statique, "
                "d'un PDF, ou d'un flux RSS."
            )
        else:
            warning = (
                f"⚠ Peu de contenu trouvé ({plain_body_len} caractères). "
                "La page est peut-être vide, protégée, ou nécessite une connexion."
            )
        return full_text, warning

    return full_text, None


def _extract_json_array(text: str) -> List[Dict]:
    text = re.sub(r"```(?:json)?\s*", "", text).replace("```", "").strip()
    try:
        data = json.loads(text)
        if isinstance(data, list):
            return data
        if isinstance(data, dict):
            for key in ("opportunities", "results", "items", "data"):
                if isinstance(data.get(key), list):
                    return data[key]
    except (json.JSONDecodeError, TypeError):
        pass

    match = re.search(r"\[[\s\S]*\]", text)
    if match:
        try:
            data = json.loads(match.group(0))
            if isinstance(data, list):
                return data
        except (json.JSONDecodeError, TypeError):
            pass

    return []


def _extract_json_object(text: str) -> Dict:
    text = re.sub(r"```(?:json)?\s*", "", text).replace("```", "").strip()
    try:
        data = json.loads(text)
        if isinstance(data, dict):
            return data
    except (json.JSONDecodeError, TypeError):
        pass

    match = re.search(r"\{[\s\S]*\}", text)
    if match:
        try:
            data = json.loads(match.group(0))
            if isinstance(data, dict):
                return data
        except (json.JSONDecodeError, TypeError):
            pass

    return {}


async def scan_website(website_id: int, url: str) -> Dict[str, Any]:
    """
    Fetch a page, extract fundraising opportunities with AI.
    Returns a dict with keys: new_count, chars_fetched, ai_found, warning, error.
    """
    page_text, fetch_warning = await _fetch_page_content(url)

    if not page_text:
        update_website_last_checked(website_id)
        return {
            "new_count": 0,
            "chars_fetched": 0,
            "ai_found": 0,
            "warning": fetch_warning,
            "error": fetch_warning or "Aucun contenu récupéré.",
        }

    org_name = settings.fundraising_org_name

    system = (
        f"Tu analyses des pages web pour trouver des opportunités de financement "
        f"pour '{org_name}', une association qui accompagne des enfants en situation de handicap. "
        "Tu dois être INCLUSIF : inclure toute opportunité potentiellement pertinente, "
        "même si elle n'est pas explicitement destinée au handicap. "
        "Réponds UNIQUEMENT avec un tableau JSON valide. "
        "Si aucune opportunité n'est trouvée, réponds avec: []"
    )

    user_msg = (
        f"Analyse ce contenu et extrait TOUTES les opportunités de financement possibles : "
        f"subventions, aides, appels à projets, appels à candidatures, prix, dotations, "
        f"mécénats, partenariats, fonds, grants, donations.\n\n"
        f"URL source : {url}\n\n"
        f"Contenu :\n{page_text}\n\n"
        "Sois généreux : si un élément ressemble à une aide financière pour associations, "
        "inclus-le. Retourne un tableau JSON :\n"
        "[\n"
        "  {\n"
        '    "title": "Nom de l\'opportunité",\n'
        '    "description": "Description concise (2-3 phrases)",\n'
        '    "deadline": "Date limite ou null",\n'
        '    "amount": "Montant ou fourchette ou null",\n'
        '    "source_url": "URL directe ou null",\n'
        '    "contact_email": "Email de contact ou null",\n'
        '    "contact_name": "Organisme ou contact ou null"\n'
        "  }\n"
        "]\n\n"
        "Si la page ne contient aucune opportunité de financement, retourne []."
    )

    ai_error: Optional[str] = None
    opportunities: List[Dict] = []

    try:
        raw = await call_mistral(system, user_msg, temperature=0.1, max_tokens=2000)
        if raw.strip().startswith("⚠"):
            ai_error = raw.strip()
        else:
            opportunities = _extract_json_array(raw)
            if not opportunities and raw.strip():
                ai_error = f"L'IA n'a retourné aucune opportunité (réponse : {raw.strip()[:120]})"
    except Exception as exc:
        ai_error = f"Erreur IA : {str(exc)[:150]}"

    new_count = 0
    for opp in opportunities:
        if not isinstance(opp, dict):
            continue
        title = (opp.get("title") or "").strip()
        if not title:
            continue
        opp_id = add_fundraising_opportunity(
            website_id=website_id,
            title=title,
            description=(opp.get("description") or "").strip() or None,
            deadline=(opp.get("deadline") or "").strip() or None,
            amount=(opp.get("amount") or "").strip() or None,
            source_url=_clean_source_url(opp.get("source_url"), url),
            contact_email=(opp.get("contact_email") or "").strip() or None,
            contact_name=(opp.get("contact_name") or "").strip() or None,
        )
        if opp_id is not None:
            new_count += 1

    update_website_last_checked(website_id)

    return {
        "new_count": new_count,
        "chars_fetched": len(page_text),
        "ai_found": len(opportunities),
        "warning": fetch_warning,
        "error": ai_error,
    }


async def scan_all_websites() -> Dict[str, Any]:
    """Scan all registered websites. Returns aggregate stats."""
    websites = list_fundraising_websites()
    if not websites:
        return {"new_count": 0, "chars_fetched": 0, "ai_found": 0, "warning": None, "error": None}

    total_new = 0
    total_chars = 0
    total_ai = 0
    errors: List[str] = []

    for website in websites:
        try:
            result = await scan_website(website["id"], website["url"])
            total_new += result["new_count"]
            total_chars += result["chars_fetched"]
            total_ai += result["ai_found"]
            if result.get("error"):
                errors.append(f"{website['label']}: {result['error']}")
        except Exception as exc:
            errors.append(f"{website['label']}: {str(exc)[:100]}")
        await asyncio.sleep(2)

    return {
        "new_count": total_new,
        "chars_fetched": total_chars,
        "ai_found": total_ai,
        "warning": None,
        "error": ("\n".join(errors)) if errors else None,
    }


async def preview_website_content(url: str) -> Dict[str, Any]:
    """Return scraping diagnostic info for a URL without touching the database."""
    page_text, warning = await _fetch_page_content(url)
    return {
        "chars_fetched": len(page_text),
        "preview": page_text[:800] if page_text else "",
        "warning": warning,
    }


async def draft_email_for_opportunity(
    opportunity: Dict[str, Any],
    org_name: str = "Arc en Ciel",
    org_profile: Optional[Dict[str, Any]] = None,
) -> Dict[str, str]:
    """Draft a detailed fundraising outreach email for the given opportunity."""
    profile = org_profile or {}
    name = profile.get("name") or org_name
    mission = profile.get("mission") or "Éducation spécialisée et accompagnement d'enfants en situation de handicap."
    activities = profile.get("activities") or "Suivi pédagogique individualisé, évaluation des acquis, orientation scolaire et professionnelle, soutien aux familles, intégration sociale."
    target_audience = profile.get("target_audience") or "Enfants et jeunes adultes en situation de handicap (troubles cognitifs, moteurs, sensoriels et troubles du spectre autistique)."
    team = profile.get("team") or "Éducateurs spécialisés, orthophonistes, psychologues et bénévoles formés."

    system = (
        "Tu es un expert en levée de fonds et en rédaction de demandes de subvention "
        "pour des associations à but non lucratif. "
        "Tu rédiges des emails de candidature longs, détaillés, convaincants et professionnels en français. "
        "Chaque email doit être personnalisé par rapport à l'opportunité ciblée. "
        "Réponds UNIQUEMENT avec un objet JSON valide, sans texte autour."
    )

    opp_block = (
        f"Opportunité : {opportunity.get('title', '')}\n"
        f"Description : {opportunity.get('description') or 'Non disponible'}\n"
        f"Montant : {opportunity.get('amount') or 'Non spécifié'}\n"
        f"Échéance : {opportunity.get('deadline') or 'Non spécifiée'}\n"
        f"Source : {opportunity.get('source_url') or ''}\n"
        f"Organisme financeur : {opportunity.get('contact_name') or 'Non spécifié'}\n"
    )

    user_msg = (
        f"Rédige un email de candidature complet et détaillé pour cette opportunité.\n\n"
        f"=== OPPORTUNITÉ ===\n{opp_block}\n"
        f"=== ASSOCIATION CANDIDATE ===\n"
        f"Nom : {name}\n"
        f"Mission : {mission}\n"
        f"Activités : {activities}\n"
        f"Public : {target_audience}\n"
        f"Équipe : {team}\n\n"
        "=== INSTRUCTIONS DE RÉDACTION ===\n"
        "L'email doit obligatoirement contenir les sections suivantes, dans cet ordre :\n"
        "1. Salutation formelle et personnalisée selon l'organisme financeur\n"
        "2. Présentation de l'association : qui nous sommes, notre histoire, notre mission\n"
        "3. Pourquoi cette opportunité correspond parfaitement à nos besoins et notre projet\n"
        "4. Description concrète du projet ou de l'action que ce financement permettrait de réaliser\n"
        "5. Impact attendu : nombre d'enfants bénéficiaires, résultats mesurables, changement espéré\n"
        "6. Nos engagements : transparence, suivi, reporting et valorisation du partenariat\n"
        "7. Appel à l'action clair : demande de rendez-vous ou d'entretien\n"
        "8. Formule de politesse professionnelle et signature complète\n\n"
        "Ton : professionnel, chaleureux, engagé, crédible. Longueur : 400 à 600 mots.\n\n"
        "Retourne UNIQUEMENT cet objet JSON (sans markdown autour) :\n"
        "{\n"
        '  "subject": "Objet de l\'email : percutant et spécifique à l\'opportunité",\n'
        '  "body": "Corps complet de l\'email avec toutes les sections demandées",\n'
        '  "recipient_email": "email de contact extrait de l\'opportunité ou chaîne vide",\n'
        '  "recipient_name": "nom ou titre du destinataire ou chaîne vide"\n'
        "}"
    )

    fallback = _fallback_email(opportunity, name, profile.get("contact_email") or "")

    try:
        raw = await call_mistral(system, user_msg, temperature=0.6, max_tokens=2000)
        data = _extract_json_object(raw)
        if data.get("subject") and data.get("body"):
            return {
                "subject": data["subject"],
                "body": data["body"],
                "recipient_email": data.get("recipient_email") or opportunity.get("contact_email") or "",
                "recipient_name": data.get("recipient_name") or opportunity.get("contact_name") or "",
            }
    except Exception:
        pass

    return fallback


def _fallback_email(opportunity: Dict[str, Any], org_name: str, contact_email: str = "marzoukagent@gmail.com") -> Dict[str, str]:
    title = opportunity.get("title", "Opportunité de financement")
    desc = opportunity.get("description", "")
    amount = opportunity.get("amount", "")
    deadline = opportunity.get("deadline", "")
    contact = opportunity.get("contact_name", "Madame, Monsieur")

    amount_line = f"\nMontant sollicité : {amount}" if amount else ""
    deadline_line = f"\nDate limite : {deadline}" if deadline else ""

    return {
        "subject": f"Demande de financement – {org_name} – {title}",
        "body": (
            f"À l'attention de {contact},\n\n"
            f"L'association {org_name} a l'honneur de vous soumettre sa candidature "
            f"dans le cadre de l'appel à projets : « {title} ».\n\n"
            f"=== Présentation de l'association ===\n"
            f"Fondée avec pour mission l'éducation spécialisée et l'accompagnement "
            f"d'enfants en situation de handicap, {org_name} intervient auprès d'enfants "
            f"et de jeunes adultes présentant des troubles cognitifs, moteurs, sensoriels "
            f"ou relevant du spectre autistique. Notre équipe pluridisciplinaire — "
            f"éducateurs spécialisés, orthophonistes et psychologues — œuvre chaque jour "
            f"pour garantir à chaque enfant un parcours d'apprentissage adapté à ses besoins.\n\n"
            f"=== Adéquation avec l'opportunité ===\n"
            f"{desc}\n\n"
            f"Ce financement nous permettrait de renforcer nos actions pédagogiques, "
            f"d'acquérir du matériel adapté et d'élargir notre capacité d'accueil afin "
            f"de toucher un plus grand nombre de familles en situation de précarité.\n\n"
            f"=== Impact attendu ==={amount_line}{deadline_line}\n"
            f"Grâce à ce soutien, nous estimons pouvoir bénéficier directement à "
            f"plusieurs dizaines d'enfants supplémentaires, tout en offrant à leurs "
            f"familles un accompagnement renforcé. Nous nous engageons à fournir un "
            f"rapport d'activité détaillé et à valoriser ce partenariat dans l'ensemble "
            f"de nos communications.\n\n"
            f"Nous serions très honorés de pouvoir vous présenter notre projet lors "
            f"d'un entretien à votre convenance. Nous restons disponibles pour tout "
            f"complément d'information.\n\n"
            f"Dans l'attente de votre retour, veuillez agréer, {contact}, "
            f"l'expression de nos respectueuses salutations.\n\n"
            f"La Direction de l'association {org_name}\n"
            f"Contact : {contact_email or 'marzoukagent@gmail.com'}"
        ),
        "recipient_email": opportunity.get("contact_email") or "",
        "recipient_name": opportunity.get("contact_name") or "",
    }
