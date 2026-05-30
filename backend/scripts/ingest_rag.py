"""
Rebuild the RAG index from all PDFs in backend/data/rag/.

Usage (from the backend/ directory):
    python scripts/ingest_rag.py

Requires MISTRAL_API_KEY in backend/.env.
"""

import json
import sys
import time
from pathlib import Path

import httpx
import numpy as np
from pypdf import PdfReader

_RAG_DIR = Path(__file__).resolve().parent.parent / "data" / "rag"
_CHUNKS_FILE = _RAG_DIR / "chunks.json"
_EMBEDDINGS_FILE = _RAG_DIR / "embeddings.npy"
_EMBED_URL = "https://api.mistral.ai/v1/embeddings"
_EMBED_MODEL = "mistral-embed"
_CHUNK_SIZE = 700
_OVERLAP = 200


def _load_api_key() -> str:
    env_file = Path(__file__).resolve().parent.parent / ".env"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line.startswith("MISTRAL_API_KEY="):
                return line.split("=", 1)[1].strip().strip('"').strip("'")
    import os
    return os.getenv("MISTRAL_API_KEY", "")


def _extract_text(pdf_path: Path) -> str:
    reader = PdfReader(str(pdf_path))
    parts = []
    for page in reader.pages:
        text = page.extract_text()
        if text:
            parts.append(text)
    return "\n".join(parts)


def _chunk(text: str) -> list[str]:
    chunks = []
    start = 0
    while start < len(text):
        end = start + _CHUNK_SIZE
        chunks.append(text[start:end])
        start += _CHUNK_SIZE - _OVERLAP
    return [c.strip() for c in chunks if c.strip()]


def _embed_batch(texts: list[str], api_key: str) -> list[list[float]]:
    batch_size = 32
    all_vectors = []
    for i in range(0, len(texts), batch_size):
        batch = texts[i : i + batch_size]
        for attempt in range(3):
            try:
                resp = httpx.post(
                    _EMBED_URL,
                    headers={
                        "Authorization": f"Bearer {api_key}",
                        "Content-Type": "application/json",
                    },
                    json={"model": _EMBED_MODEL, "input": batch},
                    timeout=60.0,
                )
                resp.raise_for_status()
                data = resp.json()["data"]
                all_vectors.extend([item["embedding"] for item in data])
                break
            except Exception as exc:
                if attempt == 2:
                    raise RuntimeError(f"Embedding failed after 3 attempts: {exc}") from exc
                time.sleep(2 ** attempt)
        print(f"  embedded {min(i + batch_size, len(texts))}/{len(texts)} chunks")
    return all_vectors


def main() -> None:
    api_key = _load_api_key()
    if not api_key:
        sys.exit("ERROR: MISTRAL_API_KEY not found in backend/.env")

    pdfs = sorted(_RAG_DIR.glob("*.pdf"))
    if not pdfs:
        sys.exit(f"ERROR: no PDF files found in {_RAG_DIR}")

    print(f"Found {len(pdfs)} PDF(s):")
    for p in pdfs:
        print(f"  {p.name}")

    all_chunks: list[str] = []
    for pdf in pdfs:
        print(f"\nExtracting text from {pdf.name}...")
        text = _extract_text(pdf)
        chunks = _chunk(text)
        print(f"  -> {len(chunks)} chunks")
        all_chunks.extend(chunks)

    print(f"\nTotal chunks: {len(all_chunks)}")
    print("Generating embeddings via Mistral API...")
    vectors = _embed_batch(all_chunks, api_key)

    matrix = np.array(vectors, dtype=np.float32)
    np.save(str(_EMBEDDINGS_FILE), matrix)
    with open(_CHUNKS_FILE, "w", encoding="utf-8") as f:
        json.dump(all_chunks, f, ensure_ascii=False, indent=2)

    print(f"\nDone. Index saved:")
    print(f"  {_CHUNKS_FILE}  ({len(all_chunks)} chunks)")
    print(f"  {_EMBEDDINGS_FILE}  (shape {matrix.shape})")


if __name__ == "__main__":
    main()
