from database import init_db, get_db
from auth import create_user


def seed_users():

    init_db()

    users = [
        {
            "name": "Demo Doctor",
            "email": "doctor@everhear.demo",
            "password": "DoctorDemo123",
            "role": "doctor"
        },
        {
            "name": "Demo Patient",
            "email": "patient@everhear.demo",
            "password": "PatientDemo123",
            "role": "patient"
        }
    ]

    for user in users:

        with get_db() as db:

            existing_user = db.execute(
                "SELECT id FROM users WHERE email = ?",
                (user["email"],)
            ).fetchone()

        if existing_user:
            print(f"Account already exists: {user['email']}")
            continue

        create_user(
            name=user["name"],
            email=user["email"],
            password=user["password"],
            role=user["role"]
        )

        print(f"Account created: {user['email']}")


if __name__ == "__main__":
    seed_users()