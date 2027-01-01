# TaskFlow — Real-World DevSecOps Production Flow

A local-first, cloud-ready **DevOps & DevSecOps** learning project built around a real Express + PostgreSQL + Web UI service (`TaskFlow`). It covers the full lifecycle from commit → security gates → container hardening → Infrastructure as Code → GitOps delivery on Kubernetes → observability.

## Production Flow Covered

- **Application**: Node.js (Express 5) + PostgreSQL + lightweight UI, 12-factor config, `/healthz`, `/readyz`, `/metrics`, `/api/info`, structured JSON logs (`pino`), security headers (`helmet`), graceful `SIGTERM` shutdown.
- **Container Hardening**: Multi-stage `Dockerfile` (`node:24-alpine`), production-only deps, non-root `node` user, read-only root filesystem compatible, `cap_drop: ALL`, `HEALTHCHECK`.
- **CI / DevSecOps (GitHub Actions)**:
  - **Gitleaks** — secret scanning
  - **ESLint + Node test runner** — lint, unit tests, LCOV coverage
  - **SonarQube** — SAST & quality gate (runs when `SONAR_TOKEN` & `SONAR_HOST_URL` are set)
  - **OWASP Dependency-Check** — SCA vulnerability scanning (CVSS >= 7 gate)
  - **Helm lint/template + Trivy Config** — IaC & chart misconfiguration scanning
  - **Trivy Image + SPDX SBOM** — container CVE gate & bill of materials before pushing to GHCR
  - **OWASP ZAP Baseline** — manual/staging DAST workflow
- **Infrastructure as Code (Terraform)**: Local Kubernetes bootstrap (`ingress-nginx`, `argocd`, `kube-prometheus-stack`, environment namespaces).
- **Kubernetes + Helm**: Environment value overlays (`dev`, `staging`, `prod`), rolling updates, startup/liveness/readiness probes, HPA, PodDisruptionBudget, NetworkPolicy, ServiceMonitor, optional PostgreSQL StatefulSet.
- **GitOps (Argo CD)**: Automatic sync for `dev` & `staging`, manual approval gate for `prod`. CI bumps the image tag in `values-dev.yaml`.
- **Observability**: Prometheus scrape config + alert rules + pre-built Grafana overview dashboard.

## Repository Structure

```text
.
├── .github/
│   ├── workflows/           # ci-devsecops.yml, dast-owasp-zap.yml, terraform.yml
│   └── dependabot.yml       # Automated dependency & action updates
├── app/                     # Express API, static UI, tests, hardened Dockerfile
├── deploy/
│   ├── helm/taskflow/       # Helm chart + dev/staging/prod values
│   └── argocd/              # AppProject & dev/staging/prod Argo CD Applications
├── infra/terraform/         # Terraform local K8s bootstrap + reusable module
├── observability/           # Prometheus rules + provisioned Grafana dashboard
├── security/                # Gitleaks, SonarQube, OWASP suppression configs
├── docs/
│   ├── architecture.md      # Full flow diagram & design notes
│   └── roadmap.md           # Step-by-step hands-on learning guide
└── docker-compose.yml       # Local stack (+ optional SonarQube via --profile secops)
```

## Quick Start (Local Stack)

```powershell
# 1. Create local environment file
Copy-Item .env.example .env

# 2. Run app + PostgreSQL + Prometheus + Grafana
docker compose up --build -d

# 3. Verify endpoints
# App UI:      http://localhost:3000
# Readiness:   http://localhost:3000/readyz
# Metrics:     http://localhost:3000/metrics
# Prometheus:  http://localhost:9090
# Grafana:     http://localhost:3001 (admin / value of GRAFANA_ADMIN_PASSWORD)

# Optional: start local SonarQube Community Edition
docker compose --profile secops up -d sonarqube
# SonarQube:   http://localhost:9000
```

## Next Steps

1. Read [docs/architecture.md](docs/architecture.md) to see how every stage connects.
2. Follow [docs/roadmap.md](docs/roadmap.md) phase by phase to learn CI/CD, DevSecOps gates, Terraform, Helm, Argo CD, and observability hands-on.
3. Before pushing to GitHub, replace `YOUR_GITHUB_USER/YOUR_REPO` in `deploy/argocd/*.yaml` and `your-org/your-repo` in `deploy/helm/taskflow/values.yaml`.
