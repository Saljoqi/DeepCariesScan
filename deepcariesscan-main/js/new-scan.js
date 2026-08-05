/* ==========================================================================
   DeepCariesScan — New Scan Behavior
   Vanilla JS, no framework (Design Bible §15).

   Live flow (Flask backend in backend/app.py):
     - Patient search:  GET  /api/patients?search=q
     - Analysis:        POST /api/analyze  (multipart image → lesions[])
     - New patient:     POST /api/patients (created when saving the record)
     - Save report:     POST /api/patients/:id/scans

   Lesion shape: [{ surface, severity, confidence, box: {x,y,w,h} }] with
   box values as PERCENTAGES of image width/height (0-100) so the overlay
   positions correctly regardless of the rendered image size. The model
   integration point is backend/inference.py — see its docstring for how
   to plug in real YOLO weights.

   When the backend isn't reachable (static preview), search and analysis
   fall back to the demo constants below so the page stays demoable.
   ========================================================================== */

(function () {
  "use strict";

  /* ------------------------------------------------------------------------
     DEMO PATIENT DIRECTORY — only used when the backend is offline
     ------------------------------------------------------------------------ */
  const DEMO_PATIENTS = [
    { id: "PT-004821", name: "Ahmad Raza",    age: 34, lastScan: "2026-06-28" },
    { id: "PT-004798", name: "Sana Bibi",      age: 27, lastScan: "2026-07-02" },
    { id: "PT-004777", name: "Bilal Hussain",  age: 41, lastScan: "2026-05-15" },
    { id: "PT-004761", name: "Fatima Noor",    age: 19, lastScan: "2026-06-30" },
    { id: "PT-004750", name: "Usman Ali",      age: 52, lastScan: "2026-06-22" },
    { id: "PT-004732", name: "Mehreen Sheikh", age: 8,  lastScan: "2026-06-18" },
  ];

  const DEMO_LESIONS = [
    { surface: "Occlusal surface", severity: "e",  confidence: 62, box: { x: 12, y: 10, w: 16, h: 20 } },
    { surface: "Mesial surface",    severity: "d2", confidence: 78, box: { x: 42, y: 30, w: 14, h: 18 } },
    { surface: "Distal surface",    severity: "p",  confidence: 91, box: { x: 65, y: 50, w: 18, h: 22 } },
    { surface: "Buccal surface",    severity: "d1", confidence: 55, box: { x: 25, y: 55, w: 15, h: 17 } },
  ];

  const SEVERITY_LABEL = { e: "Enamel", d1: "Dentin 1", d2: "Dentin 2", d3: "Dentin 3", p: "Pulp" };

  function initials(name) {
    return name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  }
  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function formatDate(iso) {
    if (!iso) return "—";
    return new Date(iso + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  }

  /* ------------------------------------------------------------------------
     STATE
     ------------------------------------------------------------------------ */
  let selectedPatient = null;
  let newPatientMode = false;
  let uploadedFile = null;
  let uploadedImageDataUrl = null;
  let currentResult = null;   // { lesions, status } from the last analysis
  let hasResults = false;

  /* ------------------------------------------------------------------------
     ELEMENTS
     ------------------------------------------------------------------------ */
  const tabExisting = document.getElementById("tabExisting");
  const tabNew = document.getElementById("tabNew");
  const existingPanel = document.getElementById("existingPatientPanel");
  const newPatientForm = document.getElementById("newPatientForm");
  const patientSearch = document.getElementById("patientSearch");
  const patientSearchResults = document.getElementById("patientSearchResults");
  const patientSearchWrap = document.getElementById("patientSearchWrap");
  const selectedPatientCard = document.getElementById("selectedPatientCard");
  const clearPatientBtn = document.getElementById("clearPatientBtn");
  const newPatientName = document.getElementById("newPatientName");
  const newPatientAge = document.getElementById("newPatientAge");
  const newPatientGender = document.getElementById("newPatientGender");
  const sessionDate = document.getElementById("sessionDate");

  const xrayUpload = document.getElementById("xrayUpload");
  const analyzeBtn = document.getElementById("analyzeBtn");
  const analyzeLabel = document.getElementById("analyzeLabel");
  const scanLoading = document.getElementById("scanLoading");
  const scanResult = document.getElementById("scanResult");
  const scanResultImage = document.getElementById("scanResultImage");
  const replaceImageBtn = document.getElementById("replaceImageBtn");
  const reanalyzeBtn = document.getElementById("reanalyzeBtn");

  const resultsSummary = document.getElementById("resultsSummary");
  const resultsEmpty = document.getElementById("resultsEmpty");
  const resultsList = document.getElementById("resultsList");
  const notesActions = document.getElementById("notesActions");
  const discardBtn = document.getElementById("discardBtn");
  const saveRecordBtn = document.getElementById("saveRecordBtn");
  const clinicianNotes = document.getElementById("clinicianNotes");

  // Session date defaults to today (editable)
  if (sessionDate && !sessionDate.value) {
    sessionDate.value = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  }

  /* ------------------------------------------------------------------------
     PATIENT TABS
     ------------------------------------------------------------------------ */
  function setTab(mode) {
    newPatientMode = mode === "new";
    tabExisting.classList.toggle("dcs-btn--primary", !newPatientMode);
    tabExisting.classList.toggle("dcs-btn--ghost", newPatientMode);
    tabExisting.setAttribute("aria-selected", String(!newPatientMode));
    tabNew.classList.toggle("dcs-btn--primary", newPatientMode);
    tabNew.classList.toggle("dcs-btn--ghost", !newPatientMode);
    tabNew.setAttribute("aria-selected", String(newPatientMode));
    existingPanel.hidden = newPatientMode;
    newPatientForm.hidden = !newPatientMode;
    updateAnalyzeAvailability();
  }
  tabExisting.addEventListener("click", () => setTab("existing"));
  tabNew.addEventListener("click", () => setTab("new"));

  /* ------------------------------------------------------------------------
     PATIENT SEARCH — live against /api/patients, demo list offline
     ------------------------------------------------------------------------ */
  async function searchPatients(query) {
    try {
      const data = await DCS.api.get(`/api/patients?search=${encodeURIComponent(query)}`);
      return data.results;
    } catch (err) {
      const q = query.toLowerCase();
      return DEMO_PATIENTS.filter((p) =>
        p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q));
    }
  }

  let searchDebounce;
  let searchSeq = 0;
  function renderSearchResults(query) {
    const q = query.trim();
    if (!q) { patientSearchResults.innerHTML = ""; return; }

    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(async () => {
      const seq = ++searchSeq;
      const matches = (await searchPatients(q)).slice(0, 6);
      if (seq !== searchSeq) return; // a newer search already rendered

      patientSearchResults.innerHTML = matches.map((p) => `
        <button type="button" class="dcs-patient-search-item" data-id="${esc(p.id)}">
          <div class="dcs-patient-card__avatar">${initials(p.name)}</div>
          <div>
            <div class="dcs-patient-search-item__name">${esc(p.name)}</div>
            <div class="dcs-patient-search-item__meta">${esc(p.id)} · Age ${p.age != null ? p.age : "—"}</div>
          </div>
        </button>
      `).join("");

      patientSearchResults.querySelectorAll(".dcs-patient-search-item").forEach((btn) => {
        btn.addEventListener("click", () => {
          const patient = matches.find((m) => m.id === btn.dataset.id);
          if (patient) selectPatient(patient);
        });
      });
    }, 200);
  }

  patientSearch.addEventListener("input", (e) => renderSearchResults(e.target.value));

  function selectPatient(patient) {
    selectedPatient = patient;

    document.getElementById("selectedPatientAvatar").textContent = initials(patient.name);
    document.getElementById("selectedPatientName").textContent = patient.name;
    document.getElementById("selectedPatientId").textContent = patient.id;
    document.getElementById("selectedPatientAge").textContent = patient.age != null ? patient.age : "—";
    document.getElementById("selectedPatientLastVisit").textContent =
      patient.lastScan ? formatDate(patient.lastScan) : "First visit";

    patientSearchWrap.hidden = true;
    selectedPatientCard.hidden = false;
    updateAnalyzeAvailability();
  }

  clearPatientBtn.addEventListener("click", () => {
    selectedPatient = null;
    patientSearch.value = "";
    patientSearchResults.innerHTML = "";
    patientSearchWrap.hidden = false;
    selectedPatientCard.hidden = true;
    updateAnalyzeAvailability();
  });

  newPatientName.addEventListener("input", updateAnalyzeAvailability);

  /* ------------------------------------------------------------------------
     UPLOAD
     ------------------------------------------------------------------------ */
  DCS.upload.init(xrayUpload, {
    onFile: (file) => {
      uploadedFile = file;
      const reader = new FileReader();
      reader.onload = (e) => { uploadedImageDataUrl = e.target.result; };
      reader.readAsDataURL(file);
      updateAnalyzeAvailability();
    },
  });

  function patientIsValid() {
    if (newPatientMode) return newPatientName.value.trim().length > 0;
    return !!selectedPatient;
  }

  function updateAnalyzeAvailability() {
    analyzeBtn.disabled = !(patientIsValid() && uploadedFile);
  }

  /* ------------------------------------------------------------------------
     RENDERING — bounding boxes + findings list
     ------------------------------------------------------------------------ */
  function highestSeverityRank(lesions) {
    const order = ["e", "d1", "d2", "d3", "p"];
    return lesions.reduce((max, l) => Math.max(max, order.indexOf(l.severity)), 0);
  }

  function renderBoundingBoxes(lesions) {
    const boxesHtml = lesions.map((l) => `
      <div class="dcs-bbox" style="
        left:${l.box.x}%; top:${l.box.y}%; width:${l.box.w}%; height:${l.box.h}%;
        border-color:var(--severity-${l.severity});
      ">
        <span class="dcs-bbox__label" style="background:var(--severity-${l.severity})">${SEVERITY_LABEL[l.severity]} · ${l.confidence}%</span>
      </div>
    `).join("");

    scanResultImage.innerHTML = `<img src="${uploadedImageDataUrl}" alt="Processed X-ray with detected lesions" />${boxesHtml}`;
  }

  function renderResultsList(lesions) {
    resultsEmpty.hidden = true;
    resultsSummary.hidden = false;
    const severityOrder = ["e", "d1", "d2", "d3", "p"];
    const worst = SEVERITY_LABEL[severityOrder[highestSeverityRank(lesions)]];
    resultsSummary.innerHTML = lesions.length
      ? `<strong>${lesions.length} lesion${lesions.length === 1 ? "" : "s"} detected</strong> · highest severity: <strong>${worst}</strong>`
      : `<strong>No lesions detected</strong> in this X-ray.`;

    resultsList.innerHTML = lesions.map((l, i) => `
      <div class="dcs-result-card" data-severity="${l.severity}">
        <div class="dcs-result-card__top">
          <span class="dcs-result-card__title">Lesion ${i + 1}</span>
          <span class="dcs-badge dcs-badge--${l.severity}">${SEVERITY_LABEL[l.severity]}</span>
        </div>
        <span class="dcs-result-card__location">${esc(l.surface)}</span>
        <div class="dcs-result-card__confidence">
          <div class="dcs-confidence-bar"><div class="dcs-confidence-bar__fill" style="width:${l.confidence}%;background:var(--severity-${l.severity})"></div></div>
          <span class="dcs-result-card__confidence-value">${l.confidence}%</span>
        </div>
      </div>
    `).join("");

    notesActions.hidden = false;
  }

  function setAnalyzing(isAnalyzing) {
    analyzeBtn.classList.toggle("dcs-loading", isAnalyzing);
    analyzeBtn.disabled = isAnalyzing || !(patientIsValid() && uploadedFile);
    analyzeLabel.textContent = isAnalyzing ? "Analyzing…" : "Analyze X-ray";
  }

  /* ------------------------------------------------------------------------
     ANALYSIS — POST /api/analyze; simulated fallback when offline
     ------------------------------------------------------------------------ */
  async function requestAnalysis() {
    try {
      const form = new FormData();
      form.append("image", uploadedFile);
      const data = await DCS.api.post("/api/analyze", form);
      return { lesions: data.lesions, status: data.status };
    } catch (err) {
      if (err.status) throw err;               // real API error (e.g. 403)
      // Backend offline — simulate a short inference delay with demo data
      await new Promise((resolve) => setTimeout(resolve, 1800));
      return { lesions: DEMO_LESIONS, status: "review" };
    }
  }

  async function runAnalysis() {
    if (!uploadedFile || !patientIsValid()) return;

    setAnalyzing(true);
    xrayUpload.style.display = "none";
    scanResult.hidden = true;

    const stopPanel = DCS.loading.showPanel(scanLoading, "Analyzing X-ray…");
    scanLoading.hidden = false;

    try {
      currentResult = await requestAnalysis();
    } catch (err) {
      stopPanel();
      scanLoading.hidden = true;
      xrayUpload.style.display = "";
      setAnalyzing(false);
      DCS.toast.show({ type: "error", title: "Analysis failed", message: err.message });
      return;
    }

    stopPanel();
    scanLoading.hidden = true;
    scanResult.hidden = false;
    setAnalyzing(false);

    renderBoundingBoxes(currentResult.lesions);
    renderResultsList(currentResult.lesions);
    hasResults = true;

    DCS.toast.show({
      type: "success",
      title: "Analysis complete",
      message: `${currentResult.lesions.length} lesion${currentResult.lesions.length === 1 ? "" : "s"} detected across the uploaded X-ray.`,
    });
  }

  analyzeBtn.addEventListener("click", runAnalysis);
  reanalyzeBtn.addEventListener("click", runAnalysis);

  replaceImageBtn.addEventListener("click", () => {
    uploadedFile = null;
    uploadedImageDataUrl = null;
    currentResult = null;
    hasResults = false;
    xrayUpload.style.display = "";
    xrayUpload.classList.remove("dcs-has-file");
    const preview = xrayUpload.querySelector(".dcs-upload__preview");
    if (preview) preview.remove();
    const prompt = xrayUpload.querySelector(".dcs-upload__prompt");
    if (prompt) prompt.style.display = "";
    scanResult.hidden = true;
    resultsEmpty.hidden = false;
    resultsSummary.hidden = true;
    resultsList.innerHTML = "";
    notesActions.hidden = true;
    updateAnalyzeAvailability();
  });

  /* ------------------------------------------------------------------------
     SAVE / DISCARD — persists to the patient's record (creating the patient
     first when in "New Patient" mode)
     ------------------------------------------------------------------------ */
  async function resolvePatientId() {
    if (!newPatientMode) return selectedPatient.id;
    const data = await DCS.api.post("/api/patients", {
      name: newPatientName.value.trim(),
      age: parseInt(newPatientAge.value, 10) || null,
      gender: newPatientGender.value,
    });
    return data.patient.id;
  }

  saveRecordBtn.addEventListener("click", async () => {
    if (!hasResults || !currentResult) return;
    saveRecordBtn.disabled = true;

    try {
      const patientId = await resolvePatientId();
      await DCS.api.post(`/api/patients/${encodeURIComponent(patientId)}/scans`, {
        lesions: currentResult.lesions,
        status: currentResult.status,
        notes: clinicianNotes.value.trim(),
        image: uploadedImageDataUrl,
      });
      DCS.toast.show({
        type: "success",
        title: "Saved to patient record",
        message: "This scan and your notes have been added to the patient's history.",
      });
      setTimeout(() => { window.location.href = `patient-details.html?id=${encodeURIComponent(patientId)}`; }, 900);
    } catch (err) {
      saveRecordBtn.disabled = false;
      DCS.toast.show({ type: "error", title: "Could not save", message: err.message });
    }
  });

  discardBtn.addEventListener("click", () => {
    clinicianNotes.value = "";
    DCS.toast.show({ type: "info", title: "Scan discarded", message: "No changes were saved." });
  });
})();
