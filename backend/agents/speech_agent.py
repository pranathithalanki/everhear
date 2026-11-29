import os
import json
from pathlib import Path
from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv(Path(__file__).resolve().parents[2] / '.env')


def transcribe_telugu(audio: bytes, mime_type: str, medication_names: list[str] | None = None) -> str:
    key = os.getenv('GEMINI_API_KEY')
    if not key:
        raise RuntimeError('Gemini API key is not configured.')
    client = genai.Client(api_key=key)
    result = client.models.generate_content(
        model=os.getenv('GEMINI_AUDIO_MODEL', os.getenv('GEMINI_MODEL', 'gemini-3.5-flash-lite')),
        contents=[
            types.Part.from_bytes(data=audio, mime_type=mime_type),
            ('Transcribe the audio verbatim, including colloquial Telugu, regional accents and Telugu-English code switching. '
             'Write Telugu words in Telugu script, never romanized Telugu. Keep spoken English words in Latin script. '
             'Preserve repetitions, numbers, units, negation and the complete question. The following approved medication names are spelling hints only, not evidence of what was said. '
             'Use a hint only when the audio clearly matches it; never substitute a different or uncertain medication name. Mark unintelligible portions as [unclear]. '
             'Do not answer, translate, complete or invent speech. Return only the transcript, or an empty string for silence. Spelling hints: '
             + json.dumps(medication_names or [], ensure_ascii=False))
        ],
    )
    return (result.text or '').strip()
