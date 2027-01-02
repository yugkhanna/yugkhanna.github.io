.PHONY: install dev lint test e2e check

install:
	cd backend && uv sync
	cd reachlock && uv sync
	cd frontend && npm ci
	cd e2e && npm ci

dev:
	@trap 'kill 0' EXIT; \
	(cd backend && SHOW_PLACEHOLDERS=1 uv run uvicorn app.main:app --reload --port 8000) & \
	(cd frontend && npm run dev)

lint:
	cd backend && uv run ruff check . && uv run ruff format --check . && uv run mypy
	cd reachlock && uv run ruff check . && uv run ruff format --check . && uv run mypy
	cd frontend && npm run lint && npm run typecheck

test:
	cd backend && uv run pytest
	cd reachlock && uv run pytest
	cd frontend && npm test

e2e:
	cd e2e && npm test

check: lint test e2e
