# TaskFlow — End-to-End DevSecOps Production Flow

[![CI / DevSecOps Pipeline](https://github.com/ujjwalSharma267/TaskFlow/actions/workflows/ci-devsecops.yml/badge.svg)](https://github.com/ujjwalSharma267/TaskFlow/actions/workflows/ci-devsecops.yml)
[![Terraform Validate & Security](https://github.com/ujjwalSharma267/TaskFlow/actions/workflows/terraform.yml/badge.svg)](https://github.com/ujjwalSharma267/TaskFlow/actions/workflows/terraform.yml)
![Cost](https://img.shields.io/badge/cost-%240%20local%20%2B%20free%20tier-brightgreen)
![Kubernetes](https://img.shields.io/badge/kubernetes-minikube%20%7C%20helm%20%7C%20argo%20cd-326CE5)

**TaskFlow** is a hands-on, **\$0-cost** production DevOps & DevSecOps learning project. The sample application itself is intentionally small (an **Express 5 + PostgreSQL + Web UI** task tracker) so you can focus on the **entire real-world delivery lifecycle around it**:

> **Commit → Security Scans → Hardened Container → SBOM → GHCR → GitOps Commit → Argo CD → Kubernetes → DAST & Observability**

---

## How the Flow Works

```mermaid
flowchart LR
    Dev["1. Git Push / PR"] --> Gitleaks["Gitleaks<br/>(Secrets)"]
    Dev --> Tests["ESLint + Tests<br/>(88.3% Coverage)"]
    Tests --> Sonar["SonarQube<br/>(SAST Hook)"]
    Dev --> OWASP["OWASP Dep-Check<br/>(SCA)"]
    Dev --> IaC["Helm Lint + Trivy<br/>(IaC Config)"]
    Gitleaks --> Build["Docker Multi-Stage<br/>+ Trivy Image + SBOM"]
    Sonar --> Build
    OWASP --> Build
    IaC --> Build
    Build --> GHCR["GHCR Registry"]
    Build --> Bump["Auto-commit<br/>values-dev.yaml"]
    Bump --> Argo["Argo CD<br/>(GitOps)"]
    Argo --> K8s["Minikube K8s<br/>(dev / staging / prod)"]
    K8s --> ZAP["OWASP ZAP<br/>(DAST)"]
    K8s --> Obs["Prometheus<br/>& Grafana"]
```

---

## Verified Results

| Area | Tool / Check | Verified Result |
| --- | --- | --- |
| Code Quality | ESLint + Node 24 Test Runner | **0 errors**, **5/5 tests passed**, **88.29% line coverage** |
| Secret Scanning | Gitleaks (`security/.gitleaks.toml`) | **0 leaks** |
| SCA | OWASP Dependency-Check + Dependabot | **Pass** (CVSS >= 7 gate + active PR updates) |
| SAST | SonarQube (`security/sonar-project.properties`) | **Ready** (auto-runs once `SONAR_TOKEN` + `SONAR_HOST_URL` are set) |
| IaC Security | Helm Lint + Terraform Validate + Trivy Config | **17/17 files clean** (0 HIGH/CRITICAL misconfigs) |
| Container Security | Hardened Alpine + Trivy Image + SPDX SBOM | **0 HIGH / 0 CRITICAL CVEs** (remediated from 25 HIGH) |
| CI/CD Pipeline | GitHub Actions (`ci-devsecops.yml`) | **7/7 jobs green** in ~2m, **5 artifacts** uploaded |
| GitOps Delivery | Argo CD on Minikube (`v1.34.0`) | `taskflow-dev` **`Synced \| Healthy`**; `taskflow-prod` **manual gate** |
| DAST | OWASP ZAP Baseline | **64 passed**, **0 High**, 4 minor warnings hardened in code |

---

## Documentation Map

| Guide | What You Will Learn |
| --- | --- |
| **[docs/complete-guide.md](docs/complete-guide.md)** | **Full storyline**, step-by-step working of every layer, configuration breakdown, real bugs caught & fixed, and full command reference |
| [docs/architecture.md](docs/architecture.md) | Security controls matrix and local-to-cloud migration path |
| [docs/roadmap.md](docs/roadmap.md) | Structured 6-phase hands-on practice roadmap |

---

## Repository Layout

```text
.
├── .github/
│   ├── workflows/           # ci-devsecops.yml, dast-owasp-zap.yml, terraform.yml
│   └── dependabot.yml       # Automated npm, Docker, Actions & Terraform PRs
├── app/
│   ├── src/                 # Express API, config, pino logger, Prometheus metrics, DB pool
│   ├── public/              # Lightweight TaskFlow Web UI
│   ├── tests/               # Node 24 built-in unit & API integration tests
│   └── Dockerfile           # Hardened multi-stage image (non-root, patched Alpine, no npm)
├── deploy/
│   ├── helm/taskflow/       # Production Helm chart + dev / staging / prod overlays
│   └── argocd/              # AppProject & dev (auto-sync) / staging / prod (manual) apps
├── infra/terraform/         # Terraform local K8s bootstrap + reusable platform-addons module
├── observability/           # Prometheus scrape/alert rules + Grafana dashboard JSON
├── security/                # Gitleaks, SonarQube & OWASP suppression configurations
├── docs/                    # Complete guide, architecture & learning roadmap
├── docker-compose.yml       # Local stack: App + Postgres + Prometheus + Grafana (+ SonarQube)
└── Makefile                 # One-command automation across every DevOps phase
```

---

## Quick Start

### Option A — Local Stack (Docker Compose + Observability)
```powershell
make env          # Create .env from .env.example (never commit .env!)
make up           # Start App + PostgreSQL + Prometheus + Grafana
make smoke        # Verify all 6 health, metrics & dashboard endpoints
```
Open:
- **TaskFlow UI**: `http://localhost:3000` (also `/healthz`, `/readyz`, `/metrics`, `/api/info`)
- **Prometheus**: `http://localhost:9090`
- **Grafana**: `http://localhost:3001` (user: `admin`, password from `.env`)
- **Optional SonarQube**: `make sonarqube-up` → `http://localhost:9000`

Stop cleanly (keeps DB data):
```powershell
make down
```

### Option B — Full Kubernetes + GitOps (Minikube + Terraform + Argo CD)
```powershell
minikube start
make tf-plan      # Preview namespaces / Argo CD / monitoring toggles
make tf-apply     # Apply platform add-ons
make argocd-apply # Register Argo CD project & apps
make argocd-status

# Open live UIs in your browser
kubectl port-forward -n taskflow-dev svc/taskflow-dev 8081:80   # http://127.0.0.1:8081
kubectl port-forward -n argocd svc/argocd-server 8443:443       # https://127.0.0.1:8443
```

### Run Every Local Quality & Security Gate
```powershell
make ci-local     # Lint + Tests + Gitleaks + Helm Lint + Terraform + Trivy IaC + Build + Trivy Image + SBOM
```

Run `make help` anytime to see every available target.

---

## Useful Links

- **GitHub Repository**: https://github.com/ujjwalSharma267/TaskFlow
- **CI/CD Pipeline Runs**: https://github.com/ujjwalSharma267/TaskFlow/actions
- **Container Images (GHCR)**: https://github.com/ujjwalSharma267/TaskFlow/pkgs/container/taskflow%2Ftaskflow-api

---

## License

Licensed under the [MIT License](LICENSE).
