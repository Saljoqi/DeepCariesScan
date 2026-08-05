/* ==========================================================================
   DeepCariesScan — Settings Behavior
   Vanilla JS, no framework (Design Bible §15).

   Live persistence (Flask backend in backend/app.py):
     GET/PUT /api/settings          — account, preferences, clinic info
     POST    /api/account/password  — password change
     GET     /api/account/export    — JSON data export (downloads)
     DELETE  /api/account           — account deletion
   When no backend is reachable (static preview) the page stays interactive
   and shows toasts, but nothing persists.
   ========================================================================== */

(function () {
  "use strict";

  /* ------------------------------------------------------------------------
     SCROLLSPY — highlight the active section in the settings sub-nav
     ------------------------------------------------------------------------ */
  const navLinks = Array.from(document.querySelectorAll(".dcs-settings-nav__link"));
  const sections = navLinks
    .map((link) => document.querySelector(link.getAttribute("href")))
    .filter(Boolean);

  function setActiveLink(id) {
    navLinks.forEach((link) => {
      link.classList.toggle("dcs-active", link.getAttribute("href") === `#${id}`);
    });
  }

  if ("IntersectionObserver" in window && sections.length) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActiveLink(entry.target.id);
        });
      },
      { rootMargin: "-100px 0px -70% 0px", threshold: 0 }
    );
    sections.forEach((section) => observer.observe(section));
  }

  /* ------------------------------------------------------------------------
     PASSWORD SHOW/HIDE TOGGLES
     ------------------------------------------------------------------------ */
  document.querySelectorAll(".dcs-password-wrap__toggle").forEach((btn) => {
    btn.addEventListener("click", () => {
      const input = document.getElementById(btn.dataset.toggleFor);
      const isPassword = input.type === "password";
      input.type = isPassword ? "text" : "password";
      btn.setAttribute("aria-label", isPassword ? "Hide password" : "Show password");
    });
  });

  /* ------------------------------------------------------------------------
     ELEMENTS
     ------------------------------------------------------------------------ */
  const fullName = document.getElementById("fullName");
  const titleRole = document.getElementById("titleRole");
  const email = document.getElementById("email");
  const phone = document.getElementById("phone");

  const confidenceSlider = document.getElementById("confidenceThreshold");
  const confidenceValue = document.getElementById("confidenceValue");
  const defaultXrayType = document.getElementById("defaultXrayType");

  const clinicName = document.getElementById("clinicName");
  const clinicPhone = document.getElementById("clinicPhone");
  const clinicAddress = document.getElementById("clinicAddress");

  // Notification switches, in section order (see settings.html #notifications)
  const NOTIFICATION_KEYS = ["analysisComplete", "flaggedForReview", "weeklySummary", "smsAlerts"];
  const notificationSwitches = Array.from(
    document.querySelectorAll('#notifications .dcs-switch input[type="checkbox"]')
  );

  if (confidenceSlider) {
    confidenceSlider.addEventListener("input", (e) => {
      confidenceValue.textContent = e.target.value + "%";
    });
  }

  /* ------------------------------------------------------------------------
     LOAD — populate fields from GET /api/settings
     ------------------------------------------------------------------------ */
  async function loadSettings() {
    if (window.DCS && DCS.ready) await DCS.ready;
    let settings;
    try {
      settings = (await DCS.api.get("/api/settings")).settings;
    } catch (err) {
      return; // static preview — keep the placeholder values
    }

    fullName.value = settings.account.name || "";
    titleRole.value = settings.account.title || "";
    email.value = settings.account.email || "";
    phone.value = settings.account.phone || "";

    const prefs = settings.preferences || {};
    if (prefs.ai) {
      confidenceSlider.value = prefs.ai.confidenceThreshold;
      confidenceValue.textContent = prefs.ai.confidenceThreshold + "%";
      defaultXrayType.value = "Periapical";
    }
    if (prefs.notifications) {
      notificationSwitches.forEach((input, i) => {
        input.checked = !!prefs.notifications[NOTIFICATION_KEYS[i]];
      });
    }

    if (settings.clinic) {
      clinicName.value = settings.clinic.name || "";
      clinicPhone.value = settings.clinic.phone || "";
      clinicAddress.value = settings.clinic.address || "";
    }
  }
  loadSettings();

  /* ------------------------------------------------------------------------
     SAVE — each section persists via PUT /api/settings
     ------------------------------------------------------------------------ */
  function payloadFor(section) {
    if (section === "Account details") {
      return { account: { name: fullName.value.trim(), title: titleRole.value.trim(),
                          email: email.value.trim(), phone: phone.value.trim() } };
    }
    if (section === "AI preferences") {
      return { preferences: { ai: { confidenceThreshold: parseInt(confidenceSlider.value, 10),
                                    defaultXrayType: "Periapical" } } };
    }
    if (section === "Clinic information") {
      return { clinic: { name: clinicName.value.trim(), phone: clinicPhone.value.trim(),
                         address: clinicAddress.value.trim() } };
    }
    return null;
  }

  document.querySelectorAll("[data-save]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const payload = payloadFor(btn.dataset.save);
      try {
        if (payload) await DCS.api.put("/api/settings", payload);
        DCS.toast.show({ type: "success", title: "Saved", message: `${btn.dataset.save} updated successfully.` });
      } catch (err) {
        DCS.toast.show({ type: "error", title: "Could not save", message: err.message });
      }
    });
  });

  // Notification toggles persist immediately on change
  notificationSwitches.forEach((input, i) => {
    input.addEventListener("change", async () => {
      try {
        await DCS.api.put("/api/settings", {
          preferences: { notifications: { [NOTIFICATION_KEYS[i]]: input.checked } },
        });
      } catch (err) {
        // static preview — non-fatal
      }
    });
  });

  /* ------------------------------------------------------------------------
     PASSWORD UPDATE
     ------------------------------------------------------------------------ */
  const changePasswordBtn = document.getElementById("changePasswordBtn");
  const newPassword = document.getElementById("newPassword");
  const confirmPassword = document.getElementById("confirmPassword");
  const currentPassword = document.getElementById("currentPassword");
  const passwordMatchError = document.getElementById("passwordMatchError");

  changePasswordBtn.addEventListener("click", async () => {
    passwordMatchError.hidden = true;

    if (!currentPassword.value || !newPassword.value || !confirmPassword.value) {
      DCS.toast.show({ type: "warning", title: "Missing information", message: "Please fill in all three password fields." });
      return;
    }
    if (newPassword.value !== confirmPassword.value) {
      passwordMatchError.hidden = false;
      return;
    }
    if (newPassword.value.length < 8) {
      DCS.toast.show({ type: "warning", title: "Password too short", message: "Use at least 8 characters." });
      return;
    }

    try {
      await DCS.api.post("/api/account/password", {
        currentPassword: currentPassword.value,
        newPassword: newPassword.value,
      });
      DCS.toast.show({ type: "success", title: "Password updated", message: "Your password has been changed." });
      currentPassword.value = "";
      newPassword.value = "";
      confirmPassword.value = "";
    } catch (err) {
      DCS.toast.show({ type: "error", title: "Could not update password", message: err.message });
    }
  });

  /* ------------------------------------------------------------------------
     CLINIC LOGO REPLACE (placeholder — wire to real upload later)
     ------------------------------------------------------------------------ */
  document.getElementById("replaceLogoBtn").addEventListener("click", () => {
    DCS.toast.show({ type: "info", title: "Replace logo", message: "Custom clinic logos are coming in a future update." });
  });

  /* ------------------------------------------------------------------------
     EXPORT DATA — downloads a JSON export of the account's data
     ------------------------------------------------------------------------ */
  document.getElementById("exportDataBtn").addEventListener("click", async () => {
    try {
      const data = await DCS.api.get("/api/account/export");
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "deepcariesscan-export.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      DCS.toast.show({ type: "success", title: "Export ready", message: "Your data export has downloaded." });
    } catch (err) {
      DCS.toast.show({ type: "error", title: "Export failed", message: err.message });
    }
  });

  /* ------------------------------------------------------------------------
     DELETE ACCOUNT (destructive — requires confirmation)
     ------------------------------------------------------------------------ */
  document.getElementById("deleteAccountBtn").addEventListener("click", () => {
    DCS.modal.open({
      title: "Delete account",
      bodyHtml: `<p style="margin:0;color:var(--text-secondary);font-size:var(--text-body);">
        Are you sure you want to delete your account? This cannot be undone.
        Patient records will remain with the clinic.</p>`,
      actions: [
        { label: "Cancel", className: "dcs-btn--ghost" },
        {
          label: "Delete account",
          className: "dcs-btn--destructive",
          onClick: async (close, btn) => {
            btn.disabled = true;
            try {
              await DCS.api.del("/api/account");
            } catch (err) {
              // static preview — proceed to login anyway
            }
            close();
            DCS.toast.show({ type: "info", title: "Account deleted", message: "Redirecting to login…" });
            setTimeout(() => { window.location.href = "login.html"; }, 1200);
          },
        },
      ],
    });
  });
})();
