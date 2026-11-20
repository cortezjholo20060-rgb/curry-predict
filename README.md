# CURRY PREDICT

Predicting Stephen Curry's next-game points with **matrix-based OLS regression**: `θ = (XᵀX)⁻¹XᵀY`, `ŷ = X_new θ`.

```
curry-predict/
  frontend/   Next.js 14 + TypeScript + Tailwind + Recharts   -> Vercel
  backend/    FastAPI + NumPy + Pandas                          -> Render
  supabase/   schema.sql (tables, indexes, RLS, seed player)    -> Supabase
```

## Model (no silent changes to the method)
- Five predictors: points, rebounds, assists, minutes, FG%. **No intercept** (five-predictor design preserved).
- Alignment: game *i* stats → game *i+1* points. 15 games → X is 14×5, Y is 14×1, XᵀX is 5×5.
- Rank, determinant and condition number are checked. If XᵀX is singular or cond > 1e10, `numpy.linalg.lstsq` is used and the UI says so. The Matrix page shows inverse-vs-lstsq agreement.
- Evaluation: chronological split (earliest ~70 % of rows train, rest test), fitted only on training rows. MAE, RMSE and R² are computed live; nothing is hard-coded.

## Data
No game statistics are bundled. I will not invent Curry's stats. Add games on **Game History** (manual or CSV import).
CSV header: `game_date,opponent,home_away,points,rebounds,assists,minutes_played,shooting_percentage` (FG% as 0–100, dates `YYYY-MM-DD`). A template can be downloaded from that page.
At least **6 games** are needed to fit; the model needs more (30+ rows) to be trustworthy.

Player photo: put a photo you have rights to at `frontend/public/curry.jpg`. If missing, an original court illustration is shown instead. Team/position/jersey in `schema.sql` are editable seed values; verify them.

## Deployment

### 1. Supabase
1. Open your project → **SQL Editor** → New query.
2. Paste all of `supabase/schema.sql` → **Run** (safe to re-run).
3. **Project Settings → API**: copy the Project URL, the `anon` key (public) and the `service_role` key (**secret**, backend only).
RLS is on for every table; anon can only SELECT. Writes happen only through the backend.

### 2. Render (backend)
1. Push the repo to GitHub.
2. Render → New → **Web Service** → pick the repo. Root directory: `backend`. Runtime: Python 3.
3. Build: `pip install -r requirements.txt`  ·  Start: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
4. Environment variables: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `CORS_ORIGINS=https://YOUR-APP.vercel.app` (optional `CORS_ORIGIN_REGEX` for preview URLs).
5. Test: open `https://YOUR-SERVICE.onrender.com/health` (expect `database: connected`) and `/docs` (Swagger).
Free Render services sleep; the first request can take ~1 minute and the UI says so when the API is unreachable.

### 3. Vercel (frontend)
1. Vercel → Add New → Project → import the repo. Root directory: `frontend`.
2. Environment variables: `NEXT_PUBLIC_API_URL=https://YOUR-SERVICE.onrender.com` (plus the two `NEXT_PUBLIC_SUPABASE_*` values if you add direct reads).
3. Deploy, then put the final Vercel URL into Render's `CORS_ORIGINS` and redeploy the backend.

## Local development
```bash
# backend
cd backend && python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env            # fill in values
uvicorn app.main:app --reload   # http://localhost:8000/docs
pytest -q                       # OLS engine tests

# frontend
cd frontend && npm install
cp .env.example .env.local
npm run dev                     # http://localhost:3000
npm run build && npm run typecheck
```

## Status: what has and has not been verified
| Area | Status |
|---|---|
| OLS engine (alignment, normal equation = lstsq, known-coefficient recovery, singular fallback, chronological split without leakage, metrics) | **10/10 pytest tests pass** |
| Pydantic validation (negative points, FG% > 100 rejected) | Checked |
| FastAPI routes / Supabase calls | Written and syntax-checked only. **Not run** (FastAPI/supabase-py could not be installed offline) |
| `schema.sql` | **Not executed** against Postgres |
| Frontend | Written, **not installed, built, typechecked or viewed in a browser**. Responsive layout was designed, but the 375–1920 px checks have **not** been performed |
| Deployments | Not done |

Run `pytest`, `npm run build`, and click through each page at 375/390/430/768/1024/1366/1920 px before presenting.

## Known gaps
- Frontend talks to Supabase **through the API** only; the anon key is unused (RLS read policies allow direct reads if you add them).
- Framer Motion is installed but not yet used; PDF report and authentication are not implemented.
- No Curry photo or schedule data is bundled; upcoming opponent is typed by the user.
