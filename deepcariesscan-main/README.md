# DeepCariesScan

AI-assisted dental caries detection for periapical X-rays — Flask backend +
vanilla HTML/CSS/JS frontend (no build step).

## Quick start

```bash
cd backend
pip install -r requirements.txt
python app.py
```

Then open **http://localhost:5000** — you'll land on the login page. The
SQLite database (`backend/deepcaries.db`) is created and seeded with demo
data automatically on first run. Delete the file to reset to a fresh state.

## Demo accounts

| Role    | Email                     | Password        | Access |
|---------|---------------------------|-----------------|--------|
| Dentist | demo.dentist@kcd.edu.pk   | DemoAccess123   | Full — create / edit / delete patients & scan reports, run analysis, dashboard, settings |
| Patient | ahmad.raza@email.com      | PatientView123  | View-only — their own record & reports, plus PDF report download |

The "Use demo account" button on the login page fills the dentist
credentials.

## Roles & permissions

Enforced server-side on every endpoint (the UI additionally hides controls
that a role can't use):

- **Dentist** — full CRUD on patients (`POST/PUT/DELETE /api/patients…`)
  and on scan reports (`POST/PUT/DELETE …/scans…`), analysis, dashboard,
  clinic settings.
- **Patient** — `GET` access restricted to their own patient record and
  scan reports, plus `GET /api/scans/<id>/report.pdf` to download reports.
  Every write attempt returns **403**.

## API overview

| Method | Endpoint | Who | Purpose |
|--------|----------|-----|---------|
| POST | /login, /logout | — | Session auth (role-aware redirect) |
| GET  | /api/me | any | Current session/user |
| GET  | /api/patients | any* | List (patients see only themselves) |
| POST | /api/patients | dentist | Create patient |
| GET/PUT/DELETE | /api/patients/:id | */dentist/dentist | Read / update / delete |
| POST | /api/patients/:id/scans | dentist | Save an analysis as a report |
| GET/PUT/DELETE | /api/scans/:id | */dentist/dentist | Read / update / delete report |
| GET  | /api/scans/:id/report.pdf | any* | Download PDF report |
| POST | /api/analyze | dentist | Run inference on an uploaded X-ray |
| GET  | /api/dashboard/summary | dentist | Live dashboard stats |
| GET/PUT | /api/settings | any | Account / AI / clinic settings |
| POST | /api/account/password | any | Change password |
| GET  | /api/account/export | any | JSON data export |
| DELETE | /api/account | any | Delete own account |

\* patients only for their own record/reports.

## Plugging in a real detection model

Drop your trained YOLO weights at **`backend/weights/best.pt`**, run
`pip install ultralytics`, and restart the server — `backend/inference.py`
detects the file on startup and switches from simulated findings to the real
model automatically. Class-to-severity mapping and the confidence threshold
are configured at the top of `inference.py` (defaults cover the six classes:
caries, healthy, restoration, periapical lesion, crown, root canal).

## Notes

- Only **periapical** X-rays are supported; the X-ray type is fixed
  throughout the app and API.
- The frontend degrades gracefully: opened as static files without the
  backend, pages fall back to built-in demo data so the UI remains
  previewable.
- Set `DCS_SECRET_KEY` in the environment for production; `DCS_DEBUG=1`
  enables Flask debug mode.
