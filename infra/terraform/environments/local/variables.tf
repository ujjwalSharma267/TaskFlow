variable "kubeconfig_path" {
  description = "Path to kubeconfig file"
  type        = string
  default     = "~/.kube/config"
}

variable "kube_context" {
  description = "Kubernetes context to target (e.g., docker-desktop or kind-taskflow)"
  type        = string
  default     = "docker-desktop"
}

variable "app_namespaces" {
  description = "Application environment namespaces to create"
  type        = list(string)
  default     = ["taskflow-dev", "taskflow-staging", "taskflow-prod"]
}

variable "install_ingress_nginx" {
  description = "Install ingress-nginx controller via Helm"
  type        = bool
  default     = true
}

variable "install_argocd" {
  description = "Install Argo CD for GitOps continuous delivery"
  type        = bool
  default     = true
}

variable "install_monitoring" {
  description = "Install kube-prometheus-stack (Prometheus + Grafana)"
  type        = bool
  default     = true
}
