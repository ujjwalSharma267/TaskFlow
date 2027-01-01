# Architecture & Production Flow

```mermaid
flowchart LR
    Dev["Developer Push / PR"] --> GH["GitHub Repo"]
    GH --> GL["Gitleaks<br/>(Secrets)"]
    GH --> Test["ESLint + Tests<br/>+ Coverage"]
    Test --> Sonar["SonarQube<br/>(SAST)"]
    GH --> OWASP["OWASP Dep-Check<br/>(SCA)"]
    GH --> IaC["Helm Lint + Terraform<br/>+ Trivy Config"]
    GL --> Build["Docker Multi-Stage<br/>Build + Trivy Image + SBOM"]
    Sonar --> Build
    OWASP --> Build
    IaC --> Build
    Build --> GHCR["GHCR Container Registry"]
    Build --> Bump["CI Updates values-dev.yaml<br/>(GitOps Commit)"]
    Bump --> Argo["Argo CD<br/>(Syncs Helm Chart)"]
    Argo --> K8s["Kubernetes Cluster<br/>(dev / staging / prod)"]
    GHCR --> K8s
    K8s --> ZAP["OWASP ZAP<br/>(DAST on Staging)"]
    K8s --> Prom["Prometheus + Alerts"]
    Prom --> Graf["Grafana Dashboard"]
```

## Security Controls Across Every Layer

| Layer | Control | Implementation |
| --- | --- | --- |
| Source control | Prevent leaked secrets | `security/.gitleaks.toml` + `secret-scan` CI job |
| Code quality & SAST | Catch bugs, smells, vulnerabilities | ESLint + SonarQube (`security/sonar-project.properties`) |
| Dependencies (SCA) | Block known high CVEs | OWASP Dependency-Check + Dependabot |
| Container | Minimize attack surface | Multi-stage Alpine, non-root `node`, `read_only`, `cap_drop: ALL`, Trivy gate, SPDX SBOM |
| IaC / Kubernetes | Enforce least privilege | `automountServiceAccountToken: false`, seccomp `RuntimeDefault`, NetworkPolicy, PDB, Trivy config scan |
| Runtime / DAST | Test running app | `helmet` headers, CSP, input validation, OWASP ZAP baseline workflow |
| Change control | Safe prod rollouts | Automated sync on `dev`/`staging`, manual sync on `prod` in Argo CD |

## Moving From Local to Cloud Later

This repository keeps cloud-specific pieces isolated so switching later is clean:
1. **Terraform**: add `infra/terraform/environments/aws-eks/` (or `gcp-gke/` / `azure-aks/`) reusing the same `platform-addons` module once the cluster exists.
2. **Database**: set `postgres.enabled: false` and fill `externalDb.*` to point at RDS / Cloud SQL / Azure Flexible Server.
3. **Secrets**: install External Secrets Operator (or Sealed Secrets) and set `existingSecretName` in `values-prod.yaml`.
4. **TLS**: install `cert-manager` and add TLS blocks under `ingress.tls`.
5. **Logs & Traces**: ship container stdout JSON logs to Loki/CloudWatch/OpenTelemetry Collector without changing app code.
