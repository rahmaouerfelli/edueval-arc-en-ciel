"""
Mock student data per class level.

"""

from typing import List, Dict

MOCK_STUDENTS: Dict[str, List[dict]] = {
    "PS-1": [
        {"id": "ps1-001", "name": "Adam Ben Ali", "cycle": "PS", "level": 1},
        {"id": "ps1-002", "name": "Lina Chaabane", "cycle": "PS", "level": 1},
        {"id": "ps1-003", "name": "Yasmine Trabelsi", "cycle": "PS", "level": 1},
        {"id": "ps1-004", "name": "Omar Bouzid", "cycle": "PS", "level": 1},
        {"id": "ps1-005", "name": "Nour Hamdi", "cycle": "PS", "level": 1},
        {"id": "ps1-006", "name": "Rania Mejri", "cycle": "PS", "level": 1},
    ],
    "PS-2": [
        {"id": "ps2-001", "name": "Amir Sellami", "cycle": "PS", "level": 2},
        {"id": "ps2-002", "name": "Fatma Cherif", "cycle": "PS", "level": 2},
        {"id": "ps2-003", "name": "Khaled Mansouri", "cycle": "PS", "level": 2},
        {"id": "ps2-004", "name": "Sara Bouaziz", "cycle": "PS", "level": 2},
        {"id": "ps2-005", "name": "Ines Dridi", "cycle": "PS", "level": 2},
    ],
    "PS-3": [
        {"id": "ps3-001", "name": "Rim Ben Youssef", "cycle": "PS", "level": 3},
        {"id": "ps3-002", "name": "Tarek Guesmi", "cycle": "PS", "level": 3},
        {"id": "ps3-003", "name": "Dina Ferchichi", "cycle": "PS", "level": 3},
        {"id": "ps3-004", "name": "Walid Elloumi", "cycle": "PS", "level": 3},
    ],
    "MS-1": [
        {"id": "ms1-001", "name": "Hana Ben Salah", "cycle": "MS", "level": 1},
        {"id": "ms1-002", "name": "Ramzi Ayari", "cycle": "MS", "level": 1},
        {"id": "ms1-003", "name": "Mariem Khedher", "cycle": "MS", "level": 1},
        {"id": "ms1-004", "name": "Bilel Zouari", "cycle": "MS", "level": 1},
        {"id": "ms1-005", "name": "Amira Fakhfakh", "cycle": "MS", "level": 1},
    ],
    "MS-2": [
        {"id": "ms2-001", "name": "Sami Hmidi", "cycle": "MS", "level": 2},
        {"id": "ms2-002", "name": "Leila Ben Romdhane", "cycle": "MS", "level": 2},
        {"id": "ms2-003", "name": "Mehdi Zarrougui", "cycle": "MS", "level": 2},
        {"id": "ms2-004", "name": "Chayma Gharbi", "cycle": "MS", "level": 2},
    ],
    "MS-3": [
        {"id": "ms3-001", "name": "Fares Khelil", "cycle": "MS", "level": 3},
        {"id": "ms3-002", "name": "Nesrine Bel Hadj", "cycle": "MS", "level": 3},
        {"id": "ms3-003", "name": "Zied Ben Fredj", "cycle": "MS", "level": 3},
        {"id": "ms3-004", "name": "Asma Riahi", "cycle": "MS", "level": 3},
    ],
    "GS-1": [
        {"id": "gs1-001", "name": "Hamza Jlidi", "cycle": "GS", "level": 1},
        {"id": "gs1-002", "name": "Rahma Ben Amor", "cycle": "GS", "level": 1},
        {"id": "gs1-003", "name": "Islem Baccouche", "cycle": "GS", "level": 1},
        {"id": "gs1-004", "name": "Syrine Toumi", "cycle": "GS", "level": 1},
        {"id": "gs1-005", "name": "Jawher Saidane", "cycle": "GS", "level": 1},
    ],
    "GS-FINALE": [
        {"id": "gsf-001", "name": "Rym Ben Mahmoud", "cycle": "GS", "level": "finale"},
        {"id": "gsf-002", "name": "Aziz Meddeb", "cycle": "GS", "level": "finale"},
        {"id": "gsf-003", "name": "Jihene Chaari", "cycle": "GS", "level": "finale"},
        {"id": "gsf-004", "name": "Nabil Oueslati", "cycle": "GS", "level": "finale"},
        {"id": "gsf-005", "name": "Sabrine Haj Ali", "cycle": "GS", "level": "finale"},
    ],
}

CLASS_KEYS = list(MOCK_STUDENTS.keys())

def get_students_by_class(class_key: str) -> List[dict]:
    return MOCK_STUDENTS.get(class_key, [])

def get_all_class_keys() -> List[str]:
    return CLASS_KEYS

def get_student_by_id(student_id: str) -> dict | None:
    for students in MOCK_STUDENTS.values():
        for s in students:
            if s["id"] == student_id:
                return s
    return None