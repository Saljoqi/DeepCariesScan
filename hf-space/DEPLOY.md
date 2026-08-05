\# Deploying DeepCariesScan to Hugging Face Spaces



\## 1. Create the Space

Go To Hugging Face.

huggingface.co/spaces -> New Space

\- SDK: Gradio

\- Template: Blank

\- Hardware: ZeroGPU (Free)



\## 2. Push these files



git lfs install

git clone https://huggingface.co/spaces/YOUR\_USERNAME/YOUR\_SPACE\_NAME

cd YOUR\_SPACE\_NAME



Copy everything from this folder into the cloned folder, then:



git lfs track "\*.pt"

git lfs track "\*.jpg"

git add .gitattributes

git commit -m "Track binaries with LFS"

git add .

git commit -m "Deploy DeepCariesScan"

git push



Password = your HF write token (huggingface.co/settings/tokens)



\## IMPORTANT

Do NOT change requirements.txt. HF Spaces forces gradio 4.44.0,

and the pinned fastapi / starlette / pydantic / gradio\_client /

huggingface\_hub versions are the only combination that works with it.

Changing any of them breaks the build.

