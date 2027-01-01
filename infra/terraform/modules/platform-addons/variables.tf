variable "app_namespaces" {
  description = "Application namespaces to manage"
  type        = list(string)
}

variable "install_ingress_nginx" {
  description = "Toggle ingress-nginx release"
  type        = bool
  default     = true
}

variable "install_argocd" {
  description = "Toggle Argo CD release"
  type        = bool
  default     = true
}

variable "install_monitoring" {
  description = "Toggle kube-prometheus-stack release"
  type        = bool
  default     = true
}
