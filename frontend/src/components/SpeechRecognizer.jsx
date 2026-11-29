import { useState, useRef, useEffect } from "react";
import PrescriptionUploader from "./PrescriptionUploader";
import { apiRequest } from "../api";

function SpeechRecognizer({
    doctorId,
    onSubmitted,
    onBusyChange
}) {

    const [transcript, setTranscript] = useState("");
    const [isListening, setIsListening] = useState(false);
    const [error, setError] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submissionError, setSubmissionError] = useState("");
    const [success, setSuccess] = useState("");
    const [prescription, setPrescription] = useState(null);
    const [prescriptionStatus, setPrescriptionStatus] = useState("empty");
    const [consent, setConsent] = useState(false);
    const [submitted, setSubmitted] = useState(false);

    const recognitionRef = useRef(null);
    const submittingRef = useRef(false);

    const isBusy =
        isListening ||
        isSubmitting ||
        prescriptionStatus === "reading";

    useEffect(() => {
        onBusyChange?.(isBusy);
    }, [isBusy, onBusyChange]);

    useEffect(() => {
        return () => {
            const recognition = recognitionRef.current;

            if (recognition) {
                recognition.onresult = null;
                recognition.onend = null;
                recognition.onerror = null;
                recognition.onstart = null;
                recognition.abort();
            }
        };
    }, []);

    function handlePrescriptionExtract(data) {
        setPrescription(data);
        setSubmissionError("");
    }

    function startListening() {

        if (!consent || isBusy || submitted) return;

        const SpeechRecognition =
            window.SpeechRecognition ||
            window.webkitSpeechRecognition;

        if (!SpeechRecognition) {
            setError("Speech recognition is not supported.");
            return;
        }

        const recognition = new SpeechRecognition();

        recognition.lang = "en-IN";
        recognition.continuous = true;
        recognition.interimResults = true;

        recognitionRef.current = recognition;

        // Preserve any previously entered transcript
        const previousText = transcript.trim();

        recognition.onstart = () => {
            setError("");
            setSubmissionError("");
        };

        recognition.onresult = (event) => {

            let text = "";

            for (let i = 0; i < event.results.length; i++) {
                text += event.results[i][0].transcript + " ";
            }

            setTranscript(
                [previousText, text.trim()]
                    .filter(Boolean)
                    .join(" ")
            );
        };

        recognition.onend = () => {
            setIsListening(false);
            recognitionRef.current = null;
        };

        recognition.onerror = (event) => {
            setError(`Speech recognition error: ${event.error}`);
        };

        try {
            setIsListening(true);
            recognition.start();
        } catch (error) {
            setIsListening(false);
            recognitionRef.current = null;
            setError(error.message);
        }
    }

    function stopListening() {
        recognitionRef.current?.stop();
    }

    async function submitConsultation() {

        if (submittingRef.current || submitted || isBusy) return;

        if (!doctorId) {
            setSubmissionError("Please select your doctor.");
            return;
        }

        if (!consent) {
            setSubmissionError("Please confirm consent first.");
            return;
        }

        if (!transcript.trim() && !prescription) {
            setSubmissionError(
                "Please record a consultation or upload a prescription."
            );
            return;
        }

        if (
            prescriptionStatus !== "empty" &&
            prescriptionStatus !== "ready"
        ) {
            setSubmissionError(
                "Please extract or remove the selected prescription."
            );
            return;
        }

        submittingRef.current = true;
        setIsSubmitting(true);
        setSubmissionError("");
        setSuccess("");

        let data;

        try {

            data = await apiRequest("/consultations", {
                method: "POST",
                body: JSON.stringify({
    doctor_id: doctorId,
    transcript: transcript.trim(),
    prescription_upload_id: prescription?.upload_id ?? null
})
            });

            setSubmitted(true);
            setSuccess(
                "Consultation successfully sent to your doctor!"
            );

        } catch (error) {

            setSubmissionError(error.message);

        } finally {

            submittingRef.current = false;
            setIsSubmitting(false);
        }

        if (data) {
            try {
                await onSubmitted?.(data);
            } catch {
                setSuccess(
                    "Consultation submitted. Refresh to see its status."
                );
            }
        }
    }

    function resetForm() {
        setTranscript("");
        setPrescription(null);
        setPrescriptionStatus("empty");
        setConsent(false);
        setSubmitted(false);
        setSuccess("");
        setError("");
        setSubmissionError("");
    }

    return (
        <div>

            <h2>Record Consultation</h2>

            <label>
                <input
                    type="checkbox"
                    checked={consent}
                    onChange={e => setConsent(e.target.checked)}
                    disabled={isBusy || submitted}
                />

                I have permission to record and share this
                consultation for care plan review.
            </label>

            <div>

                <button
                    onClick={startListening}
                    disabled={!consent || isBusy || submitted}
                >
                    Start Speaking
                </button>

                <button
                    onClick={stopListening}
                    disabled={!isListening}
                >
                    Stop Speaking
                </button>

            </div>

            {isListening && <p>Listening...</p>}

            <h3>Consultation Transcript</h3>

            <textarea
                value={transcript}
                onChange={e => {
                    setTranscript(e.target.value);
                    setSubmissionError("");
                }}
                disabled={isBusy || submitted}
                rows={8}
                cols={50}
                placeholder="Your transcript will appear here..."
            />

            {error && <p role="alert">{error}</p>}

            <hr />

            {!submitted && (
                <PrescriptionUploader
                    onExtract={handlePrescriptionExtract}
                    onStatusChange={setPrescriptionStatus}
                    disabled={
                        !consent ||
                        isListening ||
                        isSubmitting
                    }
                />
            )}

            {prescription && !submitted && (
                <p>
                    Prescription processed successfully.
                    Your doctor will review the extracted information.
                </p>
            )}

            <hr />

            {!submitted && (
                <button
                    onClick={submitConsultation}
                    disabled={
                        !doctorId ||
                        !consent ||
                        isBusy ||
                        (!transcript.trim() && !prescription) ||
                        (
                            prescriptionStatus !== "empty" &&
                            prescriptionStatus !== "ready"
                        )
                    }
                >
                    {isSubmitting
                        ? "Submitting consultation..."
                        : "Send to Doctor for Approval"}
                </button>
            )}

            {isSubmitting && (
                <p>
                    Extracting instructions and preparing
                    your consultation for review...
                </p>
            )}

            {submissionError && (
                <p role="alert" style={{ color: "red" }}>
                    {submissionError}
                </p>
            )}

            {success && (
                <div role="status">

                    <p style={{ color: "green" }}>
                        {success}
                    </p>

                    <p>
                        Your care plan will be available
                        after your doctor approves it.
                    </p>

                    <button onClick={resetForm}>
                        Start Another Consultation
                    </button>

                </div>
            )}

        </div>
    );
}

export default SpeechRecognizer;