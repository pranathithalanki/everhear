from pydantic import BaseModel, Field
from typing import Optional

class Medication(BaseModel):
    name: Optional[str] = None
    label: Optional[str] = None
    dosage: Optional[str] = None
    timing: Optional[str] = None
    frequency: Optional[str] = None
    duration: Optional[str] = None
    purpose: Optional[str] = None
    meal_relation: Optional[str] = None
    before: Optional[str] = None
    after: Optional[str] = None
    steps: list[str] = Field(default_factory=list)
    missed_dose: Optional[str] = None
    source_text: Optional[str] = None
    strength: Optional[str] = None
    prescription_source: Optional[str] = None
    discrepancies: list[str] = Field(default_factory=list)

class CareInstruction(BaseModel):
    activity: str
    timing: Optional[str] = None
    frequency: Optional[str] = None
    duration: Optional[str] = None
    method: Optional[str] = None
    purpose: Optional[str] = None
    before: Optional[str] = None
    after: Optional[str] = None
    steps: list[str] = Field(default_factory=list)
    source_text: Optional[str] = None

class CarePlan(BaseModel):
    condition: Optional[str] = None
    medications: list[Medication] = Field(default_factory=list)
    care_instructions: list[CareInstruction] = Field(default_factory=list)
    precautions: list[str] = Field(default_factory=list)
    warning_signs: list[str] = Field(default_factory=list)
    follow_up: Optional[str] = None
    additional_instructions: list[str] = Field(default_factory=list)
    is_valid: bool
    validation_error: Optional[str] = None

class PatientQuestion(BaseModel):
    question: str
    language: str = 'en'

class PrescriptionMedication(BaseModel):
    name: Optional[str] = None
    strength: Optional[str] = None
    dosage: Optional[str] = None
    timing: Optional[str] = None
    frequency: Optional[str] = None
    duration: Optional[str] = None
    source_text: Optional[str] = None
    uncertainties: list[str] = Field(default_factory=list)

class PrescriptionResult(BaseModel):
    medications: list[PrescriptionMedication] = Field(default_factory=list)
    additional_instructions: list[str] = Field(default_factory=list)
    uncertainties: list[str] = Field(default_factory=list)
    is_valid: bool
    validation_error: Optional[str] = None

class PrescriptionUploadResponse(BaseModel):
    upload_id: str
    is_valid: bool

class ConsultationRequest(BaseModel):
    transcript: str = ''
    prescription: Optional[PrescriptionResult] = None

class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=256)

class ConsultationSubmission(BaseModel):
    transcript: str = ''
    doctor_id: str
    prescription_upload_id: Optional[str] = None
    model_config = {'extra': 'forbid'}

class ApprovalRequest(BaseModel):
    care_plan: CarePlan
    reviewed: bool

class RejectionRequest(BaseModel):
    reason: str = Field(min_length=1, max_length=1000)
