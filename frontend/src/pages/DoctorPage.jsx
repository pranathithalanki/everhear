import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../api";
import CarePlanEditor from "../components/CarePlanEditor";
import "./DoctorPage.css";

function DoctorPage() {
  const [consultations, setConsultations] = useState([]);
  const [selected, setSelected] = useState(null);
  const [carePlan, setCarePlan] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [reason, setReason] = useState("");
  const lock = useRef(false);

  async function loadConsultations() {
    if (lock.current) return;
    lock.current = true;
    setLoading(true);
    setError("");
    try {
      setConsultations(await apiRequest("/consultations"));
      setSelected(null);
      setCarePlan(null);
      setReason("");
    } catch (error) {
      setError(error.message);
    } finally {
      lock.current = false;
      setLoading(false);
    }
  }

  useEffect(() => { loadConsultations(); }, []);

  async function openConsultation(id) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    setSelected(null);
    setCarePlan(null);
    setReason("");
    try {
      const data = await apiRequest(`/consultations/${id}`);
      setSelected(data);
      setCarePlan(data.draft_plan);
    } catch (error) {
      setError(error.message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function completeReview(action, body) {
    if (lock.current || selected?.status !== "pending") {
      throw new Error("This consultation is not available for review.");
    }
    lock.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    const id = selected.id;
    try {
      const result = await apiRequest(`/consultations/${id}/${action}`, {
        method: "POST",
        body: JSON.stringify(body)
      });
      setConsultations(previous => previous.map(item =>
        item.id === id ? {
          ...item,
          status: result.status,
          rejection_reason: action === "reject" ? body.reason : null
        } : item
      ));
      setSelected(null);
      setCarePlan(null);
      setReason("");
      setMessage(result.message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function rejectConsultation() {
    if (!reason.trim() || busy) return;
    try {
      await completeReview("reject", { reason: reason.trim() });
    } catch (error) {
      setError(error.message);
    }
  }

  return (
    <div className="doctor-dashboard">
      <h2>Doctor Dashboard</h2>
      <p>Review assigned consultations before releasing care plans.</p>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      <button onClick={loadConsultations} disabled={loading || busy}>
        Refresh
      </button>
      <div className={`doctor-workspace ${selected || busy ? "has-detail" : ""}`}>
      <aside className="doctor-list" aria-label="Assigned consultations">
      <h3>Consultations</h3>
      {loading && <p>Loading consultations...</p>}
      {!loading && consultations.length === 0 && <p>No assigned consultations yet.</p>}
      {consultations.map(item => (
        <div key={item.id} className={`doctor-list-item ${selected?.id === item.id ? "is-selected" : ""}`}>
          <h3>{item.patient_name}</h3>
          <p>Created: {item.created_at}</p>
          <p>Status: {item.status}</p>
          <button onClick={() => openConsultation(item.id)} disabled={loading || busy}>
            {item.status === "pending" ? "Review Consultation" : "View Consultation"}
          </button>
          <hr />
        </div>
      ))}
      </aside>
      <div className="doctor-detail" key={selected?.id || "empty"}>
      {busy && !selected && <p>Loading consultation...</p>}
      {!selected && !busy && <p>Select a consultation to review its details.</p>}
      {selected && (
        <section>
          <h2>Consultation Details</h2>
          <p>Patient: {consultations.find(item => item.id === selected.id)?.patient_name}</p>
          <p>Status: {selected.status}</p>
          <button disabled={busy || loading} onClick={() => {
            setSelected(null); setCarePlan(null); setReason("");
          }}>Close Consultation</button>
          <h3>Original Prescription</h3>
          {selected.prescription_image ? (
            <details open>
              <summary>View uploaded image</summary>
              <img
                src={`data:${selected.prescription_image.mime_type};base64,${selected.prescription_image.base64}`}
                alt="Original prescription uploaded by the patient"
                style={{ width: "100%", height: "auto", objectFit: "contain" }}
              />
            </details>
          ) : <p>No original prescription image available.</p>}
          {selected.prescription && (
            <details>
              <summary>Extracted prescription evidence (AI-generated)</summary>
              <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                {JSON.stringify(selected.prescription, null, 2)}
              </pre>
            </details>
          )}
          {selected.status === "pending" && carePlan && (
            <>
              <CarePlanEditor
                key={selected.id}
                carePlan={carePlan}
                onChange={setCarePlan}
                transcript={selected.transcript}
                busy={busy || loading}
                onApprove={(plan, reviewed) => completeReview("approve", {
                  care_plan: plan, reviewed
                })}
              />
              <h3>Reject Consultation</h3>
              <label htmlFor="rejection-reason">Reason for rejection</label>
              <textarea id="rejection-reason" value={reason}
                maxLength={1000} disabled={busy || loading}
                onChange={event => setReason(event.target.value)} />
              <button onClick={rejectConsultation}
                disabled={busy || loading || !reason.trim()}>
                Reject Consultation
              </button>
            </>
          )}
          {selected.status !== "pending" && (
            <>
              <details><summary>Consultation transcript</summary><p>{selected.transcript || "No transcript provided."}</p></details>
              {selected.status === "rejected" && <p>Reason: {selected.rejection_reason}</p>}
              {selected.approved_plan && <details><summary>Approved care plan</summary><pre style={{whiteSpace: "pre-wrap", overflowWrap: "anywhere"}}>{JSON.stringify(selected.approved_plan, null, 2)}</pre></details>}
            </>
          )}
        </section>
      )}
      </div>
      </div>
    </div>
  );
}

export default DoctorPage;
