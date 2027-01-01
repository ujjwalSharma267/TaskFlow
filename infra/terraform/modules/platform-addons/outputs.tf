output "namespaces" {
  description = "Managed application namespaces"
  value       = sort(keys(kubernetes_namespace.app))
}
