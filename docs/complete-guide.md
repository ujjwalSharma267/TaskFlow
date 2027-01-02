# TaskFlow — Complete Production DevSecOps Guide & Storyline

> A reading-friendly, end-to-end explanation of **why** this project exists, **how** every piece works together, **how** it is configured, **what real-world issues we hit and fixed**, and **every command** you need to run it yourself.

---

## Table of Contents
1. [The Storyline (From Idea to Live GitOps)](#1-the-storyline)
2. [How the Full Production Flow Works](#2-how-the-full-production-flow-works)
3. [Deep Dive Into Each Layer & Configuration](#3-deep-dive-into-each-layer--configuration)
   - [3.1 Application Design (`app/`)](#31-application-design-app)
   - [3.2 Hardened Multi-Stage Container (`app/Dockerfile`)](#32-hardened-multi-stage-container-appdockerfile)
   - [3.3 Local Runtime & Observability (`docker-compose.yml`, `observability/`)](#33-local-runtime--observability)
   - [3.4 DevSecOps Security Configs (`security/`)](#34-devsecops-security-configs-security)
   - [3.5 GitHub Actions CI/CD Workflows (`.github/`)](#35-github-actions-cicd-workflows-github)
   - [3.6 Infrastructure as Code (`infra/terraform/`)](#36-infrastructure-as-code-infraterraform)
   - [3.7 Kubernetes & Helm Chart (`deploy/helm/taskflow/`)](#37-kubernetes--helm-chart-deployhelm-taskflow)
   - [3.8 GitOps With Argo CD (`deploy/argocd/`)](#38-gitops-with-argo-cd-deployargocd)
   - [3.9 Cross-Platform `Makefile`](#39-cross-platform-makefile)
4. [Real-World Bugs Caught & Fixed (Lessons Learned)](#4-real-world-bugs-caught--fixed)
5. [Verification Evidence & Metrics](#5-verification-evidence--metrics)
6. [Cost Breakdown (\$0 Stack)](#6-cost-breakdown-0-stack)
7. [Complete Command Cheat Sheet](#7-complete-command-cheat-sheet)
8. [Next Steps (Cloud & Advanced DevSecOps)](#8-next-steps)

---

## 1. The Storyline

Most beginner tutorials stop at `docker run hello-world` or deploy a toy app manually with `kubectl apply`. Real production teams don't ship software that way — they ship through **repeatable, automated, security-gated pipelines** where Git is the single source of truth.

**TaskFlow** was built to experience that real-world journey **from an empty folder to a live self-healing GitOps cluster** at **\$0 cost**:

1. **Chapter 1 — Foundation**: We checked the local Windows toolchain (`git`, `node` 24, `docker` 29, `kubectl`, `helm` 4, `terraform` 1.14, `minikube`), installed GNU `make` 4.4.1, initialized Git on `main`, and created a Windows-friendly [Makefile](../Makefile) with containerized security scanners.
2. **Chapter 2 — Building a Production-Ready App**: Instead of a bare "Hello World", we built **TaskFlow** — an Express 5 + PostgreSQL + Web UI app implementing 12-factor config, structured JSON logging, Prometheus metrics, security headers, separate liveness/readiness probes, and graceful `SIGTERM` shutdown.
3. **Chapter 3 — Shifting Security Left**: Before touching Kubernetes, we ran every gate locally — ESLint, unit tests with LCOV coverage, **Gitleaks**, **Helm lint**, **Terraform validate**, **Trivy IaC**, **Docker build**, **Trivy image scan**, and **SPDX SBOM**. Those scans caught **1 real HIGH IaC misconfig (`KSV-0014`)** and **25 real HIGH container CVEs**, which we fixed down to **0**.
4. **Chapter 4 — Observing & Breaking It Locally**: We booted App + PostgreSQL + Prometheus + Grafana with Docker Compose, ran 6 automated smoke checks, tested real DB persistence, and ran a **failure drill** — stopping Postgres proved `/healthz` stayed `200` (alive) while `/readyz` flipped to `503` (stop sending traffic), then recovered automatically to `200`.
5. **Chapter 5 — Provisioning Kubernetes With Terraform**: Knowing the machine had `7.4 GB` RAM, we stopped Compose first, reused Minikube's built-in `ingress` addon, and ran Terraform to create `taskflow-dev`, `taskflow-staging`, and `taskflow-prod` namespaces — verifying **zero drift** on a second `terraform plan -detailed-exitcode`.
6. **Chapter 6 — Deploying & Rolling Back With Helm**: We deployed `taskflow-dev` via Helm (`1/1 Running`, `0 restarts`), upgraded to revision 2 with a ConfigMap change (`checksum/config` triggered a zero-downtime rolling update), and rolled back cleanly to revision 1 with graceful `SIGTERM` exit (`Completed`).
7. **Chapter 7 — Automating Everything in GitHub Actions**: We pushed to `https://github.com/ujjwalSharma267/TaskFlow`, fixed 3 real CI snags (action tag prefix, OWASP XSD URL + `node_modules`, and `mkdir -p reports`), and watched **all 7 CI/CD jobs turn green in 2m 4s**, publish the verified image to GHCR, and auto-commit `values-dev.yaml`! Even **Dependabot** immediately opened PRs and triggered an automated GitOps deploy.
8. **Chapter 8 — Closing the GitOps & DAST Loop**: Terraform installed **Argo CD** (7/7 pods running). Argo CD pulled the repo from GitHub, synced `taskflow-dev` to **`Synced | Healthy`**, and held `taskflow-prod` at **`OutOfSync | Missing`** (manual approval gate). **OWASP ZAP** scanned the live pod (`64 PASS`, `0 High`, 4 minor header warnings).
9. **Chapter 9 — The Live Proof**: We pushed one real security commit (`0f7e0c0`) fixing all 4 ZAP warnings, and watched the entire pipeline automatically test → scan → build → push `sha-0f7e0c0` → bump Git → Argo CD swap the live pod with zero manual `kubectl`/`helm` commands!

---

## 2. How the Full Production Flow Works

```mermaid
sequenceDiagram
    actor Dev as Developer
    participant GH as GitHub (main)
    participant CI as GitHub Actions
    participant GHCR as GHCR Registry
    participant Argo as Argo CD
    participant K8s as Minikube (taskflow-dev)
    participant ZAP as OWASP ZAP

    Dev->>GH: git push main
    GH->>CI: Trigger ci-devsecops.yml
    par Parallel Quality & Security Gates
        CI->>CI: Gitleaks (secrets)
        CI->>CI: ESLint + Node Tests + Coverage
        CI->>CI: SonarQube (SAST hook)
        CI->>CI: OWASP Dependency-Check (SCA)
        CI->>CI: Helm Lint + Trivy Config (IaC)
    end
    CI->>CI: Build multi-stage Docker image
    CI->>CI: Trivy Image Scan (fail on HIGH/CRIT)
    CI->>CI: Generate SPDX SBOM artifact
    CI->>GHCR: Push :sha-<short> & :latest
    CI->>GH: Commit updated values-dev.yaml [skip ci]
    Argo->>GH: Poll & detect new Git commit
    Argo->>K8s: Helm sync (zero-downtime rollout)
    K8s->>GHCR: Pull verified image
    K8s-->>Argo: /readyz 200 -> Synced | Healthy
    ZAP->>K8s: DAST baseline scan (64 PASS)
```

### Why This Matters
- **Separation of CI and CD**: CI (GitHub Actions) never holds cluster credentials! It only builds verified artifacts and commits the desired image tag to Git. **Argo CD** pulls desired state from Git into Kubernetes (*pull-based GitOps*).
- **Immutable Traceability**: Every running pod reports its exact `gitSha` at `/api/info` and in the UI footer — you can always trace a live container back to the exact commit, SBOM, and scan report.
- **Defense in Depth**: Security runs at *every* layer — secrets (Gitleaks), code (ESLint + SonarQube), dependencies (OWASP Dep-Check + Dependabot), IaC (Trivy Config), container (hardened Alpine + Trivy Image), runtime (Helmet/CSP/non-root/read-only rootfs/NetworkPolicy), and live HTTP (OWASP ZAP).

---

## 3. Deep Dive Into Each Layer & Configuration

### 3.1 Application Design (`app/`)
| File | Role |
| --- | --- |
| `src/config.js` | Centralized 12-factor environment loader with port validation and SSL toggles (`DB_SSL`). |
| `src/logger.js` | `pino` structured JSON logger with automatic redaction (`authorization`, `cookie`, `password`). |
| `src/metrics.js` | `prom-client` registry exporting `taskflow_http_requests_total`, `taskflow_http_request_duration_seconds`, `taskflow_db_connected`, `taskflow_tasks_created_total`, and Node process metrics. |
| `src/db.js` | `pg` connection pool, auto-schema init (`CREATE TABLE IF NOT EXISTS tasks`), parameterized CRUD queries (prevents SQL injection), and clean `close()`. |
| `src/app.js` | Express 5 app with `helmet`, strict CSP, `Permissions-Policy`, `Cross-Origin-Embedder-Policy`, `Cache-Control: no-store` on dynamic routes, request IDs (`x-request-id`), `/healthz`, `/readyz`, `/metrics`, `/api/info`, `/api/tasks` CRUD, and error handler that never leaks stack traces. |
| `src/server.js` | Entrypoint handling `SIGTERM`/`SIGINT`: flips readiness probe to `503` immediately, stops accepting new connections, closes Postgres pool, exits cleanly with code `0`. |
| `public/` | Zero-framework dark UI displaying tasks, DB readiness badge, version, and Git SHA. |
| `tests/` | Built-in Node 24 test runner (`node:test`) covering config validation, probes, metrics, CRUD lifecycle, and security headers. |

**Key Design Detail — `/healthz` vs `/readyz`:**
- `/healthz` (**liveness**): always `200` if the Node event loop is alive. Tells Kubernetes *"only restart me if I'm completely stuck."*
- `/readyz` (**readiness**): returns `503` if shutting down **or** PostgreSQL is unreachable. Tells Kubernetes *"stop sending user traffic to me, don't kill me unnecessarily."*

---

### 3.2 Hardened Multi-Stage Container (`app/Dockerfile`)
1. **Stage 1 (`prod-deps`)**: installs only production dependencies (`npm ci --omit=dev --ignore-scripts`). No ESLint, tests, or dev tools enter production.
2. **Stage 2 (`runtime`)**:
   - Runs `apk upgrade --no-cache` to patch OS CVEs (`busybox`, `ssl_client`, `musl`).
   - Deletes unused global `npm`, `npx`, `corepack`, and `yarn` from `/usr/local` — shrinking attack surface and removing 22 bundled `node-tar` HIGH CVEs.
   - Copies code owned by non-root `node:node` (UID `1000`).
   - Switches to `USER node`.
   - Defines a `HEALTHCHECK` against `/healthz`.
   - Runs `CMD ["node", "src/server.js"]` directly as **PID 1** so Kubernetes `SIGTERM` signals reach the graceful shutdown handler instead of being swallowed by an `npm` wrapper.

---

### 3.3 Local Runtime & Observability
- **`docker-compose.yml`** runs 4 default services:
  - `postgres` (`postgres:17-alpine`) with named volume + `pg_isready` healthcheck.
  - `app` built from `./app`, waiting for `postgres` healthy, running with `read_only: true`, `/tmp` tmpfs, `no-new-privileges:true`, and `cap_drop: [ALL]`.
  - `prometheus` (`prom/prometheus:v3.2.1`) scraping `app:3000/metrics` every `15s` with 3 alert rules in `observability/prometheus/alert-rules.yml`:
    - `TaskFlowDatabaseDown` (`critical`)
    - `TaskFlowHighErrorRate` (`warning`, 5xx > 5%)
    - `TaskFlowHighLatencyP95` (`warning`, p95 > 500ms)
  - `grafana` (`grafana/grafana:11.5.2`) auto-provisioned with Prometheus datasource and the pre-built **TaskFlow API Overview** dashboard JSON.
- **Optional profile `secops`**: `make sonarqube-up` launches `sonarqube:community` on port `9000`.

---

### 3.4 DevSecOps Security Configs (`security/`)
- **`.gitleaks.toml`**: extends Gitleaks default ruleset and allowlists only obvious template placeholders (`replace_with_local_dev_password`, `localdev_change_me`, `CHANGE_ME_`) and example docs.
- **`sonar-project.properties`**: configures `taskflow-api`, source/test paths, `app/coverage/lcov.info` ingestion, and `sonar.qualitygate.wait=true`.
- **`owasp-suppressions.xml`**: uses the valid `https://jeremylong.github.io/DependencyCheck/dependency-suppression.1.3.xsd` schema for time-bounded, documented false-positive suppressions.

---

### 3.5 GitHub Actions CI/CD Workflows (`.github/`)
1. **`ci-devsecops.yml`** (runs on push/PR to `main` and `develop`):
   - **Least-privilege permissions**: root `contents: read`; only `build-scan-push` requests `packages: write`, and only `gitops-bump-dev` requests `contents: write`.
   - **7 Jobs**: `secret-scan` → `test-and-lint` → `sast-sonarqube` (skips cleanly if secrets aren't configured) → `sca-owasp` → `iac-and-helm` → `build-scan-push` (builds, Trivy gates, writes SPDX SBOM, pushes to GHCR on `main`) → `gitops-bump-dev` (updates `deploy/helm/taskflow/values-dev.yaml` with `yq` and commits `[skip ci]`).
2. **`dast-owasp-zap.yml`**: manual `workflow_dispatch` workflow running OWASP ZAP baseline against any reachable staging URL and uploading HTML/MD/JSON reports.
3. **`terraform.yml`**: runs on `infra/terraform/**` changes — `fmt -check`, `init -backend=false`, `validate`, and Trivy config scan.
4. **`dependabot.yml`**: weekly automated update PRs for `npm`, `docker`, `github-actions`, and `terraform`.

---

### 3.6 Infrastructure as Code (`infra/terraform/`)
Structured into a reusable module + environment root:
- **`modules/platform-addons/`**: manages `kubernetes_namespace` (`taskflow-dev`, `taskflow-staging`, `taskflow-prod`) and toggleable `helm_release` resources for `ingress-nginx`, `argo-cd`, and `kube-prometheus-stack`.
- **`environments/local/`**: consumes the module with variables in `terraform.tfvars` (gitignored!).
  - On our 7.4 GB RAM laptop, we kept:
    ```hcl
    kube_context          = "minikube"
    install_ingress_nginx = false   # Minikube built-in ingress addon already enabled
    install_argocd        = true    # Deployed 7/7 pods
    install_monitoring    = false   # Toggle true when extra RAM is free
    ```

---

### 3.7 Kubernetes & Helm Chart (`deploy/helm/taskflow/`)
Environment overlays layer on top of secure defaults in `values.yaml`:
- **`values-dev.yaml`**: 1 replica, debug logs, autoscaling/PDB/NetworkPolicy off for lightweight local testing, CI updates `image.tag` automatically here.
- **`values-staging.yaml`**: 2–4 replicas, HPA & ServiceMonitor enabled, 2Gi DB storage.
- **`values-prod.yaml`**: 3–10 replicas, PDB `minAvailable: 2`, strict NetworkPolicy, `ssl-redirect: true`, `DB_SSL: "true"`.

**Production Controls Baked Into Templates:**
- `automountServiceAccountToken: false` on ServiceAccount and Pods
- `runAsNonRoot: true`, UID `1000` (API) / `70` (Postgres), `seccompProfile: RuntimeDefault`
- `readOnlyRootFilesystem: true`, `allowPrivilegeEscalation: false`, `capabilities.drop: ["ALL"]`
- `checksum/config` annotation forces automatic zero-downtime rolling updates when ConfigMap changes (`maxUnavailable: 0, maxSurge: 1`)
- `emptyDir` mounts for `/tmp` (API + Postgres) and `/var/run/postgresql` (Postgres socket)
- `postgres.enabled: false` + `externalDb.*` lets you switch to RDS / Cloud SQL later without rewriting templates.

---

### 3.8 GitOps With Argo CD (`deploy/argocd/`)
- **`project.yaml`**: restricts allowed source repo (`https://github.com/ujjwalSharma267/TaskFlow.git`) and allowed target namespaces (`taskflow-{dev,staging,prod}`).
- **`app-dev.yaml` & `app-staging.yaml`**: `automated` sync (`prune: true`, `selfHeal: true`) — any drift or manual `kubectl edit` is automatically reverted back to Git!
- **`app-prod.yaml`**: **no automated sync** — requires an explicit human sync/approval in Argo CD (real-world production change control).

---

### 3.9 Cross-Platform `Makefile`
The [Makefile](../Makefile) works identically on **Windows PowerShell, CMD, Git Bash, WSL, macOS, and Linux CI**:
- Detects Windows (`OS=Windows_NT`), uses Git Bash `sh.exe`, sets `MSYS_NO_PATHCONV=1` (prevents Docker bind-mount path mangling), and invokes Git's `awk.exe` / `mkdir.exe` / `rm.exe` cleanly.
- Runs `gitleaks`, `trivy`, and `owasp/dependency-check` **via Docker containers**, so every developer runs identical scanner versions without global installs.

---

## 4. Real-World Bugs Caught & Fixed

These are the exact production-style issues our pipeline caught and how we solved them (great talking points for DevOps interviews!):

| Issue Caught | Root Cause | Fix Applied |
| --- | --- | --- |
| `ENOENT: coverage/lcov.info` in `test:coverage` | Node 24's test runner doesn't auto-create the output directory | Prepended cross-platform `fs.mkdirSync('coverage', {recursive:true})` in `app/package.json` |
| Trivy IaC **`KSV-0014` (HIGH)** | `postgres` container didn't set `readOnlyRootFilesystem: true` | Enabled `readOnlyRootFilesystem: true` + `emptyDir` mounts for `/tmp` and `/var/run/postgresql` |
| Trivy Image **3 HIGH Alpine CVEs** | Unpatched `busybox`/`ssl_client` inside base `node:24-alpine` | Added `RUN apk upgrade --no-cache` in the `runtime` stage |
| Trivy Image **22 HIGH `node-tar` CVEs** | Vulnerabilities inside global `npm` bundled in base image (app deps had 0!) | Stripped unused `npm`/`npx`/`corepack`/`yarn` from the `runtime` stage |
| `trivy-action@0.28.0` not found in CI | Tags require the `v` prefix (latest is `v0.36.0`) | Updated both workflows to `aquasecurity/trivy-action@v0.36.0` + `skip-dirs: app/node_modules,reports` |
| OWASP `cvc-elt.1.a` XML error + missing `node_modules` | Typo in schema URL (`dependency-check.1.3.xsd`) and SCA ran without `npm ci` | Fixed URL to `dependency-suppression.1.3.xsd`, added `npm ci --ignore-scripts` step, cleaned `args:` string |
| Trivy SBOM `no such file or directory` | `reports/` didn't exist in the `build-scan-push` runner | Added `mkdir -p reports` step before writing `reports/taskflow-sbom.spdx.json` |
| Duplicate `ingress-nginx` risk in Minikube | Minikube already had its built-in `ingress` addon enabled | Set `install_ingress_nginx = false` in local `terraform.tfvars` |
| `git push` rejected after Dependabot merge | Dependabot PR #12 merged + CI committed `values-dev.yaml` on remote | Cleanly ran `git pull --rebase origin main` before pushing `0f7e0c0` |
| 4 OWASP ZAP baseline warnings | Missing `Permissions-Policy`, `COEP`, strict CSP fallbacks, `Cache-Control: no-store` | Hardened headers in `app/src/app.js`, added header assertions in `app/tests/api.test.js`, auto-deployed via Argo CD |

---

## 5. Verification Evidence & Metrics

- **Local Unit Tests**: `5/5` passed, `0` ESLint errors/warnings, **88.29% line coverage** (`config.js`, `logger.js`, `metrics.js` at `100%`, `app.js` at `83.2%`).
- **Docker Compose Failure Drill**: `/healthz=200`, `/readyz=503` during Postgres outage; auto-recovered to `/readyz=200` on restart.
- **Terraform Idempotency**: `plan -detailed-exitcode` → `0` (no drift).
- **Helm Rollback Drill**: `rev 1` (install) → `rev 2` (ConfigMap rolling upgrade) → `rev 3` (rollback to 1, graceful `SIGTERM` exit `Completed`).
- **GitHub Actions CI/CD**: all 7 jobs green in **2m 4s** (5 artifacts: coverage, OWASP HTML report, SBOM SPDX JSON).
- **Live GitOps Deploy Proof**: `taskflow-dev` pod `taskflow-dev-694fcddb89-46cm9` (`1/1 Running`, `0 restarts`) serving live **`gitSha: "sha-0f7e0c0"`** with all hardened HTTP headers verified via `curl`.
- **OWASP ZAP Baseline**: **64 PASS**, **0 High**, **0 Fail** (4 minor warnings fixed in `0f7e0c0`).

---

## 6. Cost Breakdown (\$0 Stack)

Everything in this setup is **100% free**:
- **Local tools** (Docker, Compose, Make, Minikube, Helm, Terraform, Argo CD, Prometheus, Grafana, Gitleaks, Trivy, OWASP Dep-Check, ZAP): **\$0**
- **GitHub Actions** on public repo: **unlimited free minutes**
- **GHCR** for public container images: **\$0**
- **SonarCloud** (optional) for public repos / SonarQube Community self-hosted: **\$0**
- **NVD API Key** (optional, speeds up OWASP Dep-Check): **\$0**

*(Costs only start if you choose to deploy to paid cloud infrastructure like AWS EKS/RDS, GKE, or AKS.)*

---

## 7. Complete Command Cheat Sheet

### Makefile & App
```powershell
make help                   # List all Makefile targets
make check-tools            # Verify installed CLIs
make env                    # Create .env from .env.example
make install                # npm ci inside app/
make lint                   # Run ESLint
make test                   # Run unit & API tests
make test-coverage          # Run tests + LCOV report
make ci-local               # Full local DevSecOps pipeline
```

### Docker Compose & Local Observability
```powershell
make up                     # Start App + Postgres + Prometheus + Grafana
make ps                     # Check service status
make logs                   # Follow API logs
make smoke                  # Test all 6 endpoints
make down                   # Stop stack (preserves DB volumes)
make sonarqube-up           # Start optional SonarQube (http://localhost:9000)
make sonarqube-down         # Stop SonarQube
```

### Security Scans (Dockerized)
```powershell
make scan-secrets           # Gitleaks secret scan
make scan-iac               # Trivy config scan
make scan-image             # Trivy image CVE scan
make sbom                   # Generate SPDX JSON SBOM
make scan-owasp             # OWASP Dependency-Check SCA
```

### Minikube, Terraform, Helm & Argo CD
```powershell
minikube start              # Resume cluster
minikube stop               # Stop cluster cleanly (keeps state)
make k8s-check              # Check context & node status
make tf-fmt / tf-validate / tf-plan / tf-apply
make helm-lint              # Lint dev / staging / prod overlays
make k8s-deploy-dev         # Manual Helm upgrade/install
make k8s-rollback-dev       # Helm rollback to previous revision
make argocd-apply           # Register Argo CD project & apps
make argocd-status          # Show Sync & Health status

# Browser access
kubectl port-forward -n taskflow-dev svc/taskflow-dev 8081:80   # http://127.0.0.1:8081
kubectl port-forward -n argocd svc/argocd-server 8443:443       # https://127.0.0.1:8443
```

### Disk & RAM Maintenance
```powershell
docker system df            # Inspect Docker disk usage
docker image prune -a       # Remove unused images (keeps volumes & code safe)
docker builder prune -a     # Clear Buildx cache
npm cache clean --force     # Clear npm cache
wsl --shutdown              # Free idle WSL2 RAM (stop Docker Desktop first)
```

---

## 8. Next Steps

1. **Re-run OWASP ZAP** against `sha-0f7e0c0` to confirm all 4 warnings are gone.
2. **Add optional GitHub secrets**: `SONAR_TOKEN` + `SONAR_HOST_URL` (live SAST) and `NVD_API_KEY` (live NVD CVE database).
3. **Practice production promotion**: update `values-staging.yaml` / `values-prod.yaml` to `sha-0f7e0c0` and trigger a manual sync in Argo CD for `taskflow-prod`.
4. **Add supply-chain signing**: sign images with **Cosign** and enforce signature verification via **Kyverno** / **OPA Gatekeeper**.
5. **Add external secrets**: replace placeholder DB passwords using **External Secrets Operator** or **Sealed Secrets**.
6. **Move to Cloud**: add `infra/terraform/environments/aws-eks/` (or GKE/AKS), set `postgres.enabled: false` with `externalDb.*`, and add `cert-manager` for automated Let's Encrypt TLS.
