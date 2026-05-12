.PHONY: help dev build start lint test test-watch check-i18n catalog content clean install

# Use Bun if available, fall back to npm.
PKG := $(shell command -v bun 2> /dev/null)
ifeq ($(PKG),)
	RUN := npm run
	INSTALL := npm install
else
	RUN := bun run
	INSTALL := bun install
endif

help: ## Show this help.
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | awk 'BEGIN {FS = ":.*?## "}; {printf "\033[36m%-20s\033[0m %s\n", $$1, $$2}'

install: ## Install dependencies.
	$(INSTALL)

dev: ## Start the development server on http://localhost:3000.
	$(RUN) dev

build: ## Production build (standalone output).
	$(RUN) build

start: ## Start the production server (requires build first).
	$(RUN) start

lint: ## Run ESLint.
	$(RUN) lint

test: ## Run Vitest once (parser + analysis).
	$(RUN) test

test-watch: ## Run Vitest in watch mode.
	$(RUN) test:watch

check-i18n: ## Verify key parity across messages/<locale>.json.
	$(RUN) check-i18n

catalog: ## Regenerate src/lib/timberborn/catalog/ from fixtures.
	$(RUN) catalog

content: ## Regenerate public/llms.txt and public/llms-full.txt.
	$(RUN) content

clean: ## Remove .next, dist, and caches.
	rm -rf .next out dist coverage
