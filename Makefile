VENV := /root/autodl-tmp/数据分析平台/.venv
PIP := $(VENV)/bin/pip
PYTEST := $(VENV)/bin/pytest
UVICORN := $(VENV)/bin/uvicorn
NPM := NODE_PATH=/usr/share/nodejs npm

.PHONY: backend-install backend-test backend-dev frontend-install frontend-test frontend-build frontend-dev

backend-install:
	python -m venv "$(VENV)"
	"$(PIP)" install -e "./backend[dev]"

backend-test:
	cd backend && "$(PYTEST)"

backend-dev:
	cd backend && "$(UVICORN)" app.main:app --host 127.0.0.1 --port 8000 --reload

frontend-install:
	cd frontend && $(NPM) install

frontend-test:
	cd frontend && $(NPM) test

frontend-build:
	cd frontend && $(NPM) run build

frontend-dev:
	cd frontend && $(NPM) run dev -- --host 127.0.0.1 --port 4173
