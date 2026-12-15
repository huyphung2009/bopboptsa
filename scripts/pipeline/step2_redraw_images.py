#!/usr/bin/env python3
"""Classify extracted images and safely redraw simple charts from structured data."""
from __future__ import annotations
import base64, json, os, shutil, subprocess, sys, tempfile
from pathlib import Path
from dotenv import load_dotenv
from openai import OpenAI

HERE=Path(__file__).resolve().parent; ROOT=HERE.parent.parent; load_dotenv(HERE/".env")


def redraw(spec, destination):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    fig, ax = plt.subplots(figsize=(8,5), dpi=180)
    ax.set_facecolor("white"); fig.patch.set_facecolor("white")
    kind=spec.get("kind", "line")
    for series in spec.get("series", []):
        xs=series.get("x", []); ys=series.get("y", [])
        if len(xs)!=len(ys) or len(xs)>1000: raise ValueError("Invalid chart series")
        if kind=="bar": ax.bar(xs,ys,label=series.get("label"))
        elif kind=="scatter": ax.scatter(xs,ys,label=series.get("label"))
        else: ax.plot(xs,ys,marker="o",label=series.get("label"))
    ax.set(title=str(spec.get("title", ""))[:200], xlabel=str(spec.get("xlabel", ""))[:100], ylabel=str(spec.get("ylabel", ""))[:100]); ax.grid(True,alpha=.25)
    if any(s.get("label") for s in spec.get("series", [])): ax.legend()
    fig.tight_layout(); fig.savefig(destination, facecolor="white"); plt.close(fig)


def main():
    key=os.getenv("VISION_API_KEY", "").strip(); base=os.getenv("VISION_BASE_URL", os.getenv("DEEPSEEK_BASE_URL", "")).strip()
    if not key or not base: print("VISION_API_KEY and VISION_BASE_URL (or DEEPSEEK_BASE_URL) are required",file=sys.stderr); return 2
    client=OpenAI(api_key=key,base_url=base)
    image_dir=Path(os.getenv("PUBLIC_IMG_DIR", str(ROOT/"public"/"images"/"exams"))); out=Path(os.getenv("OUTPUT_JSON_DIR",str(ROOT/"data"/"output")))
    for path in sorted(out.glob("*.json")):
        try: exam=json.loads(path.read_text(encoding="utf-8"))
        except (OSError,json.JSONDecodeError): continue
        by_id={str(q.get("question_id")):q for sec in exam.get("sections",[]) for q in sec.get("questions",[])}
        for image in sorted(image_dir.glob("*.png")):
            qid=image.stem.split("_")[0]
            if qid not in by_id or image.stem.endswith("_redrawn"): continue
            q=by_id[qid]; data=base64.b64encode(image.read_bytes()).decode()
            prompt="Classify image as CLEAN, CHART_WATERMARKED, or COMPLEX_ILLUSTRATION. Return JSON {classification, chart:{kind,title,xlabel,ylabel,series:[{label,x:[numbers],y:[numbers]}]} or null}. Extract data only when legible; do not invent. Context: "+str(q.get("content",""))[:2000]
            resp=client.chat.completions.create(model=os.getenv("VISION_MODEL","deepseek-v4.1-flash-1017"),response_format={"type":"json_object"},messages=[{"role":"user","content":[{"type":"text","text":prompt},{"type":"image_url","image_url":{"url":"data:image/png;base64,"+data}}]}])
            result=json.loads(resp.choices[0].message.content); classification=result.get("classification")
            q.setdefault("images",[])
            if classification=="CLEAN":
                dest=image_dir/image.name
                if image.resolve()!=dest.resolve(): shutil.copy2(image,dest)
                q["needs_manual_check"]=False
            elif classification=="CHART_WATERMARKED" and isinstance(result.get("chart"),dict):
                dest=image.with_name(image.stem+"_redrawn.png"); ok=False
                for _ in range(2):
                    try:
                        with tempfile.TemporaryDirectory() as td:
                            script=Path(td)/"draw.py"; script.write_text("import json,sys; sys.path.insert(0,"+repr(str(HERE))+ "); from step2_redraw_images import redraw; redraw(json.load(open(sys.argv[1])),sys.argv[2])",encoding="utf-8")
                            spec=Path(td)/"spec.json"; spec.write_text(json.dumps(result["chart"]),encoding="utf-8")
                            subprocess.run([sys.executable,"-I",str(script),str(spec),str(dest)],check=True,timeout=30,cwd=str(HERE))
                        ok=dest.is_file();
                        if ok: break
                    except (subprocess.SubprocessError,OSError,ValueError): pass
                if ok:
                    q["images"]=[dest.name if x==image.name else x for x in q["images"]]; q["is_redrawn"]=True; q["needs_manual_check"]=False
                else: q["needs_manual_check"]=True
            else: q["needs_manual_check"]=True
        path.write_text(json.dumps(exam,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    return 0
if __name__=="__main__": raise SystemExit(main())
