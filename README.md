# EverHear

### Your doctor's instructions, always within reach.

A voice-first, multilingual recovery companion that helps patients understand and follow their doctor's instructions beyond the consultation room.

**Built for:** Scaler × Wispr Flow — Build for Bharat Hackathon  
**Team:** ZawnG  
**Theme:** Healthcare Access

## The Problem

Healthcare does not end when a patient leaves the doctor's clinic.

Patients, particularly elderly individuals and those facing language or literacy barriers, may struggle to remember medication schedules, understand medical terminology and follow recovery instructions.

Written prescriptions alone may not capture everything discussed during a consultation. Patients are often left dependent on family members, repeated calls to their doctor or unreliable online information.

## Our Solution

EverHear bridges the gap between medical consultation and at-home recovery through a voice-first assistant grounded in doctor-approved care instructions.

Rather than generating independent medical advice, EverHear helps patients access and understand instructions already provided by their doctor.

## Core Features

- **Voice-first interaction:** Patients can ask questions naturally and receive spoken responses.
- **Multilingual accessibility:** Supports English and Telugu voice interaction in full AI mode.
- **Consultation capture:** Converts spoken consultation instructions into structured care plans.
- **Prescription recognition:** Extracts information from uploaded prescription images.
- **Discrepancy detection:** Flags conflicting information between consultation instructions and prescriptions for review.
- **Doctor verification:** Doctors review, correct and approve care plans before patients can access them.
- **Contextual recovery assistance:** Answers questions using approved care instructions and recent conversational context.
- **Safety boundaries:** Avoids independently prescribing medication or changing approved dosages.
- **Accessible interface:** Large controls, simplified navigation and spoken responses designed with elderly users in mind.
- **Persistent storage:** Consultations, care plans and user accounts are stored using SQLite.

## How It Works

1. The patient records consultation instructions with consent and optionally uploads a prescription.
2. AI extracts and structures the recovery instructions.
3. The assigned doctor reviews the original information and generated care plan.
4. The doctor approves or rejects the care plan.
5. The patient accesses the approved plan and asks recovery-related questions through voice.
6. EverHear retrieves relevant instructions and responds through text and speech.

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite, JavaScript, CSS |
| Backend | Python, FastAPI |
| Database | SQLite |
| AI processing | Google Gemini API |
| English speech recognition | Browser Web Speech API |
| English speech synthesis | Browser Speech Synthesis API |
| Telugu transcription and translation | Google Gemini API |
| Telugu speech synthesis | gTTS |
| Authentication | Password hashing and session-based authentication |
| Containerisation | Docker and Docker Compose |

## Getting Started

### Prerequisites

- Docker Desktop or Docker Engine with Docker Compose
- A compatible browser, preferably Google Chrome
- Microphone access
- Internet connectivity for browser speech services and external AI services

### Option 1: Keyless Demo Mode (Default)

No API key is required to start the application.

From the project root, run:

```bash
docker compose up --build
```

Open:

- Frontend: http://localhost:3000
- Backend API documentation: http://localhost:8000/docs

The application automatically seeds fictional demonstration accounts and consultations.

Keyless mode supports:

- Patient and doctor authentication
- Preloaded synthetic consultations
- Doctor review and approval
- Approved care plan access
- English voice input
- Limited rule-based recovery assistance
- English spoken responses

Live AI extraction and Telugu voice interaction require a configured Gemini API key.

### Demo Accounts

| Role | Email | Password |
|---|---|---|
| Patient | patient@everhear.demo | PatientDemo123 |
| Doctor | doctor@everhear.demo | DoctorDemo123 |

These accounts are intended exclusively for demonstration purposes.

### Try the Voice Workflow

1. Sign in using the patient demo account.
2. Open Ask EverHear.
3. Select an approved demonstration care plan.
4. Select English.
5. Press the microphone button and allow microphone access.
6. Ask a question about a medication listed in the care plan.
7. Submit the question and listen to EverHear's response.

### Option 2: Full AI Mode

Copy `.env.example` to a new file named `.env` in the project root.

Configure your own Gemini API key:

```env
GEMINI_API_KEY=your_api_key_here
```

Start the application:

```bash
docker compose up --build
```

Full AI mode enables:

- Live consultation extraction
- Prescription image recognition
- AI-powered contextual recovery assistance
- Telugu voice transcription
- Multilingual translation and spoken responses

No private API credentials are included in this repository.

## System Architecture

```text
Patient / Doctor
       |
React Frontend
       |
FastAPI Backend
       |
       +-- Authentication
       +-- Consultation Management
       +-- Extraction Agent
       +-- Prescription Agent
       +-- Recovery Response Agent
       +-- Speech and Translation Agents
       |
       +-- SQLite Database
       +-- Gemini API (Full AI Mode)
       +-- gTTS (Telugu Speech Output)
```

English speech recognition and synthesis are handled by the browser.

## Project Structure

```text
EverHear/
├── backend/
│   ├── agents/
│   │   ├── extraction_agent.py
│   │   ├── prescription_agent.py
│   │   ├── response_agent.py
│   │   ├── speech_agent.py
│   │   └── translation_agent.py
│   ├── auth.py
│   ├── consultations.py
│   ├── database.py
│   ├── main.py
│   ├── recovery.py
│   ├── schemas.py
│   ├── seed_demo.py
│   ├── seed_users.py
│   ├── test_agent.py
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── App.jsx
│   │   └── api.js
│   ├── package.json
│   └── Dockerfile
├── .env.example
├── .gitignore
├── docker-compose.yml
└── README.md
```

## External Dependencies and Limitations

| Dependency | Purpose | Risk / Limitation |
|---|---|---|
| Gemini API | Extraction, contextual retrieval, transcription and translation | API quotas, usage costs, network availability and model accuracy |
| Web Speech API | English voice recognition and synthesis | Browser compatibility, microphone permissions and possible network dependency |
| gTTS | Telugu speech synthesis | Unofficial Google Translate speech interface; network and service availability |
| SQLite | Persistent prototype storage | Limited suitability for large-scale concurrent production workloads |

Speech recognition may be affected by background noise, accents, code-switching and unfamiliar medication names.

The keyless demo uses limited rule-based responses rather than the complete AI pipeline.

## Privacy and Medical Safety

EverHear is a hackathon prototype, not a clinically validated medical product.

- Use fictional medical information only.
- Obtain consent before recording any consultation.
- AI-generated care plans require doctor review before patient access.
- Recovery responses are designed to remain grounded in approved instructions.
- Passwords are hashed and access is restricted according to user roles.
- Private environment files and local databases are excluded from version control.
- Full AI mode sends relevant inputs to external AI and speech services.

Production deployment would require additional clinical validation, verified healthcare provider identities, stronger data protection, regulatory assessment and security testing.

EverHear does not replace professional medical advice or emergency medical services.

## Future Scope

- Additional Indian languages and regional dialects
- Caregiver access
- Medication and follow-up reminders
- Improved medical vocabulary recognition
- Low-connectivity and offline support
- Healthcare provider integration
- Clinical validation and accessibility testing with target users

## Vision

EverHear aims to make recovery instructions accessible regardless of a patient's language, literacy level or familiarity with technology.

**Healthcare should not become inaccessible the moment a patient leaves the doctor's room.**