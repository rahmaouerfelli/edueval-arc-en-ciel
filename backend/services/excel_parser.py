import pandas as pd
from pathlib import Path
from typing import List, Dict

# Direct absolute path — no config dependency
BASE_DIR = Path(__file__).resolve().parent.parent  # = backend/
EXCEL_PATH = BASE_DIR / "suivi_sections_1.xlsx"

SHEET_MAP = {
    "PS-1":      "PS — Niveau 1",
    "PS-2":      "PS — Niveau 2",
    "PS-3":      "PS — Niveau 3",
    "MS-1":      "MS — Niveau 1",
    "MS-2":      "MS — Niveau 2",
    "MS-3":      "MS — Niveau 3",
    "GS-1":      "GS — Niveau 1",
    "GS-FINALE": "GS — Finale Formation",
}

SPECIALIZATION_KEYWORDS = {
    "Chocolat":    ["CHOCOLAT", "CHOCOLATE"],
    "Faux bijoux": ["BIJOUX", "BIJOU", "PERLE"],
    "Pâtisserie":  ["PATISSERIE", "PÂTISSERIE", "MOULE", "FOUET",
                    "BATTEUR", "RECETTE", "BALANCE", "CERCLE", "COLORANT"],
}

def _clean(text: str) -> str:
    if not isinstance(text, str):
        return ""
    return text.strip().lstrip("•").strip()

def _is_section_header(text: str) -> bool:
    t = text.strip()
    return t.startswith("▌") or t.startswith("■") or t.startswith("●")

def _detect_specialization(criterion: str) -> str | None:
    upper = criterion.upper()
    for spec, keywords in SPECIALIZATION_KEYWORDS.items():
        if any(kw in upper for kw in keywords):
            return spec
    return None

def get_criteria_for_class(class_key: str) -> List[Dict]:
    sheet_name = SHEET_MAP.get(class_key)
    if not sheet_name:
        print(f"[Parser] Unknown class: {class_key}")
        return []

    if not EXCEL_PATH.exists():
        print(f"[Parser] Excel not found at: {EXCEL_PATH}")
        return []

    try:
        df = pd.read_excel(EXCEL_PATH, sheet_name=sheet_name, header=None)
    except Exception as e:
        print(f"[Parser] Error reading sheet '{sheet_name}': {e}")
        return []

    criteria = []
    current_category = "Général"
    crit_id = 1

    for _, row in df.iterrows():
        raw_text = row.iloc[0]
        raw_weight = row.iloc[1] if len(row) > 1 else None

        text = str(raw_text).strip() if pd.notna(raw_text) else ""
        if not text or text == "nan":
            continue

        # Skip header rows
        if "Compétences" in text and "Critères" in text:
            continue
        if text == sheet_name:
            continue

        # Section header (▌ AUTONOMIE etc.)
        if _is_section_header(text):
            current_category = text.strip().lstrip("▌■●").strip()
            continue

        cleaned = _clean(text)
        if not cleaned:
            continue

        # Parse target score / expected level for the criterion from Excel
        target_score = None
        if pd.notna(raw_weight):
            try:
                w = int(float(str(raw_weight)))
                if 1 <= w <= 5:
                    target_score = w
            except (ValueError, TypeError):
                pass

        # No valid score → treat as sub-category label
        if target_score is None:
            current_category = cleaned
            continue

        criteria.append({
            "id": crit_id,
            "criterion": cleaned,
            "category": current_category,
            "target_score": target_score,
            # Kept temporarily for backward compatibility with any existing consumers.
            "weight": target_score,
            "specialization": _detect_specialization(cleaned) if class_key == "GS-FINALE" else None,
        })
        crit_id += 1

    print(f"[Parser] {len(criteria)} criteria loaded for {class_key}")
    return criteria


def get_all_classes_criteria() -> Dict[str, List[Dict]]:
    return {k: get_criteria_for_class(k) for k in SHEET_MAP.keys()}
