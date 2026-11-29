import base64
import io
import json
import os
import re
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from pydantic import BaseModel, Field
from auth import require_patient
from database import get_db
from agents.response_agent import answer_question, approved_entries, render_summary, direct_schedule, normalized_question
from agents.speech_agent import transcribe_telugu
from agents.translation_agent import translate
from gtts import gTTS

router = APIRouter(tags=['Recovery companion'])

class RecoveryQuestion(BaseModel):
    question: str = Field(min_length=1, max_length=1000)
    previous_questions: list[str] = Field(default_factory=list, max_length=6)
    language: Literal['en', 'te'] = 'en'


def approved_plan(consultation_id, user):
    with get_db() as db:
        row = db.execute('SELECT status, approved_plan_json FROM consultations WHERE id = ? AND patient_id = ?', (consultation_id, user['id'])).fetchone()
    if not row:
        raise HTTPException(404, 'Consultation not found.')
    if row['status'] != 'approved' or not row['approved_plan_json']:
        raise HTTPException(409, 'Your doctor must approve the care plan first.')
    return json.loads(row['approved_plan_json'])


def key_available():
    return bool(os.getenv('GEMINI_API_KEY', '').strip())


def keyless_answer(plan, question):
    # Deliberately narrow, deterministic demo; no symptom assessment or AI.
    q = normalized_question(question)
    entries = approved_entries(plan)
    if q in {'summarize my care plan', 'show me my full care plan', 'tell me everything my doctor said', 'tell me all my instructions'}:
        result = {'intent': 'answer', 'answer': render_summary(entries)}
    elif re.fullmatch(r'when should i take (?:my |the )?[\w ]+', q) and not re.search(r'\b(?:if|instead|before|after|at|today|tomorrow|now|early|late|more|less|skip|stop|double|extra|not|and|or|but)\b|\d', q):
        result = direct_schedule(entries, q, [])
    elif q == 'what does alternate days mean':
        result = answer_question(plan, question, [])
    else:
        result = None
    if not result:
        result = {'intent': 'missing', 'answer': 'This limited demo cannot answer that question. View the approved care plan or contact your doctor. For a possible emergency, seek emergency medical help now.'}
    return {**result, 'english_question': question, 'english_answer': result['answer'],
            'language': 'en', 'audio_base64': None,
            'voice_warning': 'Keyless demo: limited rule-based English answers only. AI and Telugu voice features require a Gemini API key.'}


@router.post('/consultations/{consultation_id}/transcribe')
def transcribe(consultation_id: str, file: UploadFile = File(...), user: dict = Depends(require_patient)):
    plan = approved_plan(consultation_id, user)
    if not key_available():
        raise HTTPException(503, 'Telugu transcription requires a Gemini API key.')
    mime = (file.content_type or '').split(';')[0].lower()
    if mime not in {'audio/webm', 'audio/ogg', 'audio/mp4', 'audio/wav', 'audio/mpeg'}:
        raise HTTPException(415, 'Unsupported audio format.')
    audio = file.file.read(5 * 1024 * 1024 + 1)
    if not audio or len(audio) > 5 * 1024 * 1024:
        raise HTTPException(413, 'Record a shorter question (maximum 5 MB).')
    try:
        names = [m['name'] for m in plan.get('medications', []) if isinstance(m.get('name'), str)]
        text = transcribe_telugu(audio, mime, names)
    except Exception as exc:
        raise HTTPException(503, 'Transcription unavailable. Please type your question.') from exc
    if not text or len(text) > 1000:
        raise HTTPException(422, 'Please record a short, clear question.')
    return {'transcript': text}


@router.post('/consultations/{consultation_id}/ask')
def ask(consultation_id: str, request: RecoveryQuestion, user: dict = Depends(require_patient)):
    question = request.question.strip()
    if '[unclear]' in question.casefold():
        raise HTTPException(422, 'Part of the recording was unclear. Please repeat or correct the transcript before asking.')
    if not question or any(len(q)>1000 for q in request.previous_questions):
        raise HTTPException(422, 'Please enter a valid question.')
    plan = approved_plan(consultation_id, user)
    if not key_available():
        if os.getenv('EVERHEAR_DEMO_MODE', 'false').lower() != 'true':
            raise HTTPException(503, 'The recovery assistant requires a Gemini API key.')
        if request.language != 'en':
            raise HTTPException(503, 'Keyless demo supports limited English questions only. Telugu requires a Gemini API key.')
        return keyless_answer(plan, question)
    try:
        english = translate(question, 'to_english') if request.language == 'te' else question
        if len(english) > 1000:
            raise ValueError('Translated question too long.')
        result = answer_question(plan, english, request.previous_questions)
    except Exception as exc:
        raise HTTPException(503, 'The recovery assistant is unavailable. Please try again or contact your doctor.') from exc
    result = {**result, 'english_question': english, 'english_answer': result['answer'], 'language': 'en', 'audio_base64': None}
    if request.language == 'te':
        try:
            result['answer'] = translate(result['english_answer'], 'to_telugu', question)
            result['language'] = 'te'
        except Exception:
            result['voice_warning'] = 'Telugu translation unavailable. Showing the original English answer.'
            return result
        try:
            buffer = io.BytesIO()
            gTTS(text=result['answer'], lang='te', timeout=15).write_to_fp(buffer)
            result['audio_base64'] = base64.b64encode(buffer.getvalue()).decode('ascii')
        except Exception:
            result['voice_warning'] = 'Telugu audio unavailable. The translated text is still available.'
    return result
