from agents.extraction_agent import extract_care_plan

transcript = """
This is a fictional consultation for software testing.

The patient has Sample Condition A.

Take Sample Tablet A, one tablet after breakfast,
once daily for five days.

Take Sample Tablet B, half a tablet before dinner,
for three days.

Perform Sample Exercise A twice daily for ten minutes.
Before exercising, drink water.
After exercising, rest for fifteen minutes.

Avoid strenuous activities and cold drinks.

Do not take Sample Tablet B on an empty stomach.

If you experience severe dizziness, contact the doctor.

Come back for a follow-up after one week.
"""

print("Starting test...", flush=True)

care_plan = extract_care_plan(transcript)

print(care_plan.model_dump_json(indent=2))