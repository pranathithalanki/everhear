import hashlib
import secrets
import uuid
import time
import hmac

from fastapi import HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

from database import get_db


SESSION_DURATION = 24 * 60 * 60
HASH_ITERATIONS = 600_000

security = HTTPBearer(auto_error=False)


# PASSWORD HASHING

def hash_password(password: str):

    salt = secrets.token_hex(16)

    password_hash = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode(),
        bytes.fromhex(salt),
        HASH_ITERATIONS
    ).hex()

    return f"{salt}:{password_hash}"


def verify_password(password: str, stored_hash: str):

    salt, expected_hash = stored_hash.split(":", 1)

    calculated_hash = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode(),
        bytes.fromhex(salt),
        HASH_ITERATIONS
    ).hex()

    return hmac.compare_digest(
        calculated_hash,
        expected_hash
    )


# USER CREATION

def create_user(name, email, password, role):

    if role not in ["doctor", "patient"]:
        raise ValueError("Invalid user role.")

    if len(password) < 8:
        raise ValueError(
            "Password must contain at least 8 characters."
        )

    user_id = str(uuid.uuid4())

    with get_db() as db:

        db.execute("""
            INSERT INTO users (
                id,
                name,
                email,
                password_hash,
                role
            )
            VALUES (?, ?, ?, ?, ?)
        """, (
            user_id,
            name.strip(),
            email.strip().lower(),
            hash_password(password),
            role
        ))

    return user_id


# SESSION TOKEN HASHING

def hash_token(token: str):

    return hashlib.sha256(
        token.encode()
    ).hexdigest()


# LOGIN

def login_user(email: str, password: str):

    with get_db() as db:

        user = db.execute("""
            SELECT * FROM users
            WHERE email = ?
        """, (
            email.strip().lower(),
        )).fetchone()

        if not user or not verify_password(
            password,
            user["password_hash"]
        ):
            raise HTTPException(
                status_code=401,
                detail="Invalid email or password."
            )

        token = secrets.token_urlsafe(32)

        expires_at = int(time.time()) + SESSION_DURATION

        db.execute("""
            DELETE FROM sessions
            WHERE expires_at <= ?
        """, (int(time.time()),))

        db.execute("""
            INSERT INTO sessions (
                token_hash,
                user_id,
                expires_at
            )
            VALUES (?, ?, ?)
        """, (
            hash_token(token),
            user["id"],
            expires_at
        ))

        return {
            "token": token,
            "expires_at": expires_at,
            "user": {
                "id": user["id"],
                "name": user["name"],
                "email": user["email"],
                "role": user["role"]
            }
        }


# AUTHENTICATED USER

def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security)
):

    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Authentication required."
        )

    token = credentials.credentials

    with get_db() as db:

        user = db.execute("""
            SELECT
                users.id,
                users.name,
                users.email,
                users.role

            FROM sessions

            JOIN users
                ON sessions.user_id = users.id

            WHERE sessions.token_hash = ?
            AND sessions.expires_at > ?
        """, (
            hash_token(token),
            int(time.time())
        )).fetchone()

    if not user:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired session."
        )

    return dict(user)


# ROLE-BASED AUTHORIZATION

def require_doctor(
    user: dict = Depends(get_current_user)
):

    if user["role"] != "doctor":
        raise HTTPException(
            status_code=403,
            detail="Doctor access required."
        )

    return user


def require_patient(
    user: dict = Depends(get_current_user)
):

    if user["role"] != "patient":
        raise HTTPException(
            status_code=403,
            detail="Patient access required."
        )

    return user


# LOGOUT

def logout_user(token: str):

    with get_db() as db:

        db.execute("""
            DELETE FROM sessions
            WHERE token_hash = ?
        """, (
            hash_token(token),
        ))