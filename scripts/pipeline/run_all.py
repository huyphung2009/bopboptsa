#!/usr/bin/env python3
"""Install pipeline requirements when needed and run the four stages in order."""
from __future__ import annotations
import importlib.util, subprocess, sys
from pathlib import Path
HERE=Path(__file__).resolve().parent
REQUIRED={"requests":"requests","dotenv":"python-dotenv","matplotlib":"matplotlib","PIL":"pillow","openai":"openai","fitz":"pymupdf"}

def main():
    missing=[package for module,package in REQUIRED.items() if importlib.util.find_spec(module) is None]
    if missing:
        subprocess.run([sys.executable,"-m","pip","install","-r",str(HERE/"requirements.txt")],check=True)
    for script in ("step1_extract.py","step2_redraw_images.py","step3_solve.py","step4_validate.py"):
        print(f"\n=== {script} ===",flush=True)
        subprocess.run([sys.executable,str(HERE/script)],check=True,cwd=str(HERE.parent.parent))
    return 0
if __name__=="__main__": raise SystemExit(main())
