# AutoCEO AI

[Open Tender Desk](https://autoceo-ai.sunnylotus256.chatgpt.site/tenders) · [Browser edition and tests](browser/README.md) · [Sales dashboard](https://autoceo-ai.sunnylotus256.chatgpt.site/)

The tender workflow runs in the browser edition. The Python setup below runs the local sales planner.

A local sales planning workspace for bulk suppliers. Turn a buyer list and a monthly target into a margin-checked allocation, inspect the decisions and review outreach drafts. The included example uses **fictional buyers** and illustrative biomass prices in Indian rupees.

## Run on macOS or Linux

Install [Python 3.12](https://www.python.org/downloads/) and download this repository using **Code → Download ZIP**. Extract it. In Terminal type `cd ` (including the space), drag the extracted folder into Terminal and press Return. Then run

```sh
sh run.sh
```

Open [the dashboard](http://127.0.0.1:8000) when the server is ready. Stop with Control+C. The first installation needs internet access. Once installed, launch offline with `.venv/bin/python -m uvicorn app:app`.

On Windows with Python 3.12 installed, open PowerShell in the extracted folder and run

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app:app
```

## First five minutes

1. **Overview** opens a demo on first use. A 2,000 tonne monthly target, ₹6,500/t supply cost, ₹3/t/km freight and ₹1,500/t margin floor produce 5 allocations and ₹40,54,840 gross contribution. These are sample calculations.
2. Choose **New plan**. Try “Prefer nearby buyers” or “Spread orders evenly”. Enter numeric constraints in the form. The goal text selects a priority and cannot override these fields.
3. Try a 5,000 t target. Only 2,530 t meet the floor. Inspect minimum renegotiated prices, freight caps and residual demand. None of those potential orders are counted.
4. Open **Agent activity** to compare strategies. **Drafts** lets you copy proposal templates and record approval. No emails, orders or trades are sent.
5. **History** reopens saved plans. **Export report** downloads a JSON snapshot including inputs, decisions, buyer data and drafts.

## Your data

Use **New plan → Buyer list → Upload CSV** with [sample.csv](sample.csv) as the template. Keep your actual file outside the project. Use UTF-8, the exact header order and one row per unique buyer. Up to 200 rows, 150 KB. Use whole numbers without commas or currency symbols.

| Field | Meaning |
| --- | --- |
| buyer, city, sector | Plain text. Names must be unique ignoring case. |
| demand | Maximum tonnes per month at the offered price |
| price | Delivered sale price in INR per tonne |
| distance | One-way route kilometres used for the freight estimate |

Use a single product and dispatch origin per run. Demand is a planning ceiling, not a confirmed order. The app does not discover buyers online or verify quotes.

## What the AI does

**Offline ML** uses a TF-IDF and multinomial Naive Bayes classifier trained on nine short labelled phrases in [engine.py](engine.py). It routes English priorities to profit, nearby or spread. Unknown vocabulary defaults to profit. Negation, complex instructions and mixed objectives can be misclassified. Check the displayed strategy. The controller compares alternatives when a non-profit priority is chosen or the first allocation puts over half the volume with one buyer.

**Local Ollama** is optional. Install [Ollama](https://ollama.com/), start it and run `ollama pull qwen2.5:3b`. Choose Local Ollama in New plan. To change the installed model set AUTOCEO_MODEL before launching. Use a local model supporting [structured outputs](https://docs.ollama.com/capabilities/structured-outputs).

The model receives the objective, target, allowed tools and aggregate observations at the loopback chat endpoint. It can request a new allocation, examine the result and select any evaluated plan. There are at most three evaluations and one final selection. Each request times out after 45 seconds. Invalid responses or connection failures trigger offline routing and a visible log entry. Keep sensitive details out of the objective. No API key is required.

### Decision process

- Research validates uploaded rows. Logistics computes freight as distance × rate. Finance removes rows where price − supply cost − freight is below the floor.
- Sales assigns whole tonnes up to demand. Profit sorts by decreasing contribution per tonne. Nearby sorts by ascending distance. Spread fills low-demand buyers first, then divides remaining volume across the rest.
- Procurement checks rejected buyers in order of smallest margin deficit when demand is insufficient. It calculates the price increase or freight reduction required for each. These are hypothetical alternatives.
- Outreach uses templates populated with the chosen quantities and prices. Approval is a local status change only. The model has no access to message sending, arbitrary code execution or financial overrides.

Gross contribution excludes taxes, overhead, credit losses, loading, return trips and other costs unless folded into the inputs. There are no truck-size or multi-product constraints. Validate assumptions before making commitments.

## Architecture and testing

[app.py](app.py) serves a dependency-free browser UI and a FastAPI JSON API backed by SQLite. [engine.py](engine.py) owns routing, tools and accounting. Run the tests from the repository root after installation.

```sh
.venv/bin/python -m unittest discover -s tests -v
```

Tests cover routing, numerical bounds, recovery, mock Ollama tool calls, fallback, CSV validation, local access checks and approval transitions. They do not require model weights.

| Endpoint | Behaviour |
| --- | --- |
| GET /api/plans | List stored plans, most recent first |
| POST /api/import | Validate raw CSV bytes and return rows |
| POST /api/plans | Run a Brief defined in engine.py. Omit leads to use the demo. |
| GET /api/plans/{id} | Read a snapshot |
| POST /api/plans/{id}/approve | Mark a pending plan approved |

All POST requests require the header X-AutoCEO with value 1. This is a browser request guard, not authentication.

**Local single-user use only.** Keep the server bound to 127.0.0.1. It has no login, tenant isolation or encryption at rest. Plans persist in ~/.autoceo.db unless AUTOCEO_DB points elsewhere. To reset, stop the server and move the database to a private backup location. Keep exports, databases and actual leads out of Git. GitHub hosts the source code only.
