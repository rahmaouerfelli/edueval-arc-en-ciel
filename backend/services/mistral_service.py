import asyncio
import json
from typing import Dict, List, Optional

import httpx

from config import settings

_PLACEHOLDER_API_KEYS = {"", "your_mistral_api_key_here"}
_RETRYABLE_STATUS_CODES = {429, 500, 502, 503, 504}


class _MistralRequestError(ValueError):
    def __init__(self, message: str, *, can_fallback_model: bool = False):
        super().__init__(message)
        self.can_fallback_model = can_fallback_model


def _normalized_key() -> str:
    return settings.mistral_api_key.strip()


def _model_candidates() -> List[str]:
    primary = settings.mistral_model.strip()
    fallback = "open-mistral-nemo"
    candidates: List[str] = []
    for m in (primary, fallback):
        if m and m not in candidates:
            candidates.append(m)
    return candidates


def _build_headers() -> Dict[str, str]:
    return {
        "Authorization": f"Bearer {_normalized_key()}",
        "Content-Type": "application/json",
    }


def _build_payload(
    model: str,
    system_prompt: str,
    user_message: str,
    *,
    temperature: float = 0.7,
    max_tokens: int = 1200,
) -> Dict:
    return {
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_message},
        ],
        "temperature": temperature,
        "max_tokens": max_tokens,
        "stream": True,
    }


def _extract_delta_text(data: Dict) -> str:
    choices = data.get("choices")
    if not isinstance(choices, list):
        return ""
    parts: List[str] = []
    for choice in choices:
        if not isinstance(choice, dict):
            continue
        delta = choice.get("delta")
        if isinstance(delta, dict):
            content = delta.get("content")
            if isinstance(content, str):
                parts.append(content)
    return "".join(parts)


async def _read_streamed_response(response: httpx.Response) -> str:
    parts: List[str] = []
    async for line in response.aiter_lines():
        if not line or not line.startswith("data:"):
            continue
        payload = line[5:].strip()
        if not payload or payload == "[DONE]":
            if payload == "[DONE]":
                break
            continue
        try:
            data = json.loads(payload)
        except ValueError:
            continue
        text = _extract_delta_text(data)
        if text:
            parts.append(text)
    return "".join(parts).strip()


async def _call_model(
    model: str,
    system_prompt: str,
    user_message: str,
    *,
    temperature: float,
    max_tokens: int,
) -> str:
    payload = _build_payload(model, system_prompt, user_message,
                             temperature=temperature, max_tokens=max_tokens)
    timeout = settings.mistral_timeout_seconds

    async with httpx.AsyncClient(timeout=timeout) as client:
        for attempt in range(1, settings.mistral_max_retries + 1):
            try:
                async with client.stream(
                    "POST",
                    settings.mistral_api_url,
                    json=payload,
                    headers=_build_headers(),
                ) as response:
                    if response.status_code >= 400:
                        raw = await response.aread()
                        try:
                            err_data = json.loads(raw)
                            err_text = str(
                                err_data.get("error") or err_data.get("message") or raw[:300]
                            )
                        except Exception:
                            err_text = raw.decode("utf-8", errors="ignore")[:300]

                        if (response.status_code in _RETRYABLE_STATUS_CODES
                                and attempt < settings.mistral_max_retries):
                            await asyncio.sleep(settings.mistral_retry_backoff_seconds * attempt)
                            continue

                        if response.status_code == 401:
                            raise _MistralRequestError(
                                "Cle API Mistral invalide (401). "
                                "Verifiez MISTRAL_API_KEY dans backend/.env"
                            )
                        if response.status_code == 429:
                            raise _MistralRequestError(
                                "Limite de requetes Mistral atteinte (429). "
                                "Reessayez dans quelques secondes."
                            )
                        if response.status_code in (400, 404) and "model" in err_text.lower():
                            raise _MistralRequestError(
                                f"Modele Mistral indisponible ({model}).",
                                can_fallback_model=True,
                            )
                        raise _MistralRequestError(
                            f"Erreur Mistral ({response.status_code}) : {err_text}"
                        )

                    content = await _read_streamed_response(response)
                    if content:
                        return content
                    raise _MistralRequestError("Reponse Mistral vide.")

            except httpx.TimeoutException as exc:
                if attempt < settings.mistral_max_retries:
                    await asyncio.sleep(settings.mistral_retry_backoff_seconds * attempt)
                    continue
                raise _MistralRequestError(
                    f"Timeout Mistral apres {timeout:.0f} secondes."
                ) from exc
            except httpx.HTTPError as exc:
                if attempt < settings.mistral_max_retries:
                    await asyncio.sleep(settings.mistral_retry_backoff_seconds * attempt)
                    continue
                raise _MistralRequestError(
                    f"Erreur reseau Mistral : {str(exc)}"
                ) from exc

    raise _MistralRequestError("Erreur Mistral inattendue apres plusieurs tentatives.")


async def call_mistral(
    system_prompt: str,
    user_message: str,
    *,
    temperature: float = 0.7,
    max_tokens: int = 1200,
) -> str:
    if _normalized_key() in _PLACEHOLDER_API_KEYS:
        return (
            "⚠ Cle API Mistral non configuree. "
            "Ajoutez MISTRAL_API_KEY dans backend/.env"
        )

    last_error: Optional[_MistralRequestError] = None
    tried: List[str] = []

    for model in _model_candidates():
        tried.append(model)
        try:
            return await _call_model(
                model, system_prompt, user_message,
                temperature=temperature, max_tokens=max_tokens,
            )
        except _MistralRequestError as exc:
            last_error = exc
            if exc.can_fallback_model:
                continue
            raise ValueError(str(exc)) from exc

    raise ValueError(
        f"Aucun modele Mistral disponible. Testes : {', '.join(tried)}. "
        "Definissez MISTRAL_MODEL dans backend/.env."
    ) from last_error
