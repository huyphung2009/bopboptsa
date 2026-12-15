---
name: harness2
description: >-
  Recursive Agent Harnessing framework (by Google Research) for optimizing agent harness components
  (system prompt, guardrails, memory, tool guidance, subagents, skills, scripts, plugins).
  Use when analyzing, benchmarking, or running task-level and harnessing-level recursive agent harness optimization.
---

# Harness² (Recursive Agent Harnessing)

Harness² is a plug-and-play framework developed by Google Research for **recursive agent harnessing**.
It optimizes the harness system around LLM models across 8 editable components:
- **System prompt**, **Guardrails**, **Memory**, **Skills** (Context construction)
- **Tool guidance**, **Scripts** (Tool interface)
- **Subagents** (Orchestration)
- **Plugins** (Middleware)

---

## Installation Path & Virtual Environment

- **Repository Root**: `C:\Users\HTPC\.gemini\harnesses\harness2`
- **Virtual Environment**: `C:\Users\HTPC\.gemini\harnesses\harness2\.venv`
- **Executables**:
  - `C:\Users\HTPC\.gemini\harnesses\harness2\.venv\Scripts\harness2.exe`
  - `C:\Users\HTPC\.gemini\harnesses\harness2\.venv\Scripts\harness2-demo.exe`
  - `C:\Users\HTPC\.gemini\harnesses\harness2\.venv\Scripts\harness2-setup.exe`
  - `C:\Users\HTPC\.gemini\harnesses\harness2\.venv\Scripts\harness2-check.exe`
  - `C:\Users\HTPC\.gemini\harnesses\harness2\.venv\Scripts\harness2-judge.exe`
  - `C:\Users\HTPC\.gemini\harnesses\harness2\.venv\Scripts\harness2-report.exe`
  - `C:\Users\HTPC\.gemini\harnesses\harness2\.venv\Scripts\harness2-bridge.exe`

---

## How to Run Harness² Commands

### 1. Run Local Demo (Deterministic, no API key required)
```powershell
C:\Users\HTPC\.gemini\harnesses\harness2\.venv\Scripts\harness2-demo.exe --output C:\Users\HTPC\.gemini\harnesses\harness2\runs\demo --k 2
```

### 2. Preview Benchmark Task Selection (Dry-run)
```powershell
C:\Users\HTPC\.gemini\harnesses\harness2\.venv\Scripts\harness2.exe --bench jb --k 1 --mode parallel --max-tasks 1 --dry-run
```

### 3. Setup Benchmarks & Verification
- JobBench: `C:\Users\HTPC\.gemini\harnesses\harness2\.venv\Scripts\harness2-setup.exe jb`
- LAB: `C:\Users\HTPC\.gemini\harnesses\harness2\.venv\Scripts\harness2-setup.exe lab`
- Check benchmark readiness: `C:\Users\HTPC\.gemini\harnesses\harness2\.venv\Scripts\harness2-check.exe --bench lab`

---

## Required Environment Variables (.env)

When running live model benchmarks, configure `.env` inside `C:\Users\HTPC\.gemini\harnesses\harness2\.env`:
- `VERTEX_PROJECT_ID` (or `GEMINI_API_KEY`)
- `VERTEX_LOCATION`
- Model credentials & Google Cloud CLI authentication (`gcloud auth application-default login`) if using Vertex AI.
