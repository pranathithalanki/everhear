from fastapi import FastAPI, UploadFile, File, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials
from contextlib import asynccontextmanager
from starlette.concurrency import run_in_threadpool
import uuid
from schemas import PrescriptionUploadResponse, LoginRequest
from agents.prescription_agent import extract_prescription
from database import init_db, get_db
from auth import login_user, get_current_user, require_doctor, require_patient, logout_user, security
from consultations import router as consultation_router
from recovery import router as recovery_router
import os
from seed_demo import seed_demo

@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()

    if os.getenv("EVERHEAR_DEMO_MODE", "false").lower() == "true":
        seed_demo()

    yield
app = FastAPI(lifespan=lifespan)
app.include_router(consultation_router)
app.include_router(recovery_router)
app.add_middleware(CORSMiddleware, allow_origins=['http://localhost:5173','http://localhost:3000'], allow_methods=['*'], allow_headers=['*'])

@app.get('/')
def home():
    return {'message': 'EverHear backend is running!'}

@app.post('/upload-audio')
async def upload_audio(file: UploadFile = File(...), user: dict = Depends(require_patient)):
    audio_data = await file.read()
    return {'message': 'Audio received successfully!', 'filename': file.filename, 'content_type': file.content_type, 'size': len(audio_data)}

@app.post('/extract-prescription', response_model=PrescriptionUploadResponse)
async def upload_prescription(file: UploadFile = File(...), user: dict = Depends(require_patient)):
    mime = file.content_type
    if mime not in ('image/jpeg','image/png'):
        raise HTTPException(400, 'Please upload a JPG or PNG image.')
    image_bytes = await file.read(5 * 1024 * 1024 + 1)
    if not image_bytes:
        raise HTTPException(400, 'Uploaded image is empty.')
    if len(image_bytes) > 5 * 1024 * 1024:
        raise HTTPException(413, 'Image must be smaller than 5 MB.')
    if not (image_bytes.startswith(b'\xff\xd8\xff') if mime == 'image/jpeg' else image_bytes.startswith(b'\x89PNG\r\n\x1a\n')):
        raise HTTPException(400, 'Image content does not match its file type.')
    try:
        result = await run_in_threadpool(extract_prescription, image_bytes, mime)
        if not result.is_valid:
            raise HTTPException(422, result.validation_error or 'Invalid prescription image.')
        upload_id = str(uuid.uuid4())
        with get_db() as db:
            db.execute('INSERT INTO prescription_uploads (id,patient_id,image_bytes,mime_type,extraction_json) VALUES (?,?,?,?,?)',
                       (upload_id,user['id'],image_bytes,mime,result.model_dump_json()))
        return {'upload_id': upload_id, 'is_valid': True}
    except HTTPException:
        raise
    except Exception as e:
        print('Prescription extraction error:', type(e).__name__, flush=True)
        raise HTTPException(502, 'Unable to read prescription.') from e

@app.post('/auth/login')
def login(request: LoginRequest):
    return login_user(request.email, request.password)

@app.get('/auth/me')
def current_user(user: dict = Depends(get_current_user)):
    return user

@app.post('/auth/logout')
def logout(credentials: HTTPAuthorizationCredentials = Depends(security), user: dict = Depends(get_current_user)):
    logout_user(credentials.credentials)
    return {'message': 'Logged out successfully.'}

@app.get('/auth/doctor')
def doctor_access(user: dict = Depends(require_doctor)):
    return {'message': 'Doctor access granted.', 'user': user}

@app.get('/auth/patient')
def patient_access(user: dict = Depends(require_patient)):
    return {'message': 'Patient access granted.', 'user': user}
