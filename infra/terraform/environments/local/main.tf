module "platform_addons" {
  source = "../../modules/platform-addons"

  app_namespaces        = var.app_namespaces
  install_ingress_nginx = var.install_ingress_nginx
  install_argocd        = var.install_argocd
  install_monitoring    = var.install_monitoring
}
