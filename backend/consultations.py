import json
import base64
import uuid

from fastapi import APIRouter, Depends, HTTPException

from database import get_db

from auth import (
    require_patient,
    require_doctor,
    get_current_user
)

from schemas import (
    ConsultationSubmission,
    PrescriptionResult,
    ApprovalRequest,
    RejectionRequest
)

from agents.extraction_agent import extract_care_plan


router = APIRouter(tags=["Consultations"])


# GET AVAILABLE DOCTORS

@router.get("/doctors")
def get_doctors(
    user: dict = Depends(require_patient)
):

    with get_db() as db:

        doctors = db.execute("""
            SELECT id, name
            FROM users
            WHERE role = 'doctor'
            ORDER BY name
        """).fetchall()

    return [dict(doctor) for doctor in doctors]


# SUBMIT CONSULTATION

@router.post("/consultations", status_code=201)
def submit_consultation(
    request: ConsultationSubmission,
    user: dict = Depends(require_patient)
):

    if not request.transcript.strip() and not request.prescription_upload_id:
        raise HTTPException(400, "Provide a consultation or prescription.")

    prescription = None
    with get_db() as db:
        doctor = db.execute("SELECT id FROM users WHERE id = ? AND role = 'doctor'", (request.doctor_id,)).fetchone()
        if request.prescription_upload_id:
            upload = db.execute("SELECT extraction_json FROM prescription_uploads WHERE id = ? AND patient_id = ? AND consultation_id IS NULL", (request.prescription_upload_id, user["id"])).fetchone()
            if not upload:
                raise HTTPException(404, "Prescription upload not found or already submitted.")
            prescription = PrescriptionResult.model_validate_json(upload["extraction_json"])
            if not prescription.is_valid:
                raise HTTPException(422, "Invalid prescription.")

    if not doctor:

        raise HTTPException(
            status_code=404,
            detail="Doctor not found."
        )

    try:

        care_plan = extract_care_plan(
            request.transcript,
            prescription
        )

    except Exception as e:

        print(
            "Consultation extraction error:",
            type(e).__name__,
            flush=True
        )

        raise HTTPException(
            status_code=502,
            detail="Unable to generate care plan."
        ) from e

    if not care_plan.is_valid:

        raise HTTPException(
            status_code=422,
            detail=care_plan.validation_error
            or "No valid medical instructions found."
        )

    if not any([
        care_plan.medications,
        care_plan.care_instructions,
        care_plan.precautions,
        care_plan.warning_signs,
        care_plan.follow_up,
        care_plan.additional_instructions
    ]):

        raise HTTPException(
            status_code=422,
            detail="No actionable instructions found."
        )

    consultation_id = str(uuid.uuid4())

    prescription_json = (
        prescription.model_dump_json()
        if prescription
        else None
    )

    with get_db() as db:

        db.execute("""
            INSERT INTO consultations (
                id,
                patient_id,
                doctor_id,
                transcript,
                prescription_json,
                draft_plan_json,
                status
            )
            VALUES (?, ?, ?, ?, ?, ?, 'pending')
        """, (
            consultation_id,
            user["id"],
            request.doctor_id,
            request.transcript,
            prescription_json,
            care_plan.model_dump_json()
        ))
        if request.prescription_upload_id:
            claimed = db.execute("UPDATE prescription_uploads SET consultation_id = ? WHERE id = ? AND patient_id = ? AND consultation_id IS NULL", (consultation_id, request.prescription_upload_id, user["id"]))
            if claimed.rowcount != 1:
                raise HTTPException(409, "Prescription already submitted.")


    return {
        "id": consultation_id,
        "status": "pending",
        "message": "Care plan sent to doctor for approval."
    }


# LIST CONSULTATIONS

@router.get("/consultations")
def list_consultations(
    user: dict = Depends(get_current_user)
):

    ownership_column = (
        "doctor_id"
        if user["role"] == "doctor"
        else "patient_id"
    )

    with get_db() as db:

        consultations = db.execute(f"""
            SELECT
                consultations.id,
                consultations.doctor_id,
                consultations.status,
                consultations.created_at,
                consultations.updated_at,
                consultations.approved_at,
                consultations.rejection_reason,
                patient.name AS patient_name,
                doctor.name AS doctor_name

            FROM consultations

            JOIN users AS patient
                ON consultations.patient_id = patient.id

            JOIN users AS doctor
                ON consultations.doctor_id = doctor.id

            WHERE consultations.{ownership_column} = ?

            ORDER BY consultations.created_at DESC

        """, (user["id"],)).fetchall()

    return [dict(item) for item in consultations]


# GET INDIVIDUAL CONSULTATION

@router.get("/consultations/{consultation_id}")
def get_consultation(
    consultation_id: str,
    user: dict = Depends(get_current_user)
):

    ownership_column = (
        "doctor_id"
        if user["role"] == "doctor"
        else "patient_id"
    )

    with get_db() as db:

        consultation = db.execute(f"""
            SELECT *
            FROM consultations
            WHERE id = ?
            AND {ownership_column} = ?
        """, (
            consultation_id,
            user["id"]
        )).fetchone()

    if not consultation:

        raise HTTPException(
            status_code=404,
            detail="Consultation not found."
        )

    result = dict(consultation)

    draft = result.pop("draft_plan_json")
    approved = result.pop("approved_plan_json")
    prescription = result.pop("prescription_json")

    if user["role"] == "doctor":

        with get_db() as db:
            image = db.execute("SELECT u.image_bytes, u.mime_type FROM prescription_uploads u JOIN consultations c ON c.id = u.consultation_id WHERE c.id = ? AND c.doctor_id = ? AND u.patient_id = c.patient_id", (consultation_id, user["id"])).fetchone()
        result["prescription_image"] = {
            "mime_type": image["mime_type"],
            "base64": base64.b64encode(image["image_bytes"]).decode("ascii")
        } if image else None

        result["draft_plan"] = json.loads(draft)

        result["prescription"] = (
            json.loads(prescription)
            if prescription
            else None
        )

    else:

        result.pop("transcript", None)

    result["approved_plan"] = (
        json.loads(approved)
        if approved and result["status"] == "approved"
        else None
    )

    return result


# APPROVE CARE PLAN

@router.post("/consultations/{consultation_id}/approve")
def approve_consultation(
    consultation_id: str,
    request: ApprovalRequest,
    user: dict = Depends(require_doctor)
):

    plan = request.care_plan

    with get_db() as db:

        consultation = db.execute("""
            SELECT status
            FROM consultations
            WHERE id = ?
            AND doctor_id = ?
        """, (
            consultation_id,
            user["id"]
        )).fetchone()

        if not consultation:

            raise HTTPException(
                status_code=404,
                detail="Consultation not found."
            )

        if consultation["status"] != "pending":

            raise HTTPException(
                status_code=409,
                detail="Consultation has already been reviewed."
            )

        if not request.reviewed:

            raise HTTPException(
                status_code=422,
                detail="Doctor must confirm review."
            )

        if not plan.is_valid or plan.validation_error:

            raise HTTPException(
                status_code=422,
                detail="Care plan contains validation errors."
            )

        for medication in plan.medications:

            if not medication.name or not medication.name.strip():

                raise HTTPException(
                    status_code=422,
                    detail="All medication names must be confirmed."
                )

            if not medication.dosage or not medication.dosage.strip():

                raise HTTPException(
                    status_code=422,
                    detail="All medication dosages must be confirmed."
                )

            if medication.discrepancies:

                raise HTTPException(
                    status_code=422,
                    detail="Resolve all medication discrepancies."
                )

        for instruction in plan.care_instructions:

            if not instruction.activity.strip():

                raise HTTPException(
                    status_code=422,
                    detail="All activities must have a name."
                )

        for instruction in plan.additional_instructions:

            if "REQUIRES VERIFICATION" in instruction.upper():

                raise HTTPException(
                    status_code=422,
                    detail="Resolve all verification warnings."
                )

        instruction_lists = [
            plan.precautions,
            plan.warning_signs,
            plan.additional_instructions
        ]

        instruction_lists.extend(
            medication.steps
            for medication in plan.medications
        )

        instruction_lists.extend(
            instruction.steps
            for instruction in plan.care_instructions
        )

        if any(
            not item.strip()
            for items in instruction_lists
            for item in items
        ):

            raise HTTPException(
                status_code=422,
                detail="Remove or complete empty instructions."
            )

        if not any([
            plan.medications,
            plan.care_instructions,
            plan.precautions,
            plan.warning_signs,
            (plan.follow_up or "").strip(),
            plan.additional_instructions
        ]):

            raise HTTPException(
                status_code=422,
                detail="Cannot approve an empty care plan."
            )

        cursor = db.execute("""
            UPDATE consultations

            SET
                approved_plan_json = ?,
                status = 'approved',
                approved_at = CURRENT_TIMESTAMP,
                updated_at = CURRENT_TIMESTAMP

            WHERE id = ?
            AND doctor_id = ?
            AND status = 'pending'

        """, (
            plan.model_dump_json(),
            consultation_id,
            user["id"]
        ))

        if cursor.rowcount != 1:

            raise HTTPException(
                status_code=409,
                detail="Consultation status has changed."
            )

    return {
        "id": consultation_id,
        "status": "approved",
        "message": "Care plan approved successfully."
    }


# REJECT CARE PLAN

@router.post("/consultations/{consultation_id}/reject")
def reject_consultation(
    consultation_id: str,
    request: RejectionRequest,
    user: dict = Depends(require_doctor)
):

    reason = request.reason.strip()

    if not reason:

        raise HTTPException(
            status_code=422,
            detail="Provide a reason for rejection."
        )

    with get_db() as db:

        consultation = db.execute("""
            SELECT status
            FROM consultations
            WHERE id = ?
            AND doctor_id = ?
        """, (
            consultation_id,
            user["id"]
        )).fetchone()

        if not consultation:

            raise HTTPException(
                status_code=404,
                detail="Consultation not found."
            )

        if consultation["status"] != "pending":

            raise HTTPException(
                status_code=409,
                detail="Consultation has already been reviewed."
            )

        cursor = db.execute("""
            UPDATE consultations

            SET
                status = 'rejected',
                rejection_reason = ?,
                updated_at = CURRENT_TIMESTAMP

            WHERE id = ?
            AND doctor_id = ?
            AND status = 'pending'

        """, (
            reason,
            consultation_id,
            user["id"]
        ))

        if cursor.rowcount != 1:

            raise HTTPException(
                status_code=409,
                detail="Consultation status has changed."
            )

    return {
        "id": consultation_id,
        "status": "rejected",
        "message": "Consultation rejected."
    }