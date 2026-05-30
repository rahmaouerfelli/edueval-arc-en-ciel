import json
import logging
from pathlib import Path
from typing import List

import httpx
import numpy as np

from config import settings

_logger = logging.getLogger(__name__)

_RAG_DIR = Path(__file__).resolve().parent.parent / "data" / "rag"
_CHUNKS_FILE = _RAG_DIR / "chunks.json"
_EMBEDDINGS_FILE = _RAG_DIR / "embeddings.npy"
_EMBED_URL = "https://api.mistral.ai/v1/embeddings"
_EMBED_MODEL = "mistral-embed"
_MIN_SIMILARITY = 0.3

_chunks: List[str] = []
_embeddings: np.ndarray | None = None


def _load_index() -> None:
    global _chunks, _embeddings
    if not _CHUNKS_FILE.exists() or not _EMBEDDINGS_FILE.exists():
        _logger.warning(
            "RAG index not found at %s — run scripts/ingest_rag.py first", _RAG_DIR
        )
        return
    with open(_CHUNKS_FILE, encoding="utf-8") as f:
        _chunks = json.load(f)
    _embeddings = np.load(str(_EMBEDDINGS_FILE))
    _logger.info("RAG index loaded: %d chunks", len(_chunks))


def _cosine_scores(query_vec: np.ndarray, matrix: np.ndarray) -> np.ndarray:
    q = query_vec / (np.linalg.norm(query_vec) + 1e-10)
    norms = np.linalg.norm(matrix, axis=1, keepdims=True) + 1e-10
    return (matrix / norms) @ q


async def _embed(text: str) -> np.ndarray | None:
    key = settings.mistral_api_key.strip()
    if not key:
        return None
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                _EMBED_URL,
                headers={
                    "Authorization": f"Bearer {key}",
                    "Content-Type": "application/json",
                },
                json={"model": _EMBED_MODEL, "input": [text]},
            )
            resp.raise_for_status()
            vector = resp.json()["data"][0]["embedding"]
            return np.array(vector, dtype=np.float32)
    except Exception as exc:
        _logger.warning("RAG embed failed: %s", exc)
        return None


async def retrieve(query: str, top_k: int = 3) -> List[str]:
    """Return the top_k most relevant passages for query, or [] if unavailable."""
    if not _chunks or _embeddings is None:
        return []
    query_vec = await _embed(query)
    if query_vec is None:
        return []
    scores = _cosine_scores(query_vec, _embeddings)
    top_idx = np.argsort(scores)[::-1][:top_k]
    return [_chunks[i] for i in top_idx if scores[i] >= _MIN_SIMILARITY]


_load_index()