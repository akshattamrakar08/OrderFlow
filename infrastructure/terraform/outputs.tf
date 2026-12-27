# These outputs are the only thing the apps and Liquibase need from infrastructure.
# Map them to env vars (see README); nothing else is hardcoded in app code.

output "aws_endpoint_url" {
  description = "Set AWS_ENDPOINT_URL to this for Floci. Null on AWS."
  value       = var.floci_endpoint
}

output "db_host" {
  value = coalesce(var.connect_host_override, aws_db_instance.orderflow.address)
}

output "db_port" {
  value = aws_db_instance.orderflow.port
}

output "db_name" {
  value = aws_db_instance.orderflow.db_name
}

output "db_username" {
  value = aws_db_instance.orderflow.username
}

output "cache_host" {
  value = coalesce(var.connect_host_override, aws_elasticache_cluster.orderflow.cache_nodes[0].address)
}

output "cache_port" {
  value = aws_elasticache_cluster.orderflow.cache_nodes[0].port
}

output "app_log_group_name" {
  description = "Set APP_LOG_GROUP_NAME to this; the ADOT collector writes logs here."
  value       = aws_cloudwatch_log_group.app.name
}

output "queue_urls" {
  value = { for name, queue in aws_sqs_queue.main : name => queue.url }
}

output "dlq_urls" {
  value = { for name, queue in aws_sqs_queue.dlq : name => queue.url }
}

output "cognito_user_pool_id" {
  value = aws_cognito_user_pool.customers.id
}

output "cognito_client_id" {
  value = aws_cognito_user_pool_client.api.id
}

output "cognito_issuer" {
  description = "Token issuer. Floci serves it under its own endpoint; AWS under cognito-idp."
  value       = var.floci_endpoint != null ? "${var.floci_endpoint}/${aws_cognito_user_pool.customers.id}" : "https://cognito-idp.${var.aws_region}.amazonaws.com/${aws_cognito_user_pool.customers.id}"
}
