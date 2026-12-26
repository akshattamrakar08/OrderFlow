resource "aws_elasticache_cluster" "orderflow" {
  cluster_id           = var.cache_cluster_id
  engine               = var.cache_engine
  node_type            = var.cache_node_type
  num_cache_nodes      = 1
  port                 = 6379
  parameter_group_name = var.cache_parameter_group_name
}
