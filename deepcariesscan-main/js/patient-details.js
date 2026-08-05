/* ==========================================================================
   DeepCariesScan — Patient Details Behavior
   Vanilla JS, no framework (Design Bible §15).

   Live data: the patient is resolved from ?id= via GET /api/patients/:id.
   Dentists can edit the record, save medical notes, and delete individual
   scan reports; patient accounts get a read-only view of their own record
   plus per-report PDF download. When no backend is reachable (static
   preview) the demo record below is shown instead.
   ========================================================================== */

(function () {
  "use strict";

  const MOCK_PATIENT = {
    id: "PT-004821",
    name: "Ahmad Raza",
    age: 34,
    gender: "Male",
    dob: "1992-03-14",
    phone: "+92 300 1234567",
    email: "ahmad.raza@email.com",
    address: "Hayatabad, Peshawar",
    emergencyContact: "+92 300 7654321",
    medicalTags: ["Penicillin allergy", "Type 2 Diabetes"],
    notes: "Patient is diabetic — monitor healing time if any restorative work is needed. Prefers morning appointments.",
    firstVisit: "2026-04-22",
    scans: [
      { id: null, date: "2026-04-22", type: "Periapical", severity: "e",  confidence: 90, status: "complete" },
      { id: null, date: "2026-06-02", type: "Periapical", severity: "d1", confidence: 71, status: "complete" },
      { id: null, date: "2026-07-11", type: "Periapical", severity: "d2", confidence: 78, status: "review" },
    ],
  };

  const SEVERITY_LABEL = { e: "Enamel", d1: "Dentin 1", d2: "Dentin 2", d3: "Dentin 3", p: "Pulp" };
  const SEVERITY_ORDER = ["e", "d1", "d2", "d3", "p"];
  const STATUS_BADGE = {
    complete: '<span class="dcs-badge dcs-badge--success">Complete</span>',
    review: '<span class="dcs-badge dcs-badge--warning">Needs review</span>',
  };

  let patient = null;

  function formatDate(iso) {
    if (!iso) return "—";
    return new Date(iso + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  }
  function initials(name) {
    return name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  }
  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value || "—";
  }

  /* ------------------------------------------------------------------------
     BANNER + INFO + MEDICAL NOTES
     ------------------------------------------------------------------------ */
  function renderProfile(p) {
    document.getElementById("profileAvatar").textContent = initials(p.name);
    document.getElementById("profileName").textContent = p.name;
    setText("tagId", p.id);
    setText("tagAge", p.age != null ? String(p.age) : "");
    setText("tagGender", p.gender);
    setText("tagPhone", p.phone);
    setText("tagFirstVisit", formatDate(p.firstVisit));

    setText("infoDob", p.dob ? formatDate(p.dob) : "");
    setText("infoGender", p.gender);
    setText("infoPhone", p.phone);
    setText("infoEmail", p.email);
    setText("infoAddress", p.address);
    setText("infoEmergency", p.emergencyContact);

    const tags = document.getElementById("medicalTags");
    tags.innerHTML = (p.medicalTags || []).map(
      (t) => `<span class="dcs-medical-tag">${esc(t)}</span>`
    ).join("");
    if (!(p.medicalTags || []).length) tags.style.display = "none";
    else tags.style.display = "";

    document.getElementById("patientNotes").value = p.notes || "";
  }

  /* ------------------------------------------------------------------------
     STATS
     ------------------------------------------------------------------------ */
  function renderStats(p) {
    const scans = p.scans || [];
    const highestRank = scans.reduce((max, s) => Math.max(max, SEVERITY_ORDER.indexOf(s.severity)), 0);
    const latest = scans[scans.length - 1];

    document.getElementById("statTotalScans").textContent = scans.length;
    document.getElementById("statHighestSeverity").textContent =
      scans.length ? SEVERITY_LABEL[SEVERITY_ORDER[highestRank]] : "—";
    document.getElementById("statLastVisit").textContent = latest ? formatDate(latest.date) : "—";
    document.getElementById("statCurrentStatus").innerHTML =
      latest ? STATUS_BADGE[latest.status] : "—";
  }

  /* ------------------------------------------------------------------------
     SEVERITY TREND CHART
     ------------------------------------------------------------------------ */
  function renderTrend(scans) {
    const container = document.getElementById("trendChart");
    container.innerHTML = scans.map((s) => {
      const rank = SEVERITY_ORDER.indexOf(s.severity);
      const heightPct = ((rank + 1) / SEVERITY_ORDER.length) * 100;
      return `
        <div class="dcs-trend__col">
          <span class="dcs-trend__severity-label" style="color:var(--severity-${s.severity})">${SEVERITY_LABEL[s.severity]}</span>
          <div class="dcs-trend__bar-track">
            <div class="dcs-trend__bar" data-height="${heightPct}" style="height:0%;background:var(--severity-${s.severity})"></div>
          </div>
          <span class="dcs-trend__date">${formatDate(s.date)}</span>
        </div>
      `;
    }).join("");

    requestAnimationFrame(() => {
      container.querySelectorAll(".dcs-trend__bar").forEach((bar) => {
        bar.style.height = bar.dataset.height + "%";
      });
    });
  }

  /* ------------------------------------------------------------------------
     SCAN HISTORY TABLE — view / download PDF (all roles), delete (dentist)
     ------------------------------------------------------------------------ */
  function renderScanHistory(p) {
    const tbody = document.getElementById("scanHistoryBody");
    const ordered = (p.scans || []).slice().reverse(); // most recent first

    if (!ordered.length) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-secondary);padding:var(--space-4);">No scans recorded yet.</td></tr>`;
      return;
    }

    tbody.innerHTML = ordered.map((s) => `
      <tr>
        <td>${formatDate(s.date)}</td>
        <td>${esc(s.type)}</td>
        <td><span class="dcs-badge dcs-badge--${s.severity}">${SEVERITY_LABEL[s.severity]}</span></td>
        <td>
          <div class="dcs-table__confidence">
            <div class="dcs-confidence-bar"><div class="dcs-confidence-bar__fill" style="width:${s.confidence}%;background:var(--severity-${s.severity})"></div></div>
            <span>${s.confidence}%</span>
          </div>
        </td>
        <td>${STATUS_BADGE[s.status]}</td>
        <td>
          <div style="display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap;">
            <a href="${s.id ? `ai-analysis.html?scan=${s.id}` : `ai-analysis.html?patient=${encodeURIComponent(p.id)}&date=${s.date}`}" class="dcs-btn dcs-btn--ghost dcs-btn--small dcs-focus-ring">View</a>
            ${s.id ? `<a href="/api/scans/${s.id}/report.pdf" class="dcs-btn dcs-btn--ghost dcs-btn--small dcs-focus-ring" download>Download</a>` : ""}
            ${s.id ? `<button type="button" class="dcs-btn dcs-btn--destructive dcs-btn--small dcs-focus-ring" data-delete-scan="${s.id}" data-dentist-only>Delete</button>` : ""}
          </div>
        </td>
      </tr>
    `).join("");

    tbody.querySelectorAll("[data-delete-scan]").forEach((btn) => {
      btn.addEventListener("click", () => confirmDeleteScan(parseInt(btn.dataset.deleteScan, 10)));
    });
  }

  function confirmDeleteScan(scanId) {
    DCS.modal.open({
      title: "Delete scan report",
      bodyHtml: `<p style="margin:0;color:var(--text-secondary);font-size:var(--text-body);">
        This permanently deletes the scan report and its AI findings from
        <strong>${esc(patient.name)}</strong>'s record. This cannot be undone.</p>`,
      actions: [
        { label: "Cancel", className: "dcs-btn--ghost" },
        {
          label: "Delete report",
          className: "dcs-btn--destructive",
          onClick: async (close, btn) => {
            btn.disabled = true;
            try {
              await DCS.api.del(`/api/scans/${scanId}`);
              close();
              DCS.toast.show({ type: "success", title: "Report deleted", message: "The scan report has been removed." });
              loadPatient();
            } catch (err) {
              btn.disabled = false;
              DCS.toast.show({ type: "error", title: "Could not delete", message: err.message });
            }
          },
        },
      ],
    });
  }

  /* ------------------------------------------------------------------------
     ACTIONS — edit info (modal), save notes (dentist only)
     ------------------------------------------------------------------------ */
  document.getElementById("saveNotesBtn").addEventListener("click", async () => {
    const notes = document.getElementById("patientNotes").value;
    try {
      await DCS.api.put(`/api/patients/${encodeURIComponent(patient.id)}`, { notes });
      DCS.toast.show({ type: "success", title: "Notes saved", message: "Patient medical notes have been updated." });
    } catch (err) {
      DCS.toast.show({ type: "error", title: "Could not save notes", message: err.message });
    }
  });

  document.getElementById("editInfoBtn").addEventListener("click", () => {
    if (!patient) return;
    DCS.patientForm.open({ patient, onSaved: (updated) => { patient = { ...patient, ...updated }; renderAll(patient); } });
  });

  function renderAll(p) {
    renderProfile(p);
    renderStats(p);
    renderTrend(p.scans || []);
    renderScanHistory(p);

    // Patients get a read-only view of their notes
    if (window.DCS && DCS.isPatient && DCS.isPatient()) {
      document.getElementById("patientNotes").setAttribute("readonly", "readonly");
    }
  }

  /* ------------------------------------------------------------------------
     INIT — resolve patient from the query string
     ------------------------------------------------------------------------ */
  async function loadPatient() {
    const params = new URLSearchParams(window.location.search);
    let requestedId = params.get("id");

    if (window.DCS && DCS.ready) {
      const user = await DCS.ready;
      // Patient accounts always land on their own record
      if (user && user.role === "patient") requestedId = user.patientId;
    }

    try {
      const data = await DCS.api.get(`/api/patients/${encodeURIComponent(requestedId || MOCK_PATIENT.id)}`);
      patient = data.patient;
    } catch (err) {
      if (err.status === 404) {
        DCS.toast.show({ type: "error", title: "Patient not found", message: "Returning to patient history." });
        setTimeout(() => { window.location.href = "patient-history.html"; }, 1200);
        return;
      }
      if (err.status === 403) {
        DCS.toast.show({ type: "warning", title: "Access restricted", message: err.message });
        patient = null;
        if (DCS.session && DCS.session.patientId) {
          setTimeout(() => { window.location.href = `patient-details.html?id=${encodeURIComponent(DCS.session.patientId)}`; }, 1200);
        }
        return;
      }
      // Static preview / backend offline — show the demo record.
      patient = MOCK_PATIENT;
    }
    renderAll(patient);
  }

  loadPatient();
})();
