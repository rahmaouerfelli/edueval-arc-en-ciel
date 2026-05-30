"""
Liste des enseignantes avec leur niveau associé.
.
"""

NIVEAUX = [
    {"id": "niveau_1", "ordre": 1, "nom": "Petite Section Niveau 1"},
    {"id": "niveau_2", "ordre": 2, "nom": "Petite Section Niveau 2"},
    {"id": "niveau_3", "ordre": 3, "nom": "Petite Section Niveau 3"},
    {"id": "niveau_4", "ordre": 4, "nom": "Moyenne Section Niveau 1"},
    {"id": "niveau_5", "ordre": 5, "nom": "Moyenne Section Niveau 2"},
    {"id": "niveau_6", "ordre": 6, "nom": "Moyenne Section Niveau 3"},
    {"id": "niveau_7", "ordre": 7, "nom": "Grande Section Niveau 1"},
    {"id": "niveau_8", "ordre": 8, "nom": "Grande Section Niveau 2 (Finale)"},
]

ENSEIGNANTES = [
    {"id": "ens_1", "nom": "Fatma Ben Ali",  "niveauId": "niveau_1"},
    {"id": "ens_2", "nom": "Sonia Trabelsi", "niveauId": "niveau_2"},
    {"id": "ens_3", "nom": "Amira Chaabane", "niveauId": "niveau_3"},
    {"id": "ens_4", "nom": "Nadia Bouaziz",  "niveauId": "niveau_4"},
    {"id": "ens_5", "nom": "Rim Jelassi",    "niveauId": "niveau_5"},
    {"id": "ens_6", "nom": "Hela Mbarki",    "niveauId": "niveau_6"},
    {"id": "ens_7", "nom": "Salma Khedher",  "niveauId": "niveau_7"},
    {"id": "ens_8", "nom": "Ines Hamdi",     "niveauId": "niveau_8"},
]

# Niveau lookup
_niveau_map = {n["id"]: n for n in NIVEAUX}

def get_all_enseignantes():
    return [
        {**e, "niveau": _niveau_map[e["niveauId"]]}
        for e in ENSEIGNANTES
    ]

def get_enseignante_by_id(ens_id: str):
    for e in ENSEIGNANTES:
        if e["id"] == ens_id:
            return {**e, "niveau": _niveau_map[e["niveauId"]]}
    return None