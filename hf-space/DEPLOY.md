# Deploying DeepCariesScan to Hugging Face Spaces

Everything needed is in the **`hf-space/`** folder of this repository.
Follow these in order. Expect 20–30 minutes including the build.

---

## Before you start — check Gradio is available to you

Hugging Face now restricts Gradio Spaces on free accounts.
**Check this first**, because if it is blocked, none of the steps below will work.

1. Go to https://huggingface.co/spaces
2. Click **New Space**
3. Look at the **Select the Space SDK** row

If **Gradio** shows a padlock and "Paid", stop here — see
*If Gradio is locked* at the bottom of this file.

If Gradio is selectable, carry on.

---

## Step 0 — Install the tools

You need Git, Git LFS and Python.

```powershell
git --version
git lfs --version
python --version
```

If `git lfs` is missing, install from https://git-lfs.com then run:

```powershell
git lfs install
```

**This must happen before you clone anything.** If you clone first, the model
file arrives as a 130-byte text stub instead of the real 20 MB file, and the
Space fails with a confusing error later.

If you have never used Git on this machine, set your identity now or the first
commit will be rejected:

```powershell
git config --global user.email "your-email@example.com"
git config --global user.name "YourName"
```

---

## Step 1 — Get the project files

Pick any folder you like. This guide uses `Desktop`.

```powershell
cd C:\Users\YOURNAME\Desktop
git lfs install
git clone https://github.com/Saljoqi/DeepCariesScan.git
```

You now have:

```
C:\Users\YOURNAME\Desktop\DeepCariesScan\
    hf-space\              <-- everything you need is in here
    deepcariesscan-main\   <-- the full-stack web app, not needed for this
```

### Verify the model file is real

```powershell
cd C:\Users\YOURNAME\Desktop\DeepCariesScan\hf-space
dir
```

`best.pt` must be roughly **20,000,000 bytes**.

If it shows ~130 bytes, Git LFS was not active when you cloned. Fix it:

```powershell
git lfs install
git lfs pull
```

You should see these six items:

| Item | What it is |
|---|---|
| `app.py` | the Gradio application |
| `requirements.txt` | pinned dependency versions — do not edit |
| `README.md` | contains the YAML header the Space needs to start |
| `best.pt` | trained YOLO26s weights, ~20 MB |
| `.gitattributes` | Git LFS rules |
| `examples\` | sample radiographs |

---

## Step 2 — Create the Space

On https://huggingface.co/spaces click **New Space**:

- **Space name:** `DeepCariesScan`
- **License:** MIT
- **SDK:** **Gradio**
- **Template:** **Blank**
- **Hardware:** **ZeroGPU (Free)**
- **Visibility:** Public

Click **Create Space**. You will land on a page saying "No application file" —
that is expected, you have not pushed anything yet.

---

## Step 3 — Get a write token

1. Go to https://huggingface.co/settings/tokens
2. **Create new token**
3. Type: **Write**
4. Copy it somewhere — you cannot view it again

This token is what you type when Git asks for a **password**.
Your account password will not work.

---

## Step 4 — Clone the empty Space

Go back up out of the project folder first:

```powershell
cd C:\Users\YOURNAME\Desktop
git clone https://huggingface.co/spaces/YOUR_HF_USERNAME/DeepCariesScan MySpace
cd MySpace
```

Replace `YOUR_HF_USERNAME` with your actual Hugging Face username.
`MySpace` is just a local folder name, so it does not clash with the
GitHub clone sitting next to it.

---

## Step 5 — Copy the files across

```powershell
Copy-Item -Path "C:\Users\YOURNAME\Desktop\DeepCariesScan\hf-space\*" -Destination "." -Recurse -Force
```

Check they arrived:

```powershell
dir
```

You should see `app.py`, `requirements.txt`, `README.md`, `best.pt`,
`.gitattributes` and `examples`.

---

## Step 6 — Push

Track the binaries **before** adding everything else, or Hugging Face will
reject the push:

```powershell
git lfs track "*.pt"
git lfs track "*.jpg"
git add .gitattributes
git commit -m "Track binaries with LFS"
```

Then the rest:

```powershell
git add .
git commit -m "Deploy DeepCariesScan"
git push
```

When prompted:
- **Username:** your Hugging Face username
- **Password:** the **write token** from Step 3

A successful push shows a line like:

```
Uploading LFS objects: 100% (16/16), 24 MB
```

If that line does not appear, the binaries did not go through LFS.

---

## Step 7 — Watch the build

Open `https://huggingface.co/spaces/YOUR_HF_USERNAME/DeepCariesScan`
and click the **Logs** tab.

First build takes 4–8 minutes. You are waiting for the badge at the top to
change from **Building** to **Running**.

Then upload a radiograph and confirm you get boxes.

---

## Do not edit requirements.txt

Hugging Face pins `gradio==4.44.0`, which is from 2024, while the base image
ships current versions of everything else. The pinned versions of
`fastapi`, `starlette`, `pydantic`, `gradio_client` and `huggingface_hub`
are the only combination that works with it.

Changing any one of them reintroduces a chain of import and template errors
that take hours to work back through. If you need an extra package, add it
on a new line **without a version constraint** and leave the existing pins
exactly as they are.

---

## Troubleshooting

| What you see | Cause and fix |
|---|---|
| `Author identity unknown` | Run the two `git config --global` commands in Step 0 |
| `nothing to commit, working tree clean` | Files were not copied — redo Step 5 |
| `push was rejected because it contains binary files` | LFS tracking missing — redo Step 6 in order |
| `Configuration error: Missing configuration in README` | `README.md` was not copied, or its YAML header at the top was edited |
| `colorFrom must be one of...` | A colour in the README header is not on HF's allowed list |
| Build error, dependency conflict | `requirements.txt` was edited — restore the original |
| Runtime error mentioning `HfFolder` or `TemplateResponse` | Same cause — restore the original `requirements.txt` |
| Space runs but detects nothing | Check `best.pt` is ~20 MB in the Space's Files tab, not a stub |
| Push asks for a password repeatedly | You are using your account password; use a **write token** |

---

## If Gradio is locked behind PRO

Free accounts are limited, though accounts in good standing can still host a
couple of Gradio Spaces on ZeroGPU. If the SDK is unavailable to you:

1. **Ask to be added as a collaborator** on the existing Space at
   `huggingface.co/spaces/saljoqi/DeepCariesScan` — Settings → add your
   username. Free, works immediately, but the URL stays under that account.

2. **PRO for one month, $9** — subscribe, open the existing Space, use
   **⋮ → Duplicate this Space**, then cancel. This gives you the same demo
   under your own username in about five minutes, with the working
   dependency pins already in place.

---

## Known limitation worth knowing

Enamel-only lesions (`e`) were the smallest class in the training data and the
model detects them least reliably. If an early lesion goes unmarked in the
demo, that is a class-distribution limitation rather than a deployment fault.
