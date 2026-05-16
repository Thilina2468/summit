# summit-api

Local FastAPI backend for summit.

## Local dev (without Docker)

```bash
cd api
python -m venv .venv
.venv\Scripts\activate         # Windows
# source .venv/bin/activate    # macOS/Linux
pip install -e ".[dev]"
uvicorn app.main:app --reload --port 8000
```

## With Docker (recommended)

From repo root:

```bash
make up        # start api on http://localhost:8000
make logs      # tail logs
make down      # stop
```

## Layout

```
api/
├── app/
│   ├── __init__.py
│   ├── config.py     # pydantic-settings
│   └── main.py       # FastAPI app
├── tests/
│   └── test_health.py
├── pyproject.toml
└── Dockerfile
```

## Endpoints (so far)

- `GET /` — name + version
- `GET /health` — liveness
- `GET /docs` — auto-generated Swagger UI

## Test

```bash
pytest               # inside api/ with deps installed
make test-api        # from repo root, via Docker
```
