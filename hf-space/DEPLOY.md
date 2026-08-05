# Deployment Steps — HF Spaces

## 1. Create the Space

Go to https://huggingface.co/spaces → New Space  
- Name: `DeepCariesScan`  
- SDK: **Gradio**  
- Visibility: Public  
- Hardware: **CPU Basic** (free)

## 2. Upload model weights

Option A — Directly in the Space repo (easiest, ≤10 GB):
```
# In the Space's Files tab → Upload file → best.pt
```

Option B — Host on HF Model Hub (cleaner):
```bash
pip install huggingface_hub
huggingface-cli login
huggingface-cli upload YOUR_USERNAME/DeepCariesScan-weights best.pt
```
Then set env var in Space Settings → Variables:
```
MODEL_PATH = hf_hub_download("YOUR_USERNAME/DeepCariesScan-weights", "best.pt")
```
Or just hardcode the path in app.py line 11.

## 3. Push files via Git

```bash
git clone https://huggingface.co/spaces/YOUR_USERNAME/DeepCariesScan
cd DeepCariesScan

# Copy these files into the cloned folder:
# app.py, requirements.txt, README.md, best.pt

git add .
git commit -m "Initial deployment — YOLO26s DeepCariesScan"
git push
```

The Space builds automatically (~3–5 min first build).

## 4. Optional — Add example images

Create an `examples/` folder and drop 2–3 sample X-rays in it.  
Then uncomment the EXAMPLES list in app.py.

## 5. Verify

- Go to your Space URL: `https://huggingface.co/spaces/YOUR_USERNAME/DeepCariesScan`
- Upload a periapical X-ray
- Should show annotated output + detection report

## File structure in the Space repo

```
DeepCariesScan/
├── app.py
├── requirements.txt
├── README.md          ← contains the YAML header (HF reads this)
├── best.pt            ← your trained YOLO26s weights
└── examples/          ← optional sample X-rays
    ├── sample1.jpg
    └── sample2.jpg
```

## Troubleshooting

| Issue | Fix |
|-------|-----|
| `ModuleNotFoundError: ultralytics` | Check requirements.txt is committed |
| `best.pt not found` | Verify file is in root of Space repo |
| OOM on CPU | Reduce `IMG_SIZE` to 480 in app.py line 14 |
| Slow first inference | Normal — model loads on first request (~15s) |
