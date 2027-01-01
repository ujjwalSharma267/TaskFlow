# TaskFlow DevSecOps Makefile
# Works with GNU Make on Linux, macOS, WSL, Git Bash, or Windows (ezwinports.make)
# Tip: Run `make help` to list all available targets.

ifeq ($(OS),Windows_NT)
  SHELL := C:/Program Files/Git/bin/sh.exe
  .SHELLFLAGS := -c
  export MSYS_NO_PATHCONV := 1
  AWK := "C:/Program Files/Git/usr/bin/awk.exe"
  MKDIR_P := "C:/Program Files/Git/usr/bin/mkdir.exe" -p
  RM_RF := "C:/Program Files/Git/usr/bin/rm.exe" -rf
else
  AWK := awk
  MKDIR_P := mkdir -p
  RM_RF := rm -rf
endif

APP_DIR        := app
HELM_CHART     := deploy/helm/taskflow
TF_DIR         := infra/terraform/environments/local
REPORTS_DIR    := reports
IMAGE_REPO     ?= taskflow-api
APP_VERSION    ?= 1.0.0
GIT_SHA        ?= $(shell git rev-parse --short HEAD 2>/dev/null || echo dev)
IMAGE_TAG      ?= sha-$(GIT_SHA)
IMAGE_REF      := $(IMAGE_REPO):$(IMAGE_TAG)
K8S_NS_DEV     ?= taskflow-dev
HELM_RELEASE   ?= taskflow-dev
REPO_ROOT      := $(CURDIR)

.DEFAULT_GOAL := help

.PHONY: help check-tools env \
	install lint test test-coverage ci-app \
	build scan-secrets scan-iac scan-image sbom scan-owasp ci-local \
	up down ps logs smoke sonarqube-up sonarqube-down \
	helm-lint helm-template-dev helm-template-staging helm-template-prod \
	tf-fmt tf-init tf-validate tf-plan tf-apply \
	k8s-check k8s-deploy-dev k8s-status k8s-rollback-dev \
	argocd-apply argocd-status clean

##@ General
help: ## Show this help menu grouped by DevOps phase
	@$(AWK) 'BEGIN {FS = ":.*##"; printf "\nTaskFlow DevSecOps Targets\n"} \
		/^[a-zA-Z0-9_-]+:.*?##/ { printf "  \033[36m%-22s\033[0m %s\n", $$1, $$2 } \
		/^##@/ { printf "\n\033[1m%s\033[0m\n", substr($$0, 5) } ' $(MAKEFILE_LIST)

check-tools: ## Verify core local DevOps CLI tools
	@echo "==> Checking local tools..."
	@for cmd in git node npm docker kubectl helm terraform; do \
		command -v $$cmd >/dev/null 2>&1 && echo "  [OK] $$cmd" || echo "  [MISSING] $$cmd"; \
	done
	@echo "  (Note: gitleaks, trivy, and OWASP Dependency-Check run via Docker targets)"

env: ## Create local .env from .env.example if missing
	@test -f .env || (cp .env.example .env && echo "Created .env from .env.example")
	@echo ".env is ready (review placeholder passwords before use)"

clean: ## Remove generated reports and local coverage artifacts
	@$(RM_RF) $(REPORTS_DIR) $(APP_DIR)/coverage

##@ Phase 1 - Application CI (Quality & Tests)
install: ## Install Node.js dependencies cleanly (uses npm ci when lockfile exists)
	@if [ -f $(APP_DIR)/package-lock.json ]; then \
		npm --prefix $(APP_DIR) ci --no-audit --no-fund; \
	else \
		npm --prefix $(APP_DIR) install --no-audit --no-fund; \
	fi

lint: ## Run ESLint on application and test code
	npm --prefix $(APP_DIR) run lint

test: ## Run unit and API integration tests
	npm --prefix $(APP_DIR) test

test-coverage: ## Run tests and generate LCOV coverage report
	npm --prefix $(APP_DIR) run test:coverage

ci-app: lint test ## Run app quality gate (lint + test)

##@ Phase 2 - Build & DevSecOps Gates (Containerized Tools)
build: ## Build hardened multi-stage Docker image
	docker build \
		--build-arg APP_VERSION=$(APP_VERSION) \
		--build-arg GIT_SHA=$(IMAGE_TAG) \
		-t $(IMAGE_REF) \
		-t $(IMAGE_REPO):local \
		$(APP_DIR)

scan-secrets: ## Run Gitleaks secret scan via Docker
	@$(MKDIR_P) $(REPORTS_DIR)
	docker run --rm \
		-v "$(REPO_ROOT):/repo" \
		zricethezav/gitleaks:latest \
		dir /repo --config /repo/security/.gitleaks.toml --report-path /repo/$(REPORTS_DIR)/gitleaks.json --redact

scan-iac: ## Run Trivy misconfiguration scan on Dockerfile, Helm & Terraform via Docker
	docker run --rm \
		-v "$(REPO_ROOT):/repo" \
		aquasec/trivy:latest \
		config --severity HIGH,CRITICAL --skip-dirs /repo/app/node_modules --skip-dirs /repo/reports --exit-code 1 /repo

scan-image: ## Run Trivy CVE scan on built Docker image via Docker
	docker run --rm \
		-v /var/run/docker.sock:/var/run/docker.sock \
		aquasec/trivy:latest \
		image --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 $(IMAGE_REF)

sbom: ## Generate SPDX JSON SBOM for built Docker image via Trivy
	@$(MKDIR_P) $(REPORTS_DIR)
	docker run --rm \
		-v /var/run/docker.sock:/var/run/docker.sock \
		-v "$(REPO_ROOT)/$(REPORTS_DIR):/reports" \
		aquasec/trivy:latest \
		image --format spdx-json --output /reports/taskflow-sbom.spdx.json $(IMAGE_REF)

scan-owasp: ## Run OWASP Dependency-Check SCA scan via Docker (slow first run downloads NVD DB)
	@$(MKDIR_P) $(REPORTS_DIR)
	docker run --rm \
		-v "$(REPO_ROOT)/app:/src:ro" \
		-v "$(REPO_ROOT)/security:/security:ro" \
		-v "$(REPO_ROOT)/$(REPORTS_DIR):/report" \
		owasp/dependency-check:latest \
		--project taskflow-api \
		--scan /src \
		--suppression /security/owasp-suppressions.xml \
		--format HTML \
		--out /report \
		--failOnCVSS 7

ci-local: lint test scan-secrets helm-lint tf-fmt tf-validate scan-iac build scan-image sbom ## Run full local DevSecOps pipeline (excluding slow NVD download)
	@echo "==> All local CI / DevSecOps gates passed for $(IMAGE_REF)"

##@ Phase 3 - Local Runtime & Observability (Docker Compose)
up: env ## Start app + PostgreSQL + Prometheus + Grafana
	docker compose up --build -d

down: ## Stop local Compose stack (preserves named volumes)
	docker compose down

ps: ## Show status of local Compose containers
	docker compose ps

logs: ## Follow logs for the TaskFlow API container
	docker compose logs -f app

smoke: ## Run smoke checks against local running stack
	@curl -sf http://localhost:3000/healthz && echo " [OK] /healthz"
	@curl -sf http://localhost:3000/readyz  && echo " [OK] /readyz"
	@curl -sf http://localhost:3000/api/info && echo " [OK] /api/info"
	@curl -sf http://localhost:3000/metrics | grep -q taskflow_http_requests_total && echo " [OK] /metrics"
	@curl -sf http://localhost:9090/-/ready && echo " [OK] Prometheus"
	@curl -sf http://localhost:3001/api/health && echo " [OK] Grafana"

sonarqube-up: ## Start optional local SonarQube Community Edition (http://localhost:9000)
	docker compose --profile secops up -d sonarqube

sonarqube-down: ## Stop optional local SonarQube container
	docker compose --profile secops stop sonarqube

##@ Phase 4 - Helm Chart Validation
helm-lint: ## Lint Helm chart across dev, staging, and prod values
	helm lint $(HELM_CHART) -f $(HELM_CHART)/values.yaml -f $(HELM_CHART)/values-dev.yaml
	helm lint $(HELM_CHART) -f $(HELM_CHART)/values.yaml -f $(HELM_CHART)/values-staging.yaml
	helm lint $(HELM_CHART) -f $(HELM_CHART)/values.yaml -f $(HELM_CHART)/values-prod.yaml

helm-template-dev: ## Render Kubernetes manifests for dev
	helm template taskflow $(HELM_CHART) -f $(HELM_CHART)/values.yaml -f $(HELM_CHART)/values-dev.yaml

helm-template-staging: ## Render Kubernetes manifests for staging
	helm template taskflow $(HELM_CHART) -f $(HELM_CHART)/values.yaml -f $(HELM_CHART)/values-staging.yaml

helm-template-prod: ## Render Kubernetes manifests for prod
	helm template taskflow $(HELM_CHART) -f $(HELM_CHART)/values.yaml -f $(HELM_CHART)/values-prod.yaml

##@ Phase 5 - Terraform Infrastructure as Code
tf-fmt: ## Check Terraform formatting recursively
	terraform fmt -check -recursive infra/terraform

tf-init: ## Initialize Terraform providers (local backend)
	terraform -chdir=$(TF_DIR) init -backend=false

tf-validate: tf-init ## Validate Terraform configuration without cluster changes
	terraform -chdir=$(TF_DIR) validate

tf-plan: ## Plan Terraform platform add-ons against active Kubernetes cluster
	terraform -chdir=$(TF_DIR) init
	terraform -chdir=$(TF_DIR) plan

tf-apply: ## Apply Terraform platform add-ons (ingress-nginx, argocd, monitoring)
	terraform -chdir=$(TF_DIR) apply

##@ Phase 6 - Kubernetes & GitOps (Argo CD)
k8s-check: ## Verify active Kubernetes context and node readiness
	kubectl config current-context
	kubectl get nodes

k8s-deploy-dev: ## Deploy/upgrade TaskFlow dev release via Helm
	helm upgrade --install $(HELM_RELEASE) $(HELM_CHART) \
		--namespace $(K8S_NS_DEV) --create-namespace \
		-f $(HELM_CHART)/values.yaml \
		-f $(HELM_CHART)/values-dev.yaml \
		--set image.repository=$(IMAGE_REPO) \
		--set image.tag=$(IMAGE_TAG)

k8s-status: ## Show pods, services, ingress, and HPA in dev namespace
	kubectl get pods,svc,ingress,hpa -n $(K8S_NS_DEV)

k8s-rollback-dev: ## Roll back dev Helm release to previous revision
	helm rollback $(HELM_RELEASE) -n $(K8S_NS_DEV)

argocd-apply: ## Register TaskFlow AppProject and dev/staging/prod Argo CD apps
	kubectl apply -f deploy/argocd/project.yaml
	kubectl apply -f deploy/argocd/app-dev.yaml
	kubectl apply -f deploy/argocd/app-staging.yaml
	kubectl apply -f deploy/argocd/app-prod.yaml

argocd-status: ## Check Argo CD application sync and health status
	kubectl get applications -n argocd
