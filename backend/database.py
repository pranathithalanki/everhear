import sqlite3
from pathlib import Path
from contextlib import contextmanager
import os

DATA_DIR = Path(os.getenv('EVERHEAR_DATA_DIR', str(Path(__file__).resolve().parent / 'data')))
DATA_DIR.mkdir(parents=True, exist_ok=True)
DB_PATH = DATA_DIR / 'everhear.db'

@contextmanager
def get_db():
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    connection.execute('PRAGMA foreign_keys = ON')
    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()

def init_db():
    with get_db() as db:
        db.executescript('''
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('doctor','patient')),
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS sessions (
            token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at INTEGER NOT NULL,
            FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
        );
        CREATE TABLE IF NOT EXISTS consultations (
            id TEXT PRIMARY KEY, patient_id TEXT NOT NULL, doctor_id TEXT NOT NULL,
            transcript TEXT, prescription_json TEXT, draft_plan_json TEXT NOT NULL,
            approved_plan_json TEXT, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
            rejection_reason TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, approved_at TEXT,
            FOREIGN KEY(patient_id) REFERENCES users(id), FOREIGN KEY(doctor_id) REFERENCES users(id)
        );
        CREATE INDEX IF NOT EXISTS idx_patient ON consultations(patient_id);
        CREATE INDEX IF NOT EXISTS idx_doctor_status ON consultations(doctor_id,status);
        CREATE TABLE IF NOT EXISTS prescription_uploads (
            id TEXT PRIMARY KEY,
            patient_id TEXT NOT NULL REFERENCES users(id),
            consultation_id TEXT UNIQUE REFERENCES consultations(id) ON DELETE CASCADE,
            image_bytes BLOB NOT NULL,
            mime_type TEXT NOT NULL CHECK(mime_type IN ('image/jpeg','image/png')),
            extraction_json TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_upload_patient ON prescription_uploads(patient_id);
        ''')
    print('EverHear database initialized.', flush=True)

if __name__ == '__main__':
    init_db()
