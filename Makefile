# summit — multi-language command surface
# Usage: `make <target>`. Run `make help` for the full list.

# ---- config -----------------------------------------------------------------

SHELL := /usr/bin/env bash
.SHELLFLAGS := -eu -o pipefail -c
.DEFAULT_GOAL := help

WEB_DIR     := web
API_DIR     := api
DESKTOP_DIR := desktop

COMPOSE := docker compose

# ---- help -------------------------------------------------------------------

.PHONY: help
help: ## Show this help
	@awk 'BEGIN {FS = ":.*##"; printf "\nUsage:\n  make \033[36m<target>\033[0m\n\nTargets:\n"} \
	  /^[a-zA-Z_-]+:.*?##/ { printf "  \033[36m%-20s\033[0m %s\n", $$1, $$2 } \
	  /^##@/ { printf "\n\033[1m%s\033[0m\n", substr($$0, 5) }' $(MAKEFILE_LIST)

##@ Bootstrap

.PHONY: bootstrap
bootstrap: bootstrap-web bootstrap-api ## Install all deps (web + api). Desktop needs Rust separately.
	@echo ">>> bootstrap complete"

.PHONY: bootstrap-web
bootstrap-web: ## Install web/ deps via bun
	cd $(WEB_DIR) && bun install
	cd $(DESKTOP_DIR) && bun install

.PHONY: bootstrap-api
bootstrap-api: ## Build the api Docker image
	$(COMPOSE) build api

.PHONY: bootstrap-desktop
bootstrap-desktop: ## Install desktop/ deps (needs Rust toolchain installed)
	cd $(DESKTOP_DIR) && bun install
	cd $(DESKTOP_DIR)/src-tauri && cargo fetch

##@ Dev (run things)

.PHONY: dev
dev: up dev-web ## Start api (Docker) + web (Vite). Ctrl+C stops web; api keeps running.

.PHONY: dev-web
dev-web: ## Run the Vite dev server only
	cd $(WEB_DIR) && bun run dev

.PHONY: dev-api
dev-api: ## Run the FastAPI app locally (no Docker, needs api deps installed in api/.venv)
	cd $(API_DIR) && uvicorn app.main:app --reload --port 8000

.PHONY: dev-desktop
dev-desktop: ## Run Tauri (starts web dev server automatically)
	cd $(DESKTOP_DIR) && bun run dev

##@ Docker

.PHONY: up
up: ## Start api in Docker (detached)
	$(COMPOSE) up -d api

.PHONY: down
down: ## Stop and remove containers
	$(COMPOSE) down

.PHONY: logs
logs: ## Tail api logs
	$(COMPOSE) logs -f api

.PHONY: ps
ps: ## List running containers
	$(COMPOSE) ps

.PHONY: restart
restart: down up ## Restart api

.PHONY: rebuild
rebuild: ## Rebuild the api image without cache
	$(COMPOSE) build --no-cache api

##@ Build

.PHONY: build
build: build-web build-desktop ## Build web + desktop bundles

.PHONY: build-web
build-web: ## Build the static web bundle (web/dist)
	cd $(WEB_DIR) && bun run build

.PHONY: build-desktop
build-desktop: ## Build the Tauri desktop installer (web is built as a side effect)
	cd $(DESKTOP_DIR) && bun run build

##@ Test

.PHONY: test
test: test-web test-api ## Run all tests

.PHONY: test-web
test-web: ## Run web tests (Vitest)
	cd $(WEB_DIR) && bun run test

.PHONY: test-api
test-api: ## Run api tests (pytest inside the api container)
	$(COMPOSE) run --rm --no-deps api pytest

##@ Quality

.PHONY: check
check: typecheck lint format-check test ## Full quality gate

.PHONY: typecheck
typecheck: ## TypeScript typecheck (web)
	cd $(WEB_DIR) && bun run typecheck

.PHONY: lint
lint: lint-web lint-api ## Lint web (eslint) + api (ruff)

.PHONY: lint-web
lint-web:
	bun run lint

.PHONY: lint-api
lint-api:
	$(COMPOSE) run --rm --no-deps api ruff check .

.PHONY: format
format: ## Format web (prettier) + api (ruff format)
	bun run format
	$(COMPOSE) run --rm --no-deps api ruff format .

.PHONY: format-check
format-check:
	bun run format:check
	$(COMPOSE) run --rm --no-deps api ruff format --check .

##@ Clean

.PHONY: clean
clean: ## Remove build outputs (keeps deps)
	rm -rf $(WEB_DIR)/dist $(WEB_DIR)/.vite
	rm -rf $(DESKTOP_DIR)/src-tauri/target
	$(COMPOSE) down -v 2>/dev/null || true

.PHONY: nuke
nuke: clean ## Remove deps too (node_modules, .venv)
	rm -rf $(WEB_DIR)/node_modules $(DESKTOP_DIR)/node_modules node_modules
	rm -rf $(API_DIR)/.venv $(API_DIR)/.pytest_cache $(API_DIR)/.ruff_cache
