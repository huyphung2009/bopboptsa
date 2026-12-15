#!/usr/bin/env python3
"""Solve unanswered questions in parallel while preserving official answer keys."""
from __future__ import annotations
import json, os, re, time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from dotenv import load_dotenv
from openai import OpenAI
HERE=Path(__file__).resolve().parent; ROOT=HERE.parent.parent; load_dotenv(HERE/".env")
BADGE="Đáp án & lời giải do AI biên soạn"


def parse_json(text):
    text=re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip(), flags=re.I)
    try: return json.loads(text)
    except json.JSONDecodeError:
        a,b=text.find("{"),text.rfind("}")
        if a>=0 and b>a: return json.loads(text[a:b+1])
        raise


def solve(client, question, passage):
    prompt={"question":question,"passage":passage,"instruction":"Suy luận nội bộ từng bước rồi trả lời JSON duy nhất: {correct_answer, explanation, key_conflict}. Với câu có answer_key, key đó là đáp án bắt buộc; hãy kiểm tra độc lập, giải thích vì sao đáp án key đúng và báo key_conflict true nếu tính ra khác. Chỉ nội dung lời giải được xuất, không in chain of thought dài."}
    error=None
    for attempt in range(3):
        try:
            response=client.chat.completions.create(model="deepseek-v4.1-flash-1017",response_format={"type":"json_object"},messages=[{"role":"user","content":json.dumps(prompt,ensure_ascii=False)}])
            return parse_json(response.choices[0].message.content)
        except Exception as exc:
            error=exc
            if attempt<2: time.sleep(2**attempt)
    raise RuntimeError(f"Could not obtain valid JSON after 3 attempts: {error}")


def main():
    base=os.getenv("DEEPSEEK_BASE_URL","").strip(); key=os.getenv("DEEPSEEK_API_KEY","").strip()
    if not base or not key: print("Set DEEPSEEK_BASE_URL and DEEPSEEK_API_KEY",flush=True); return 2
    client=OpenAI(base_url=base,api_key=key); out=Path(os.getenv("OUTPUT_JSON_DIR",str(ROOT/"data"/"output")))
    for path in sorted(out.glob("*.json")):
        exam=json.loads(path.read_text(encoding="utf-8")); keymap=exam.get("answer_key",{})
        for sec in exam.get("sections",[]):
            passage_map={p.get("passage_id"):p for p in sec.get("passages",[])}
            questions=sec.get("questions",[])
            def job(q):
                qid=str(q.get("question_id", "")); raw_key=q.pop("_official_key", keymap.get(qid, keymap.get(str(q.get("question_number", "")))))
                result=solve(client,q,passage_map.get(q.get("passage_id")))
                if raw_key is not None:
                    conflict=result.get("correct_answer") != raw_key
                    q["correct_answer"]=raw_key; q["answer_meta"]={"source":"official_key","is_ai_answer":False,"badge_label":None,"key_conflict":bool(conflict)}
                else:
                    if "correct_answer" in result: q["correct_answer"]=result["correct_answer"]
                    q["answer_meta"]={"source":"ai_generated","is_ai_answer":True,"badge_label":BADGE,"key_conflict":False}
                q["explanation"]=str(result.get("explanation", q.get("explanation", "")))
                return q
            for start in range(0,len(questions),10):
                batch=questions[start:start+10]
                with ThreadPoolExecutor(max_workers=5) as pool:
                    futures={pool.submit(job,q):q for q in batch}
                    for future in as_completed(futures): future.result()
                path.write_text(json.dumps(exam,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
                print(f"{path.name}: checkpoint {min(start+10,len(questions))}/{len(questions)}",flush=True)
    return 0
if __name__=="__main__": raise SystemExit(main())
