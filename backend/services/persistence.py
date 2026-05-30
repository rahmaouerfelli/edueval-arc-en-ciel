from __future__ import annotations

import json
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any, Dict, Iterable, Iterator, List, Optional

from config import settings
from mock.enseignantes import ENSEIGNANTES, NIVEAUX, get_enseignante_by_id as get_mock_enseignante_by_id
from mock.enseignantes import get_all_enseignantes as get_mock_enseignantes
from mock.students import CLASS_KEYS, MOCK_STUDENTS, get_student_by_id as get_mock_student_by_id
from mock.students import get_students_by_class as get_mock_students_by_class


CLASS_KEY_BY_NIVEAU_ID = {
    "niveau_1": "PS-1",
    "niveau_2": "PS-2",
    "niveau_3": "PS-3",
    "niveau_4": "MS-1",
    "niveau_5": "MS-2",
    "niveau_6": "MS-3",
    "niveau_7": "GS-1",
    "niveau_8": "GS-FINALE",
}

CLASS_METADATA_BY_KEY = {
    "PS-1": {"cycle": "PS", "level": "1"},
    "PS-2": {"cycle": "PS", "level": "2"},
    "PS-3": {"cycle": "PS", "level": "3"},
    "MS-1": {"cycle": "MS", "level": "1"},
    "MS-2": {"cycle": "MS", "level": "2"},
    "MS-3": {"cycle": "MS", "level": "3"},
    "GS-1": {"cycle": "GS", "level": "1"},
    "GS-FINALE": {"cycle": "GS", "level": "finale"},
}

NIVEAU_BY_ID = {niveau["id"]: niveau for niveau in NIVEAUX}
_BOOTSTRAPPED = False


def _utcnow() -> str:
    return datetime.now(timezone.utc).isoformat()


def _json_dumps(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False)


def _json_loads(value: Optional[str], default: Any) -> Any:
    if not value:
        return default
    try:
        return json.loads(value)
    except json.JSONDecodeError:
        return default


def _normalize_level(value: Any) -> Any:
    if isinstance(value, str) and value.isdigit():
        return int(value)
    return value


def _student_from_row(row: sqlite3.Row) -> Dict[str, Any]:
    return {
        "id": row["id"],
        "name": row["name"],
        "cycle": row["cycle"],
        "level": _normalize_level(row["level"]),
    }


def _teacher_from_row(row: sqlite3.Row) -> Dict[str, Any]:
    niveau_id = row["niveau_id"]
    niveau = NIVEAU_BY_ID.get(
        niveau_id,
        {
            "id": niveau_id,
            "ordre": None,
            "nom": row["niveau_nom"],
        },
    )
    return {
        "id": row["id"],
        "nom": row["nom"],
        "niveauId": niveau_id,
        "niveau": niveau,
    }


def _evaluation_summary_from_row(row: sqlite3.Row) -> Dict[str, Any]:
    return {
        "evaluation_id": row["id"],
        "batch_id": row["batch_id"],
        "student_id": row["student_id"],
        "teacher_id": row["teacher_id"],
        "class_key": row["class_key"],
        "evaluation_mode": row["evaluation_mode"],
        "rank_in_batch": row["rank_in_batch"],
        "created_at": row["created_at"],
        "result": _json_loads(row["result_json"], {}),
        "radar": _json_loads(row["radar_json"], None),
        "specialization": _json_loads(row["specialization_json"], None),
        "promotion_eligible": bool(row["promotion_eligible"]),
        "chart_explanation": row["chart_explanation"],
        "ai_report": row["ai_report"],
    }


@contextmanager
def get_connection() -> Iterator[sqlite3.Connection]:
    db_path = settings.sqlite_path
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    # OneDrive-backed workspaces can reject SQLite's default journal writes.
    conn.execute("PRAGMA journal_mode = MEMORY")
    conn.execute("PRAGMA synchronous = OFF")
    conn.execute("PRAGMA temp_store = MEMORY")
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def bootstrap_database(force: bool = False) -> None:
    global _BOOTSTRAPPED
    if _BOOTSTRAPPED and not force:
        return
    init_database()
    sync_reference_data()
    _BOOTSTRAPPED = True


def _ensure_bootstrapped() -> None:
    if not _BOOTSTRAPPED:
        bootstrap_database()


def init_database() -> None:
    with get_connection() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS students (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                cycle TEXT NOT NULL,
                level TEXT NOT NULL,
                class_key TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS enseignantes (
                id TEXT PRIMARY KEY,
                nom TEXT NOT NULL,
                niveau_id TEXT NOT NULL,
                niveau_nom TEXT NOT NULL,
                class_key TEXT UNIQUE,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS evaluation_batches (
                id TEXT PRIMARY KEY,
                class_key TEXT NOT NULL,
                teacher_id TEXT,
                student_count INTEGER NOT NULL,
                class_average REAL NOT NULL,
                educator_summary TEXT,
                director_summary TEXT,
                created_at TEXT NOT NULL,
                FOREIGN KEY (teacher_id) REFERENCES enseignantes(id)
            );

            CREATE TABLE IF NOT EXISTS evaluations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                batch_id TEXT,
                student_id TEXT NOT NULL,
                teacher_id TEXT,
                class_key TEXT NOT NULL,
                evaluation_mode TEXT NOT NULL CHECK (evaluation_mode IN ('individual', 'class')),
                rank_in_batch INTEGER,
                total_score REAL NOT NULL,
                required_score REAL NOT NULL,
                max_possible REAL NOT NULL,
                percentage REAL NOT NULL,
                avg_score REAL NOT NULL,
                required_avg_score REAL NOT NULL,
                threshold_attainment_pct REAL NOT NULL,
                threshold_gap REAL NOT NULL,
                criteria_met INTEGER NOT NULL,
                criteria_count INTEGER NOT NULL,
                promotion_eligible INTEGER NOT NULL,
                result_json TEXT NOT NULL,
                radar_json TEXT,
                chart_explanation TEXT,
                ai_report TEXT,
                specialization_json TEXT,
                created_at TEXT NOT NULL,
                FOREIGN KEY (batch_id) REFERENCES evaluation_batches(id) ON DELETE SET NULL,
                FOREIGN KEY (student_id) REFERENCES students(id),
                FOREIGN KEY (teacher_id) REFERENCES enseignantes(id)
            );

            CREATE TABLE IF NOT EXISTS evaluation_scores (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                evaluation_id INTEGER NOT NULL,
                criterion_id INTEGER NOT NULL,
                criterion_label TEXT NOT NULL,
                category TEXT NOT NULL,
                target_score INTEGER NOT NULL,
                actual_score INTEGER NOT NULL,
                specialization TEXT,
                met_expected INTEGER NOT NULL,
                FOREIGN KEY (evaluation_id) REFERENCES evaluations(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS evaluation_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                evaluation_id INTEGER,
                batch_id TEXT,
                event_type TEXT NOT NULL,
                payload_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (evaluation_id) REFERENCES evaluations(id) ON DELETE CASCADE,
                FOREIGN KEY (batch_id) REFERENCES evaluation_batches(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_students_class_key
                ON students(class_key);
            CREATE INDEX IF NOT EXISTS idx_enseignantes_class_key
                ON enseignantes(class_key);
            CREATE INDEX IF NOT EXISTS idx_evaluations_student_id
                ON evaluations(student_id, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_evaluations_class_key
                ON evaluations(class_key, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_evaluations_batch_id
                ON evaluations(batch_id);
            CREATE INDEX IF NOT EXISTS idx_scores_evaluation_id
                ON evaluation_scores(evaluation_id);
            CREATE INDEX IF NOT EXISTS idx_history_evaluation_id
                ON evaluation_history(evaluation_id, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_history_batch_id
                ON evaluation_history(batch_id, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_batches_class_key
                ON evaluation_batches(class_key, created_at DESC);

            CREATE TABLE IF NOT EXISTS fundraising_websites (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                url TEXT NOT NULL UNIQUE,
                label TEXT NOT NULL,
                last_checked_at TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS fundraising_opportunities (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                website_id INTEGER NOT NULL,
                title TEXT NOT NULL,
                description TEXT,
                deadline TEXT,
                amount TEXT,
                source_url TEXT,
                contact_email TEXT,
                contact_name TEXT,
                is_new INTEGER NOT NULL DEFAULT 1,
                discovered_at TEXT NOT NULL,
                FOREIGN KEY (website_id) REFERENCES fundraising_websites(id) ON DELETE CASCADE,
                UNIQUE(website_id, title)
            );

            CREATE TABLE IF NOT EXISTS fundraising_emails (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                opportunity_id INTEGER,
                recipient_name TEXT,
                recipient_email TEXT,
                subject TEXT NOT NULL,
                body TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'draft',
                drafted_at TEXT NOT NULL,
                sent_at TEXT,
                notes TEXT,
                FOREIGN KEY (opportunity_id) REFERENCES fundraising_opportunities(id) ON DELETE SET NULL
            );

            CREATE INDEX IF NOT EXISTS idx_fundraising_opps_website
                ON fundraising_opportunities(website_id, discovered_at DESC);
            CREATE INDEX IF NOT EXISTS idx_fundraising_emails_status
                ON fundraising_emails(status, drafted_at DESC);

            CREATE TABLE IF NOT EXISTS org_profile (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                name TEXT NOT NULL DEFAULT '',
                mission TEXT NOT NULL DEFAULT '',
                activities TEXT NOT NULL DEFAULT '',
                target_audience TEXT NOT NULL DEFAULT '',
                team TEXT NOT NULL DEFAULT '',
                contact_email TEXT NOT NULL DEFAULT '',
                phone TEXT NOT NULL DEFAULT '',
                address TEXT NOT NULL DEFAULT ''
            );
            """
        )
        _defaults = (
            "Arc en Ciel",
            "Éducation spécialisée et accompagnement d'enfants en situation de handicap.",
            "Suivi pédagogique individualisé, évaluation des acquis, orientation scolaire et professionnelle, soutien aux familles, intégration sociale.",
            "Enfants et jeunes adultes en situation de handicap (troubles cognitifs, moteurs, sensoriels et troubles du spectre autistique).",
            "Éducateurs spécialisés, orthophonistes, psychologues et bénévoles formés.",
            "marzoukagent@gmail.com",
        )
        conn.execute(
            """
            INSERT OR IGNORE INTO org_profile
                (id, name, mission, activities, target_audience, team, contact_email, phone, address)
            VALUES (1, ?, ?, ?, ?, ?, ?, '', '')
            """,
            _defaults,
        )
        # Clean up opportunities whose source_url is just the website root (no specific page).
        conn.execute(
            """
            UPDATE fundraising_opportunities
            SET source_url = NULL
            WHERE source_url IS NOT NULL
              AND id IN (
                SELECT o.id FROM fundraising_opportunities o
                JOIN fundraising_websites w ON w.id = o.website_id
                WHERE LOWER(RTRIM(o.source_url, '/')) = LOWER(RTRIM(w.url, '/'))
              )
            """
        )


def sync_reference_data() -> None:
    _ensure_bootstrapped_reference_tables()
    timestamp = _utcnow()

    with get_connection() as conn:
        for class_key, students in MOCK_STUDENTS.items():
            for student in students:
                conn.execute(
                    """
                    INSERT INTO students (
                        id, name, cycle, level, class_key, created_at, updated_at
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(id) DO UPDATE SET
                        name = excluded.name,
                        cycle = excluded.cycle,
                        level = excluded.level,
                        class_key = excluded.class_key,
                        updated_at = excluded.updated_at
                    """,
                    (
                        student["id"],
                        student["name"],
                        student["cycle"],
                        str(student["level"]),
                        class_key,
                        timestamp,
                        timestamp,
                    ),
                )

        for teacher in ENSEIGNANTES:
            class_key = CLASS_KEY_BY_NIVEAU_ID.get(teacher["niveauId"])
            niveau = NIVEAU_BY_ID.get(teacher["niveauId"], {})
            conn.execute(
                """
                INSERT INTO enseignantes (
                    id, nom, niveau_id, niveau_nom, class_key, created_at, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    nom = excluded.nom,
                    niveau_id = excluded.niveau_id,
                    niveau_nom = excluded.niveau_nom,
                    class_key = excluded.class_key,
                    updated_at = excluded.updated_at
                """,
                (
                    teacher["id"],
                    teacher["nom"],
                    teacher["niveauId"],
                    niveau.get("nom", ""),
                    class_key,
                    timestamp,
                    timestamp,
                ),
            )


def _ensure_bootstrapped_reference_tables() -> None:
    global _BOOTSTRAPPED
    if _BOOTSTRAPPED:
        return
    init_database()


def list_class_keys() -> List[str]:
    _ensure_bootstrapped()
    with get_connection() as conn:
        rows = conn.execute("SELECT DISTINCT class_key FROM students").fetchall()

    known_keys = {row["class_key"] for row in rows}
    if not known_keys:
        return list(CLASS_KEYS)
    return [class_key for class_key in CLASS_KEYS if class_key in known_keys]


def list_students_by_class(class_key: str) -> List[Dict[str, Any]]:
    _ensure_bootstrapped()
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT id, name, cycle, level
            FROM students
            WHERE class_key = ?
            ORDER BY name COLLATE NOCASE
            """,
            (class_key,),
        ).fetchall()

    if rows:
        return [_student_from_row(row) for row in rows]
    return get_mock_students_by_class(class_key)


def list_all_students() -> List[Dict[str, Any]]:
    _ensure_bootstrapped()
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT id, name, cycle, level, class_key
            FROM students
            ORDER BY name COLLATE NOCASE
            """
        ).fetchall()

    if rows:
        students = []
        for row in rows:
            student = _student_from_row(row)
            student["class_key"] = row["class_key"]
            students.append(student)
        return students

    return [
        {
            **student,
            "class_key": class_key,
        }
        for class_key, students in MOCK_STUDENTS.items()
        for student in students
    ]


def get_student_by_id(student_id: str) -> Optional[Dict[str, Any]]:
    _ensure_bootstrapped()
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT id, name, cycle, level
            FROM students
            WHERE id = ?
            """,
            (student_id,),
        ).fetchone()

    if row:
        return _student_from_row(row)
    return get_mock_student_by_id(student_id)


def list_enseignantes() -> List[Dict[str, Any]]:
    _ensure_bootstrapped()
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT id, nom, niveau_id, niveau_nom
            FROM enseignantes
            ORDER BY niveau_id
            """
        ).fetchall()

    if rows:
        return [_teacher_from_row(row) for row in rows]
    return get_mock_enseignantes()


def get_enseignante_by_id(ens_id: str) -> Optional[Dict[str, Any]]:
    _ensure_bootstrapped()
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT id, nom, niveau_id, niveau_nom
            FROM enseignantes
            WHERE id = ?
            """,
            (ens_id,),
        ).fetchone()

    if row:
        return _teacher_from_row(row)
    return get_mock_enseignante_by_id(ens_id)


def get_enseignante_for_class(class_key: str) -> Optional[Dict[str, Any]]:
    _ensure_bootstrapped()
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT id, nom, niveau_id, niveau_nom
            FROM enseignantes
            WHERE class_key = ?
            LIMIT 1
            """,
            (class_key,),
        ).fetchone()

    if row:
        return _teacher_from_row(row)
    return None


def upsert_student(
    *,
    student_id: str,
    name: str,
    class_key: str,
) -> Dict[str, Any]:
    _ensure_bootstrapped()

    metadata = CLASS_METADATA_BY_KEY.get(class_key)
    if not metadata:
        raise ValueError(f"Unknown class_key '{class_key}'")

    timestamp = _utcnow()

    with get_connection() as conn:
        existing_row = conn.execute(
            """
            SELECT created_at
            FROM students
            WHERE id = ?
            """,
            (student_id,),
        ).fetchone()

        conn.execute(
            """
            INSERT INTO students (
                id, name, cycle, level, class_key, created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                cycle = excluded.cycle,
                level = excluded.level,
                class_key = excluded.class_key,
                updated_at = excluded.updated_at
            """,
            (
                student_id,
                name,
                metadata["cycle"],
                metadata["level"],
                class_key,
                existing_row["created_at"] if existing_row else timestamp,
                timestamp,
            ),
        )

    return {
        "id": student_id,
        "name": name,
        "cycle": metadata["cycle"],
        "level": _normalize_level(metadata["level"]),
        "class_key": class_key,
    }


def _insert_evaluation(
    conn: sqlite3.Connection,
    *,
    batch_id: Optional[str],
    student_id: str,
    teacher_id: Optional[str],
    class_key: str,
    evaluation_mode: str,
    rank_in_batch: Optional[int],
    result: Dict[str, Any],
    radar: Optional[Dict[str, Any]],
    chart_explanation: Optional[str],
    ai_report: Optional[str],
    specialization: Optional[Dict[str, Any]],
    created_at: str,
) -> int:
    cursor = conn.execute(
        """
        INSERT INTO evaluations (
            batch_id,
            student_id,
            teacher_id,
            class_key,
            evaluation_mode,
            rank_in_batch,
            total_score,
            required_score,
            max_possible,
            percentage,
            avg_score,
            required_avg_score,
            threshold_attainment_pct,
            threshold_gap,
            criteria_met,
            criteria_count,
            promotion_eligible,
            result_json,
            radar_json,
            chart_explanation,
            ai_report,
            specialization_json,
            created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            batch_id,
            student_id,
            teacher_id,
            class_key,
            evaluation_mode,
            rank_in_batch,
            result["total_score"],
            result["required_score"],
            result["max_possible"],
            result["percentage"],
            result["avg_score"],
            result["required_avg_score"],
            result["threshold_attainment_pct"],
            result["threshold_gap"],
            result["criteria_met"],
            result["criteria_count"],
            int(bool(result["promotion_eligible"])),
            _json_dumps(result),
            _json_dumps(radar) if radar else None,
            chart_explanation,
            ai_report,
            _json_dumps(specialization) if specialization else None,
            created_at,
        ),
    )
    return int(cursor.lastrowid)


def _insert_score_rows(
    conn: sqlite3.Connection,
    evaluation_id: int,
    criteria: Iterable[Dict[str, Any]],
    scores: Dict[int, int],
) -> None:
    rows = []
    for criterion in criteria:
        criterion_id = int(criterion["id"])
        actual_score = int(scores.get(criterion_id, 0) or 0)
        target_score = int(
            criterion.get("target_score", criterion.get("weight", 0)) or 0
        )
        rows.append(
            (
                evaluation_id,
                criterion_id,
                criterion["criterion"],
                criterion["category"],
                target_score,
                actual_score,
                criterion.get("specialization"),
                int(actual_score >= target_score),
            )
        )

    conn.executemany(
        """
        INSERT INTO evaluation_scores (
            evaluation_id,
            criterion_id,
            criterion_label,
            category,
            target_score,
            actual_score,
            specialization,
            met_expected
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        rows,
    )


def _insert_history_event(
    conn: sqlite3.Connection,
    *,
    event_type: str,
    payload: Dict[str, Any],
    created_at: str,
    evaluation_id: Optional[int] = None,
    batch_id: Optional[str] = None,
) -> None:
    conn.execute(
        """
        INSERT INTO evaluation_history (
            evaluation_id,
            batch_id,
            event_type,
            payload_json,
            created_at
        )
        VALUES (?, ?, ?, ?, ?)
        """,
        (
            evaluation_id,
            batch_id,
            event_type,
            _json_dumps(payload),
            created_at,
        ),
    )


def save_individual_evaluation(
    *,
    student: Dict[str, Any],
    class_key: str,
    criteria: List[Dict[str, Any]],
    scores: Dict[int, int],
    result: Dict[str, Any],
    radar: Dict[str, Any],
    chart_explanation: str,
    ai_report: str,
    specialization: Optional[Dict[str, Any]],
    teacher_id: Optional[str] = None,
) -> int:
    _ensure_bootstrapped()
    created_at = _utcnow()
    resolved_teacher = teacher_id or (get_enseignante_for_class(class_key) or {}).get("id")

    with get_connection() as conn:
        evaluation_id = _insert_evaluation(
            conn,
            batch_id=None,
            student_id=student["id"],
            teacher_id=resolved_teacher,
            class_key=class_key,
            evaluation_mode="individual",
            rank_in_batch=None,
            result=result,
            radar=radar,
            chart_explanation=chart_explanation,
            ai_report=ai_report,
            specialization=specialization,
            created_at=created_at,
        )
        _insert_score_rows(conn, evaluation_id, criteria, scores)
        _insert_history_event(
            conn,
            evaluation_id=evaluation_id,
            event_type="evaluation_created",
            payload={
                "student": student,
                "class_key": class_key,
                "teacher_id": resolved_teacher,
                "evaluation_mode": "individual",
                "result": result,
                "radar": radar,
                "specialization": specialization,
            },
            created_at=created_at,
        )

    return evaluation_id


def save_class_evaluation_batch(
    *,
    class_key: str,
    criteria: List[Dict[str, Any]],
    ranked_students: List[Dict[str, Any]],
    educator_summary: str,
    director_summary: str,
    teacher_id: Optional[str] = None,
) -> str:
    _ensure_bootstrapped()
    created_at = _utcnow()
    batch_id = str(uuid.uuid4())
    resolved_teacher = teacher_id or (get_enseignante_for_class(class_key) or {}).get("id")
    class_average = (
        sum(entry["result"]["percentage"] for entry in ranked_students) / len(ranked_students)
        if ranked_students else 0
    )

    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO evaluation_batches (
                id,
                class_key,
                teacher_id,
                student_count,
                class_average,
                educator_summary,
                director_summary,
                created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                batch_id,
                class_key,
                resolved_teacher,
                len(ranked_students),
                class_average,
                educator_summary,
                director_summary,
                created_at,
            ),
        )

        _insert_history_event(
            conn,
            batch_id=batch_id,
            event_type="class_batch_created",
            payload={
                "class_key": class_key,
                "teacher_id": resolved_teacher,
                "student_count": len(ranked_students),
                "class_average": round(class_average, 2),
            },
            created_at=created_at,
        )

        for entry in ranked_students:
            evaluation_id = _insert_evaluation(
                conn,
                batch_id=batch_id,
                student_id=entry["student"]["id"],
                teacher_id=resolved_teacher,
                class_key=class_key,
                evaluation_mode="class",
                rank_in_batch=entry.get("rank"),
                result=entry["result"],
                radar=entry.get("radar"),
                chart_explanation=None,
                ai_report=None,
                specialization=None,
                created_at=created_at,
            )
            _insert_score_rows(conn, evaluation_id, criteria, entry.get("scores", {}))
            _insert_history_event(
                conn,
                evaluation_id=evaluation_id,
                batch_id=batch_id,
                event_type="evaluation_created",
                payload={
                    "student": entry["student"],
                    "class_key": class_key,
                    "teacher_id": resolved_teacher,
                    "evaluation_mode": "class",
                    "rank_in_batch": entry.get("rank"),
                    "result": entry["result"],
                },
                created_at=created_at,
            )

    return batch_id


def _get_score_rows(
    conn: sqlite3.Connection,
    evaluation_id: int,
) -> List[Dict[str, Any]]:
    rows = conn.execute(
        """
        SELECT
            criterion_id,
            criterion_label,
            category,
            target_score,
            actual_score,
            specialization,
            met_expected
        FROM evaluation_scores
        WHERE evaluation_id = ?
        ORDER BY criterion_id
        """,
        (evaluation_id,),
    ).fetchall()

    return [
        {
            "criterion_id": row["criterion_id"],
            "criterion": row["criterion_label"],
            "category": row["category"],
            "target_score": row["target_score"],
            "actual_score": row["actual_score"],
            "specialization": row["specialization"],
            "met_expected": bool(row["met_expected"]),
        }
        for row in rows
    ]


def _get_history_rows(
    conn: sqlite3.Connection,
    *,
    evaluation_id: Optional[int] = None,
    batch_id: Optional[str] = None,
) -> List[Dict[str, Any]]:
    if evaluation_id is not None:
        rows = conn.execute(
            """
            SELECT event_type, payload_json, created_at
            FROM evaluation_history
            WHERE evaluation_id = ?
            ORDER BY created_at DESC
            """,
            (evaluation_id,),
        ).fetchall()
    elif batch_id is not None:
        rows = conn.execute(
            """
            SELECT event_type, payload_json, created_at
            FROM evaluation_history
            WHERE batch_id = ?
            ORDER BY created_at DESC
            """,
            (batch_id,),
        ).fetchall()
    else:
        return []

    return [
        {
            "event_type": row["event_type"],
            "payload": _json_loads(row["payload_json"], {}),
            "created_at": row["created_at"],
        }
        for row in rows
    ]


def get_evaluation_detail(evaluation_id: int) -> Optional[Dict[str, Any]]:
    _ensure_bootstrapped()
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT *
            FROM evaluations
            WHERE id = ?
            """,
            (evaluation_id,),
        ).fetchone()

        if not row:
            return None

        evaluation = _evaluation_summary_from_row(row)
        student = conn.execute(
            "SELECT id, name, cycle, level FROM students WHERE id = ?",
            (row["student_id"],),
        ).fetchone()
        teacher = None
        if row["teacher_id"]:
            teacher = conn.execute(
                """
                SELECT id, nom, niveau_id, niveau_nom
                FROM enseignantes
                WHERE id = ?
                """,
                (row["teacher_id"],),
            ).fetchone()

        evaluation["student"] = _student_from_row(student) if student else get_mock_student_by_id(row["student_id"])
        evaluation["teacher"] = _teacher_from_row(teacher) if teacher else None
        evaluation["scores"] = _get_score_rows(conn, evaluation_id)
        evaluation["history"] = _get_history_rows(conn, evaluation_id=evaluation_id)
        return evaluation


def list_student_evaluation_history(
    student_id: str,
    *,
    limit: int = 10,
) -> List[Dict[str, Any]]:
    _ensure_bootstrapped()
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT *
            FROM evaluations
            WHERE student_id = ?
            ORDER BY created_at DESC
            LIMIT ?
            """,
            (student_id, limit),
        ).fetchall()

        history = []
        for row in rows:
            item = _evaluation_summary_from_row(row)
            teacher = None
            if row["teacher_id"]:
                teacher = conn.execute(
                    """
                    SELECT id, nom, niveau_id, niveau_nom
                    FROM enseignantes
                    WHERE id = ?
                    """,
                    (row["teacher_id"],),
                ).fetchone()
            item["teacher"] = _teacher_from_row(teacher) if teacher else None
            item["scores"] = _get_score_rows(conn, row["id"])
            item["history"] = _get_history_rows(conn, evaluation_id=row["id"])
            history.append(item)

    return history


def list_class_evaluation_batches(
    class_key: str,
    *,
    limit: int = 10,
) -> List[Dict[str, Any]]:
    _ensure_bootstrapped()
    with get_connection() as conn:
        batch_rows = conn.execute(
            """
            SELECT *
            FROM evaluation_batches
            WHERE class_key = ?
            ORDER BY created_at DESC
            LIMIT ?
            """,
            (class_key, limit),
        ).fetchall()

        history = []
        for batch_row in batch_rows:
            teacher = None
            if batch_row["teacher_id"]:
                teacher = conn.execute(
                    """
                    SELECT id, nom, niveau_id, niveau_nom
                    FROM enseignantes
                    WHERE id = ?
                    """,
                    (batch_row["teacher_id"],),
                ).fetchone()

            evaluation_rows = conn.execute(
                """
                SELECT *
                FROM evaluations
                WHERE batch_id = ?
                ORDER BY rank_in_batch ASC, created_at ASC
                """,
                (batch_row["id"],),
            ).fetchall()

            evaluations = []
            for evaluation_row in evaluation_rows:
                item = _evaluation_summary_from_row(evaluation_row)
                student = conn.execute(
                    """
                    SELECT id, name, cycle, level
                    FROM students
                    WHERE id = ?
                    """,
                    (evaluation_row["student_id"],),
                ).fetchone()
                item["student"] = (
                    _student_from_row(student)
                    if student
                    else get_mock_student_by_id(evaluation_row["student_id"])
                )
                evaluations.append(item)

            history.append(
                {
                    "batch_id": batch_row["id"],
                    "class_key": batch_row["class_key"],
                    "student_count": batch_row["student_count"],
                    "class_average": round(batch_row["class_average"], 1),
                    "educator_summary": batch_row["educator_summary"],
                    "director_summary": batch_row["director_summary"],
                    "created_at": batch_row["created_at"],
                    "teacher": _teacher_from_row(teacher) if teacher else None,
                    "history": _get_history_rows(conn, batch_id=batch_row["id"]),
                    "evaluations": evaluations,
                }
            )

    return history


# ---------------------------------------------------------------------------
# Fundraising – websites
# ---------------------------------------------------------------------------

def list_fundraising_websites() -> List[Dict[str, Any]]:
    _ensure_bootstrapped()
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT id, url, label, last_checked_at, created_at FROM fundraising_websites ORDER BY created_at DESC"
        ).fetchall()
    return [dict(row) for row in rows]


def add_fundraising_website(url: str, label: str) -> Dict[str, Any]:
    _ensure_bootstrapped()
    created_at = _utcnow()
    with get_connection() as conn:
        cursor = conn.execute(
            "INSERT INTO fundraising_websites (url, label, created_at) VALUES (?, ?, ?)",
            (url, label, created_at),
        )
        website_id = cursor.lastrowid
    return {"id": website_id, "url": url, "label": label, "last_checked_at": None, "created_at": created_at}


def delete_fundraising_website(website_id: int) -> bool:
    _ensure_bootstrapped()
    with get_connection() as conn:
        cursor = conn.execute("DELETE FROM fundraising_websites WHERE id = ?", (website_id,))
    return cursor.rowcount > 0


def update_website_last_checked(website_id: int) -> None:
    _ensure_bootstrapped()
    with get_connection() as conn:
        conn.execute(
            "UPDATE fundraising_websites SET last_checked_at = ? WHERE id = ?",
            (_utcnow(), website_id),
        )


# ---------------------------------------------------------------------------
# Fundraising – opportunities
# ---------------------------------------------------------------------------

def list_fundraising_opportunities(limit: int = 100) -> List[Dict[str, Any]]:
    _ensure_bootstrapped()
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT o.id, o.website_id, o.title, o.description, o.deadline, o.amount,
                   o.source_url, o.contact_email, o.contact_name, o.is_new, o.discovered_at,
                   w.label AS website_label, w.url AS website_url
            FROM fundraising_opportunities o
            LEFT JOIN fundraising_websites w ON w.id = o.website_id
            ORDER BY o.discovered_at DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
    return [dict(row) for row in rows]


def get_opportunity_by_id(opportunity_id: int) -> Optional[Dict[str, Any]]:
    _ensure_bootstrapped()
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT o.id, o.website_id, o.title, o.description, o.deadline, o.amount,
                   o.source_url, o.contact_email, o.contact_name, o.is_new, o.discovered_at,
                   w.label AS website_label
            FROM fundraising_opportunities o
            LEFT JOIN fundraising_websites w ON w.id = o.website_id
            WHERE o.id = ?
            """,
            (opportunity_id,),
        ).fetchone()
    return dict(row) if row else None


def add_fundraising_opportunity(
    *,
    website_id: int,
    title: str,
    description: Optional[str],
    deadline: Optional[str],
    amount: Optional[str],
    source_url: Optional[str],
    contact_email: Optional[str],
    contact_name: Optional[str],
) -> Optional[int]:
    """Insert opportunity; returns new id or None if duplicate."""
    _ensure_bootstrapped()
    discovered_at = _utcnow()
    try:
        with get_connection() as conn:
            cursor = conn.execute(
                """
                INSERT INTO fundraising_opportunities
                    (website_id, title, description, deadline, amount, source_url,
                     contact_email, contact_name, discovered_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (website_id, title, description, deadline, amount, source_url,
                 contact_email, contact_name, discovered_at),
            )
            return cursor.lastrowid
    except sqlite3.IntegrityError:
        return None


def mark_opportunity_seen(opportunity_id: int) -> None:
    _ensure_bootstrapped()
    with get_connection() as conn:
        conn.execute(
            "UPDATE fundraising_opportunities SET is_new = 0 WHERE id = ?",
            (opportunity_id,),
        )


# ---------------------------------------------------------------------------
# Fundraising – emails
# ---------------------------------------------------------------------------

def list_fundraising_emails(limit: int = 100) -> List[Dict[str, Any]]:
    _ensure_bootstrapped()
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT e.id, e.opportunity_id, e.recipient_name, e.recipient_email,
                   e.subject, e.body, e.status, e.drafted_at, e.sent_at, e.notes,
                   o.title AS opportunity_title
            FROM fundraising_emails e
            LEFT JOIN fundraising_opportunities o ON o.id = e.opportunity_id
            ORDER BY e.drafted_at DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
    return [dict(row) for row in rows]


def create_fundraising_email(
    *,
    opportunity_id: Optional[int],
    recipient_name: Optional[str],
    recipient_email: Optional[str],
    subject: str,
    body: str,
) -> int:
    _ensure_bootstrapped()
    drafted_at = _utcnow()
    with get_connection() as conn:
        cursor = conn.execute(
            """
            INSERT INTO fundraising_emails
                (opportunity_id, recipient_name, recipient_email, subject, body, drafted_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (opportunity_id, recipient_name, recipient_email, subject, body, drafted_at),
        )
        return cursor.lastrowid


def update_fundraising_email_status(email_id: int, status: str) -> None:
    _ensure_bootstrapped()
    sent_at = _utcnow() if status == "sent" else None
    with get_connection() as conn:
        if sent_at:
            conn.execute(
                "UPDATE fundraising_emails SET status = ?, sent_at = ? WHERE id = ?",
                (status, sent_at, email_id),
            )
        else:
            conn.execute(
                "UPDATE fundraising_emails SET status = ? WHERE id = ?",
                (status, email_id),
            )


def update_fundraising_email(
    email_id: int,
    *,
    recipient_name: Optional[str] = None,
    recipient_email: Optional[str] = None,
    subject: Optional[str] = None,
    body: Optional[str] = None,
    notes: Optional[str] = None,
) -> None:
    _ensure_bootstrapped()
    updates: List[str] = []
    values: List[Any] = []
    for col, val in [
        ("recipient_name", recipient_name),
        ("recipient_email", recipient_email),
        ("subject", subject),
        ("body", body),
        ("notes", notes),
    ]:
        if val is not None:
            updates.append(f"{col} = ?")
            values.append(val)
    if not updates:
        return
    values.append(email_id)
    with get_connection() as conn:
        conn.execute(
            f"UPDATE fundraising_emails SET {', '.join(updates)} WHERE id = ?",
            values,
        )


def delete_fundraising_email(email_id: int) -> bool:
    _ensure_bootstrapped()
    with get_connection() as conn:
        cursor = conn.execute("DELETE FROM fundraising_emails WHERE id = ?", (email_id,))
    return cursor.rowcount > 0


# ---------------------------------------------------------------------------
# Org profile
# ---------------------------------------------------------------------------

_ORG_COLUMNS = ("name", "mission", "activities", "target_audience", "team",
                "contact_email", "phone", "address")


def get_org_profile() -> Dict[str, Any]:
    _ensure_bootstrapped()
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM org_profile WHERE id = 1").fetchone()
    return dict(row) if row else {}


def update_org_profile(**kwargs: Any) -> Dict[str, Any]:
    _ensure_bootstrapped()
    updates: List[str] = []
    values: List[Any] = []
    for col in _ORG_COLUMNS:
        if col in kwargs and kwargs[col] is not None:
            updates.append(f"{col} = ?")
            values.append(kwargs[col])
    if updates:
        values.append(1)
        with get_connection() as conn:
            conn.execute(
                f"UPDATE org_profile SET {', '.join(updates)} WHERE id = ?",
                values,
            )
    return get_org_profile()
