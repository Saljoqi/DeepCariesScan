/* ==========================================================================
   DeepCariesScan — Shared API client + session/role handling
   Vanilla JS, no framework (Design Bible §15).

   Exposes DCS.api (fetch helpers) and DCS.session (current user, or null
   when previewing the frontend without the Flask backend running).

   ROLE GATING:
   - dentist: full access (create / update / delete patients & reports).
   - patient: view-only. Dentist-only pages redirect to the patient's own
     record, and any element marked with [data-dentist-only] is hidden via
     the `dcs-role-patient` class on <html>.
   ========================================================================== */

(function () {
  "use strict";

  const PAGE = (window.location.pathname.split("/").pop() || "login.html").toLowerCase();
  const PUBLIC_PAGES = ["login.html", "404.html", "component-library.html", ""];
  const DENTIST_ONLY_PAGES = ["dashboard.html", "new-scan.html", "settings.html", "doctor-profile.html"];

  async function request(method, url, body, opts = {}) {
    const init = { method, headers: {}, credentials: "same-origin" };
    if (body instanceof FormData) {
      init.body = body;
    } else if (body !== undefined) {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(body);
    }
    const res = await fetch(url, init);
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const err = new Error((data && data.message) || `Request failed (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  const api = {
    get: (url) => request("GET", url),
    post: (url, body) => request("POST", url, body),
    put: (url, body) => request("PUT", url, body),
    del: (url) => request("DELETE", url),
  };

  window.DCS = window.DCS || {};
  DCS.api = api;
  DCS.session = null; // resolved by DCS.ready

  function isPatient() {
    return !!(DCS.session && DCS.session.role === "patient");
  }

  function initials(name) {
    return String(name || "?").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  }

  /* Apply role-based UI: hide dentist-only controls & nav for patients,
     and personalize the account menu for whoever is signed in. */
  function applySession() {
    const user = DCS.session;
    if (!user) return;

    // Account menu (bottom-left avatar)
    const trigger = document.querySelector("#avatarBtn .dcs-patient-card__avatar");
    if (trigger) trigger.textContent = initials(user.name);
    const nameEl = document.querySelector("#avatarDropdown .dcs-app__dropdown-header .name");
    const roleEl = document.querySelector("#avatarDropdown .dcs-app__dropdown-header .role");
    if (nameEl) nameEl.textContent = user.name;
    if (roleEl) roleEl.textContent = user.email;

    if (isPatient()) {
      document.documentElement.classList.add("dcs-role-patient");

      // Pill nav: patients only keep "History" (their own record listing)
      document.querySelectorAll(
        '.dcs-pillnav__item[data-page="dashboard"], .dcs-pillnav__item[data-page="new-scan"], .dcs-pillnav__item[data-page="settings"]'
      ).forEach((el) => { el.style.display = "none"; });

      // Account menu: no doctor profile / settings for patients
      document.querySelectorAll('#avatarDropdown a[href="doctor-profile.html"], #avatarDropdown a[href="settings.html"]')
        .forEach((el) => { el.style.display = "none"; });
    }
  }

  /* Session bootstrap — a single shared promise every page script can await:
       const user = await DCS.ready;   // user object, or null in preview mode */
  DCS.ready = (async () => {
    if (PUBLIC_PAGES.includes(PAGE)) return null;
    try {
      const data = await api.get("/api/me");
      DCS.session = data.user;
    } catch (err) {
      if (err.status === 401) {
        // Backend is up but we're not signed in — go to login
        window.location.replace("login.html");
        return new Promise(() => {}); // halt page scripts during redirect
      }
      // Network error → static preview without a backend; pages fall back
      // to their built-in demo data.
      DCS.session = null;
      return null;
    }

    if (isPatient() && DENTIST_ONLY_PAGES.includes(PAGE)) {
      window.location.replace(`patient-details.html?id=${encodeURIComponent(DCS.session.patientId)}`);
      return new Promise(() => {});
    }

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", applySession);
    } else {
      applySession();
    }
    return DCS.session;
  })();

  DCS.isPatient = isPatient;

  /* Real sign-out (app-shell.js calls DCS.logout if present) */
  DCS.logout = async function () {
    try { await api.post("/logout"); } catch (e) { /* preview mode */ }
    window.location.href = "login.html";
  };
})();
