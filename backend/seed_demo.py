"""Synthetic, local hackathon demo fixtures; never use with real patients."""
import uuid
from database import get_db
from schemas import CarePlan
from seed_users import seed_users

TRANSCRIPT = (
    'Fictional demo consultation. You have a throat infection. Take one tablet of '
    'Xenophenol 50 mg on alternate days after breakfast for ten days. Take 5 ml of '
    'Novirel syrup every night after dinner for five days. Do steam inhalation '
    'for five minutes every morning and evening. Drink warm water after steam '
    'inhalation. Avoid cold drinks and strenuous exercise. If you experience '
    'difficulty breathing, seek emergency medical help immediately. Come back '
    'for a follow-up after one week.'
)


def seed_demo():
    seed_users()
    plan = CarePlan(
        condition='Fictional demo: throat infection', is_valid=True,
        medications=[
            dict(name='Xenophenol', strength='50 mg', dosage='one tablet',
                 frequency='on alternate days', meal_relation='after breakfast',
                 duration='ten days', source_text='Take one tablet of Xenophenol 50 mg on alternate days after breakfast for ten days.'),
            dict(name='Novirel syrup', dosage='5 ml', timing='every night',
                 meal_relation='after dinner', duration='five days',
                 source_text='Take 5 ml of Novirel syrup every night after dinner for five days.')
        ],
        care_instructions=[
            dict(activity='Do steam inhalation', frequency='every morning and evening', duration='five minutes', source_text='Do steam inhalation for five minutes every morning and evening.'),
            dict(activity='Drink warm water', after='steam inhalation', source_text='Drink warm water after steam inhalation.')
        ],
        precautions=['Avoid cold drinks', 'Avoid strenuous exercise'],
        warning_signs=['If you experience difficulty breathing, seek emergency medical help immediately.'],
        follow_up='Come back for a follow-up after one week.'
    ).model_dump_json()
    with get_db() as db:
        patient = db.execute('SELECT id FROM users WHERE email = ? AND role = ?', ('patient@everhear.demo', 'patient')).fetchone()
        doctor = db.execute('SELECT id FROM users WHERE email = ? AND role = ?', ('doctor@everhear.demo', 'doctor')).fetchone()
        if not patient or not doctor:
            raise RuntimeError('Demo accounts unavailable.')
        for status in ('pending', 'approved'):
            fixture_id = str(uuid.uuid5(uuid.NAMESPACE_URL, 'everhear.demo/v1/' + status))
            db.execute('''INSERT INTO consultations
                (id, patient_id, doctor_id, transcript, draft_plan_json, approved_plan_json, status, approved_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, CASE WHEN ? = 'approved' THEN CURRENT_TIMESTAMP ELSE NULL END)
                ON CONFLICT(id) DO NOTHING''',
                (fixture_id, patient['id'], doctor['id'], TRANSCRIPT, plan,
                 plan if status == 'approved' else None, status, status))
    print('Synthetic demo consultations ready.', flush=True)
