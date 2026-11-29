import { useState, useRef } from 'react'

const medicationFields = [
    "name",
    "label",
    "strength",
    "dosage",
    "timing",
    "frequency",
    "duration",
    "purpose",
    "meal_relation",
    "before",
    "after",
    "missed_dose"
]

const careFields = [
    "activity",
    "timing",
    "frequency",
    "duration",
    "method",
    "purpose",
    "before",
    "after"
]


function RequiredMark() {
    return <span aria-hidden="true" style={{ color: "#d32f2f", fontWeight: 700 }}> *</span>
}

function EditableField({ label, value, onChange, required = false }) {
    return (
        <div className="editable-field">
            <label>
                {label.replaceAll("_", " ")}
                {required && <RequiredMark />}
                <input
                    type="text"
                    required={required}
                    aria-invalid={required && !value?.trim()}
                    value={value ?? ""}
                    placeholder="Not specified"
                    onChange={e =>
                        onChange(e.target.value || null)
                    }
                />
            </label>
        </div>
    )
}


function EditableList({ title, items = [], onChange }) {

    function updateItem(index, value) {
        onChange(
            items.map((item, i) =>
                i === index ? value : item
            )
        )
    }

    function removeItem(index) {
        onChange(
            items.filter((_, i) => i !== index)
        )
    }

    function moveItem(index, direction) {
        const newIndex = index + direction

        if (newIndex < 0 || newIndex >= items.length) {
            return
        }

        const updated = [...items]

        ;[updated[index], updated[newIndex]] =
            [updated[newIndex], updated[index]]

        onChange(updated)
    }

    return (
        <div className="editable-list">

            <h4>{title}</h4>

            {items.map((item, index) => (
                <div className="list-row" key={index}>

                    <span>{index + 1}.{title !== "Unresolved discrepancies" && <RequiredMark />}</span>

                    <input
                        value={item}
                        aria-label={`${title} ${index + 1}`}
                        required={title !== "Unresolved discrepancies"}
                        onChange={e =>
                            updateItem(index, e.target.value)
                        }
                    />

                    <button
                        disabled={index === 0}
                        onClick={() => moveItem(index, -1)}
                    >
                        ↑
                    </button>

                    <button
                        disabled={index === items.length - 1}
                        onClick={() => moveItem(index, 1)}
                    >
                        ↓
                    </button>

                    <button
                        onClick={() => removeItem(index)}
                    >
                        Delete
                    </button>

                </div>
            ))}

            <button
                onClick={() => onChange([...items, ""])}
            >
                + Add instruction
            </button>

        </div>
    )
}


function CarePlanEditor({ carePlan, onChange, transcript, onApprove, busy = false }) {

    const [reviewed, setReviewed] = useState(false)
    const [saving, setSaving] = useState(false)
    const [approvalError, setApprovalError] = useState("")
    const savingRef = useRef(false)

    function updatePlan(updatedPlan) {
        if (busy || savingRef.current) return
        onChange(updatedPlan)

        // Any edit requires a fresh review.
        setReviewed(false)
        setApprovalError("")
    }

    function updateField(field, value) {
        updatePlan({
            ...carePlan,
            [field]: value
        })
    }

    function updateEntry(section, index, field, value) {
        const updated = carePlan[section].map((item, i) =>
            i === index
                ? { ...item, [field]: field === "activity" ? (value ?? "") : value }
                : item
        )

        updateField(section, updated)
    }

    function removeEntry(section, index) {
        updateField(
            section,
            carePlan[section].filter((_, i) => i !== index)
        )
    }

    function addEntry(section, fields) {
        const newEntry = Object.fromEntries(
            fields.map(field => [field, null])
        )

        newEntry.steps = []
        newEntry.source_text = null

        if (section === "medications") {
            newEntry.discrepancies = []
            newEntry.prescription_source = null
        }

        if (section === "care_instructions") {
            newEntry.activity = ""
        }

        updateField(section, [
            ...carePlan[section],
            newEntry
        ])
    }

    function renderSection(section, fields, title) {
        return (
            <section>

                <h2>{title}</h2>

                {carePlan[section].map((item, index) => (
                    <div
                        className="review-card"
                        key={index}
                    >

                        <h3>
                            {item.name ||
                             item.label ||
                             item.activity ||
                             `Entry ${index + 1}`}
                        </h3>

                        {fields.map(field => (
                            <EditableField
                                key={field}
                                label={field}
                                required={section === "medications"
                                    ? ["name", "dosage"].includes(field)
                                    : field === "activity"}
                                value={item[field]}
                                onChange={value =>
                                    updateEntry(
                                        section,
                                        index,
                                        field,
                                        value
                                    )
                                }
                            />
                        ))}

                        {section === "medications" && (
                            <>
                                <EditableList
                                    title="Unresolved discrepancies"
                                    items={item.discrepancies || []}
                                    onChange={value =>
                                        updateEntry(
                                            section,
                                            index,
                                            "discrepancies",
                                            value
                                        )
                                    }
                                />

                                {item.prescription_source && (
                                    <details>
                                        <summary>Prescription evidence</summary>
                                        <p>{item.prescription_source}</p>
                                    </details>
                                )}
                            </>
                        )}

                        <EditableList
                            title="Instruction sequence"
                            items={item.steps}
                            onChange={value =>
                                updateEntry(
                                    section,
                                    index,
                                    "steps",
                                    value
                                )
                            }
                        />

                        <details>
                            <summary>Original source text</summary>
                            <p>
                                {item.source_text ||
                                 (item.prescription_source ? "No consultation evidence" : "Manually added entry")}
                            </p>
                        </details>

                        <button
                            onClick={() =>
                                removeEntry(section, index)
                            }
                        >
                            Remove entry
                        </button>

                    </div>
                ))}

                <button
                    onClick={() => addEntry(section, fields)}
                >
                    + Add entry
                </button>

            </section>
        )
    }

    const missingMedicationDetails =
        carePlan.medications.some(
            medication =>
                !medication.name?.trim() ||
                !medication.dosage?.trim()
        )

    const missingActivity =
        carePlan.care_instructions.some(
            item => !item.activity?.trim()
        )

    const hasDiscrepancies = carePlan.medications.some(
        medication => medication.discrepancies?.length > 0
    )

    const hasGeneralUncertainties = carePlan.additional_instructions.some(
        instruction => /REQUIRES VERIFICATION/i.test(instruction)
    )

    const instructionLists = [
        carePlan.precautions,
        carePlan.warning_signs,
        carePlan.additional_instructions,
        ...carePlan.medications.map(item => item.steps || []),
        ...carePlan.care_instructions.map(item => item.steps || [])
    ]
    const hasEmptyInstructions = instructionLists.some(
        items => items.some(item => !item.trim())
    )
    const hasInstructions = Boolean(
        carePlan.medications.length || carePlan.care_instructions.length ||
        carePlan.precautions.length || carePlan.warning_signs.length ||
        carePlan.follow_up?.trim() || carePlan.additional_instructions.length
    )
    const cannotApprove = !reviewed || missingMedicationDetails ||
        missingActivity || hasDiscrepancies || hasGeneralUncertainties ||
        hasEmptyInstructions || !hasInstructions || !carePlan.is_valid ||
        Boolean(carePlan.validation_error)

    async function approve() {
        if (cannotApprove || busy || savingRef.current) return
        savingRef.current = true
        setSaving(true)
        setApprovalError("")
        try {
            await onApprove(carePlan, reviewed)
        } catch (error) {
            setApprovalError(error.message)
        } finally {
            savingRef.current = false
            setSaving(false)
        }
    }

    return (
        <fieldset className="care-plan-editor" disabled={busy || saving} style={{ minWidth: 0 }}>

            <h2>Doctor Verification</h2>

            <p>Draft care plan — not yet approved</p>
            <p>Fields marked with <RequiredMark /> are required.</p>

            <details>
                <summary>View complete consultation</summary>
                <p>{transcript}</p>
            </details>

            <EditableField
                label="condition"
                value={carePlan.condition}
                onChange={value =>
                    updateField("condition", value)
                }
            />

            {renderSection(
                "medications",
                medicationFields,
                "Medications"
            )}

            {renderSection(
                "care_instructions",
                careFields,
                "Care Instructions"
            )}

            <EditableList
                title="Precautions"
                items={carePlan.precautions}
                onChange={value =>
                    updateField("precautions", value)
                }
            />

            <EditableList
                title="Warning Signs"
                items={carePlan.warning_signs}
                onChange={value =>
                    updateField("warning_signs", value)
                }
            />

            <EditableField
                label="follow_up"
                value={carePlan.follow_up}
                onChange={value =>
                    updateField("follow_up", value)
                }
            />

            <EditableList
                title="Additional Instructions"
                items={carePlan.additional_instructions}
                onChange={value =>
                    updateField(
                        "additional_instructions",
                        value
                    )
                }
            />

            <hr />

            {missingMedicationDetails && (
                <p>
                    Please confirm all medication names
                    and dosages before completing review.
                </p>
            )}

            {missingActivity && (
                <p>Please fill in all activity names.</p>
            )}

            {hasDiscrepancies && (
                <p role="alert">
                    Resolve all medication discrepancies before confirming.
                    Correct the relevant fields before deleting a discrepancy.
                </p>
            )}

            {hasGeneralUncertainties && (
                <p role="alert">
                    Resolve instructions marked REQUIRES VERIFICATION
                    before confirming review.
                </p>
            )}

            <label>
                <input
                    type="checkbox"
                    required
                    checked={reviewed}
                    onChange={e => {
                        setReviewed(e.target.checked)
                        setApprovalError("")
                    }}
                />

                I have reviewed the instructions,
                timings, dosages and sequence of activities.
                <RequiredMark />
            </label>

            <br />

            {hasEmptyInstructions && <p role="alert">Remove or complete empty instructions.</p>}
            {!hasInstructions && <p role="alert">Add at least one care instruction or other actionable item.</p>}
            {(!carePlan.is_valid || carePlan.validation_error) && (
                <p role="alert">This draft contains a validation error.</p>
            )}

            <button
                disabled={cannotApprove || busy || saving}
                onClick={approve}
            >
                {saving ? "Approving..." : "Approve Care Plan"}
            </button>

            {approvalError && <p role="alert">{approvalError}</p>}

        </fieldset>
    )
}

export default CarePlanEditor
