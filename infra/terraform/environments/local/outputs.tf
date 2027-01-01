output "namespaces" {
  description = "Created application namespaces"
  value       = module.platform_addons.namespaces
}

output "argocd_port_forward" {
  description = "Command to access Argo CD UI locally"
  value       = "kubectl port-forward svc/argocd-server -n argocd 8443:443"
}

output "grafana_port_forward" {
  description = "Command to access Grafana UI locally"
  value       = "kubectl port-forward svc/kube-prometheus-stack-grafana -n monitoring 3001:80"
}
