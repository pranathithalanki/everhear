import { useState, useEffect, useRef } from "react";
import { apiRequest } from "../api";

function PrescriptionUploader({
    onExtract,
    onStatusChange,
    disabled = false
}) {

    const [file, setFile] = useState(null);
    const [preview, setPreview] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [extracted, setExtracted] = useState(false);

    const inputRef = useRef(null);
    const loadingRef = useRef(false);

    useEffect(() => {

        if (!file) {
            setPreview("");
            return;
        }

        const url = URL.createObjectURL(file);

        setPreview(url);

        return () => URL.revokeObjectURL(url);

    }, [file]);

    function handleFileChange(event) {

        const selected = event.target.files[0];

        setError("");
        setFile(null);
        setExtracted(false);
        onExtract(null);
        onStatusChange("empty");

        if (!selected) return;

        if (!["image/jpeg", "image/png"].includes(selected.type)) {

            setError("Please select a JPG or PNG image.");
            onStatusChange("error");
            return;
        }

        if (selected.size === 0) {

            setError("The selected image is empty.");
            onStatusChange("error");
            return;
        }

        if (selected.size > 5 * 1024 * 1024) {

            setError("Image must be smaller than 5 MB.");
            onStatusChange("error");
            return;
        }

        setFile(selected);
        onStatusChange("unread");
    }

    function removePrescription() {

        setFile(null);
        setError("");
        setExtracted(false);

        onExtract(null);
        onStatusChange("empty");

        if (inputRef.current) {
            inputRef.current.value = "";
        }
    }

    async function extractPrescription() {

        if (!file || loadingRef.current || disabled) return;

        loadingRef.current = true;

        setLoading(true);
        setError("");
        setExtracted(false);

        onExtract(null);
        onStatusChange("reading");

        const formData = new FormData();

        formData.append("file", file);

        try {

            const data = await apiRequest(
                "/extract-prescription",
                {
                    method: "POST",
                    body: formData
                }
            );

            if (!data?.is_valid) {
                throw new Error(
                    data?.validation_error ||
                    "Invalid prescription."
                );
            }

            onExtract(data);
            setExtracted(true);
            onStatusChange("ready");

        } catch (error) {

            setError(error.message);
            onStatusChange("error");

        } finally {

            loadingRef.current = false;
            setLoading(false);
        }
    }

    return (
        <section className="prescription-uploader">

            <h2>Upload Prescription</h2>

            <p>
                Optional: upload a prescription to help
                identify medications mentioned during
                the consultation.
            </p>

            <input
                ref={inputRef}
                type="file"
                accept="image/jpeg,image/png"
                onChange={handleFileChange}
                disabled={loading || disabled}
            />

            {preview && (
                <img
                    src={preview}
                    alt="Uploaded prescription"
                    style={{
                        maxWidth: "300px",
                        maxHeight: "400px",
                        objectFit: "contain"
                    }}
                />
            )}

            <div>

                <button
                    onClick={extractPrescription}
                    disabled={
                        !file ||
                        loading ||
                        disabled ||
                        extracted
                    }
                >
                    {loading
                        ? "Reading prescription..."
                        : extracted
                            ? "Prescription Processed"
                            : "Extract Prescription"}
                </button>

                {(file || error) && (
                    <button
                        onClick={removePrescription}
                        disabled={loading || disabled}
                    >
                        Remove Prescription
                    </button>
                )}

            </div>

            {extracted && (
                <p role="status" style={{ color: "green" }}>
                    Prescription ready for submission.
                </p>
            )}

            {error && (
                <p role="alert" style={{ color: "red" }}>
                    {error}
                </p>
            )}

        </section>
    );
}

export default PrescriptionUploader;