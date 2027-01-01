# Hands-On Learning Roadmap

Work through these phases in order. Do not jump straight to Argo CD — understanding each failure mode makes the later layers click.

## Phase 1 — App, Probes & Containers (Local)
1. Install Node dependencies & run checks:
   ```powershell
   cd app
   npm install
   npm run lint
   npm test
   ```
2. Start the full local stack:
   ```powershell
   Copy-Item .env.example .env
   docker compose up --build
   ```
3. **Experiment**: Stop the Postgres container (`docker compose stop postgres`) and refresh `http://localhost:3000/readyz` vs `/healthz`. Notice `/healthz` stays `200` (process alive) while `/readyz` flips to `503` (stop sending traffic).

## Phase 2 — Observability (Prometheus + Grafana)
1. Open `http://localhost:3001` (Grafana) → Dashboards → **TaskFlow API Overview**.
2. Generate traffic (create/toggle/delete tasks) and watch request rate, latency, and task counter update.
3. Stop Postgres for 1+ minute and check `http://localhost:9090/alerts` to see `TaskFlowDatabaseDown` transition from Pending to Firing.

## Phase 3 — DevSecOps Gates in CI
1. Initialize git, create a GitHub repository, and push your branch.
2. Inspect `.github/workflows/ci-devsecops.yml` and watch each job run:
   - **Gitleaks**: test it intentionally on a feature branch with a fake token string and verify the PR fails.
   - **OWASP Dependency-Check**: open the uploaded HTML report artifact. (Tip: add a free `NVD_API_KEY` repo secret to speed up NVD database downloads.)
   - **Trivy**: inspect both the IaC config scan and container image scan, plus the generated SPDX SBOM artifact.
   - **SonarQube**: run `docker compose --profile secops up -d sonarqube` (or use SonarCloud free tier), create a project key `taskflow-api`, and add `SONAR_HOST_URL` + `SONAR_TOKEN` repo secrets.
3. Update `deploy/helm/taskflow/values.yaml` with your real GHCR repository path (`ghcr.io/<user>/<repo>/taskflow-api`).

## Phase 4 — Local Kubernetes + Terraform Bootstrap
1. Enable Kubernetes in **Docker Desktop** (Settings → Kubernetes → Enable Kubernetes) **or** install `kind` and create a cluster (`kind create cluster --name taskflow`).
2. Verify cluster access:
   ```powershell
   kubectl cluster-info
   ```
3. Bootstrap platform add-ons with Terraform:
   ```powershell
   cd infra/terraform/environments/local
   Copy-Item terraform.tfvars.example terraform.tfvars
   terraform init
   terraform plan
   terraform apply
   ```
   (Set `kube_context` to your actual context from `kubectl config current-context`.)

## Phase 5 — Helm Chart & Production Behavior
1. Validate chart templates locally:
   ```powershell
   helm lint deploy/helm/taskflow -f deploy/helm/taskflow/values-dev.yaml
   helm template taskflow deploy/helm/taskflow -f deploy/helm/taskflow/values-prod.yaml
   ```
2. Deploy manually once before turning on GitOps so you understand what Helm creates:
   ```powershell
   helm upgrade --install taskflow-dev deploy/helm/taskflow -n taskflow-dev -f deploy/helm/taskflow/values.yaml -f deploy/helm/taskflow/values-dev.yaml --set image.tag=YOUR_TAG
   ```
3. Practice rolling updates, rollbacks (`helm rollback`), and viewing pod logs (`kubectl logs -n taskflow-dev -l app.kubernetes.io/name=taskflow`).

## Phase 6 — GitOps with Argo CD & OWASP ZAP
1. Update `repoURL` in `deploy/argocd/*.yaml` to your GitHub repo URL.
2. Apply the Argo CD project and apps:
   ```powershell
   kubectl apply -f deploy/argocd/project.yaml
   kubectl apply -f deploy/argocd/app-dev.yaml
   kubectl apply -f deploy/argocd/app-staging.yaml
   kubectl apply -f deploy/argocd/app-prod.yaml
   ```
3. Push a tiny UI/API change to `main`:
   - CI tests, scans, builds, pushes `sha-<short>`, and commits the updated tag in `values-dev.yaml`.
   - Argo CD detects the Git commit and rolls out `taskflow-dev` automatically!
   - Promote to `staging` by updating `values-staging.yaml`, and to `prod` by updating `values-prod.yaml` + manually syncing in Argo CD UI.
4. Trigger `.github/workflows/dast-owasp-zap.yml` against a reachable staging URL and inspect the ZAP report artifact.

## Suggested Real-World Upgrades Next
- Add database migration tool (e.g. `node-pg-migrate` or `flyway`) as a Helm pre-upgrade Job.
- Add External Secrets Operator or Sealed Secrets to remove placeholder DB passwords.
- Add Cosign image signing + Kubernetes admission verification (Kyverno / Gatekeeper).
- Add OpenTelemetry tracing (Tempo/Jaeger) and centralized logs (Loki).
