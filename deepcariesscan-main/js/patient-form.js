/* ==========================================================================
   DeepCariesScan — Patient form modal (shared)
   Vanilla JS, no framework (Design Bible §15).

   DCS.patientForm.open({ patient?, onSaved(patient) })
     - without `patient`: creates a new record  (POST /api/patients)
     - with `patient`:    edits the record      (PUT  /api/patients/:id)
   Dentist-only — the backend enforces this; the UI never shows the entry
   points to patient users.
   ========================================================================== */

(function () {
  "use strict";

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function fieldHtml(id, label, value, type = "text", attrs = "") {
    return `
      <div class="dcs-field">
        <label class="dcs-field__label" for="${id}">${label}</label>
        <input class="dcs-input dcs-focus-ring" type="${type}" id="${id}" value="${esc(value)}" ${attrs} />
      </div>`;
  }

  function open({ patient = null, onSaved } = {}) {
    const isEdit = !!patient;
    const p = patient || {};

    const bodyHtml = `
      ${fieldHtml("pfName", "Full name", p.name, "text", 'placeholder="e.g., Ahmad Raza"')}
      <div class="dcs-form-row">
        ${fieldHtml("pfAge", "Age", p.age, "number", 'min="1" max="120"')}
        <div class="dcs-field">
          <label class="dcs-field__label" for="pfGender">Gender</label>
          <select class="dcs-select dcs-focus-ring" id="pfGender">
            <option ${p.gender === "Female" ? "selected" : ""}>Female</option>
            <option ${p.gender === "Male" ? "selected" : ""}>Male</option>
            <option ${p.gender && p.gender !== "Male" && p.gender !== "Female" ? "selected" : ""}>Other / Prefer not to say</option>
          </select>
        </div>
      </div>
      <div class="dcs-form-row">
        ${fieldHtml("pfDob", "Date of birth", p.dob, "date")}
        ${fieldHtml("pfPhone", "Phone", p.phone, "tel", 'placeholder="+92 300 0000000"')}
      </div>
      ${fieldHtml("pfEmail", "Email", p.email, "email")}
      ${fieldHtml("pfAddress", "Address", p.address)}
      ${fieldHtml("pfEmergency", "Emergency contact", p.emergencyContact, "tel")}
    `;

    DCS.modal.open({
      title: isEdit ? `Edit patient — ${p.id}` : "New patient",
      bodyHtml,
      actions: [
        { label: "Cancel", className: "dcs-btn--ghost" },
        {
          label: isEdit ? "Save changes" : "Create patient",
          className: "dcs-btn--primary",
          onClick: async (close, btn) => {
            const payload = {
              name: document.getElementById("pfName").value.trim(),
              age: parseInt(document.getElementById("pfAge").value, 10) || null,
              gender: document.getElementById("pfGender").value,
              dob: document.getElementById("pfDob").value,
              phone: document.getElementById("pfPhone").value.trim(),
              email: document.getElementById("pfEmail").value.trim(),
              address: document.getElementById("pfAddress").value.trim(),
              emergencyContact: document.getElementById("pfEmergency").value.trim(),
            };
            if (!payload.name) {
              DCS.toast.show({ type: "warning", title: "Missing information", message: "Patient name is required." });
              return;
            }
            btn.disabled = true;
            try {
              const data = isEdit
                ? await DCS.api.put(`/api/patients/${encodeURIComponent(p.id)}`, payload)
                : await DCS.api.post("/api/patients", payload);
              close();
              DCS.toast.show({
                type: "success",
                title: isEdit ? "Patient updated" : "Patient created",
                message: `${data.patient.name} (${data.patient.id}) has been saved.`,
              });
              if (typeof onSaved === "function") onSaved(data.patient);
            } catch (err) {
              btn.disabled = false;
              DCS.toast.show({ type: "error", title: "Could not save", message: err.message });
            }
          },
        },
      ],
    });
  }

  window.DCS = window.DCS || {};
  DCS.patientForm = { open };
})();
