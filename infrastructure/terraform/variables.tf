variable "aws_region" {
  description = "AWS region."
  type        = string
  default     = "us-east-1"
}

variable "aws_access_key" {
  description = "Access key. Floci accepts any value; on AWS leave null and use the normal credential chain."
  type        = string
  default     = null
  sensitive   = true
}

variable "aws_secret_key" {
  description = "Secret key. Same rules as aws_access_key."
  type        = string
  default     = null
  sensitive   = true
}

variable "floci_endpoint" {
  description = "Floci URL (http://localhost:4566). Null means real AWS."
  type        = string
  default     = null
}

variable "connect_host_override" {
  description = "Host the apps should use for MySQL and the cache instead of the address AWS reports. Floci: \"localhost\". AWS: null."
  type        = string
  default     = null
}

# ---- MySQL (RDS) ----
variable "db_identifier" {
  type    = string
  default = "orderflow-db"
}

variable "db_name" {
  type    = string
  default = "orderflow"
}

variable "db_username" {
  type    = string
  default = "orderflow"
}

variable "db_password" {
  description = "Master password. Prefer TF_VAR_db_password; never commit a real one."
  type        = string
  sensitive   = true
}

variable "db_instance_class" {
  type    = string
  default = "db.t3.micro"
}

variable "db_allocated_storage" {
  type    = number
  default = 20
}

variable "db_subnet_group_name" {
  description = "AWS only. Floci does not need it."
  type        = string
  default     = null
}

variable "db_security_group_ids" {
  description = "AWS only. Floci does not need it."
  type        = list(string)
  default     = null
}

# ---- Cache (ElastiCache) ----
variable "cache_engine" {
  description = "Cache engine: \"valkey\" or \"redis\". The apps only need a Redis-protocol server."
  type        = string
  default     = "valkey"
}

variable "cache_cluster_id" {
  type    = string
  default = "orderflow-cache"
}

variable "cache_node_type" {
  type    = string
  default = "cache.t3.micro"
}

variable "cache_parameter_group_name" {
  description = "AWS requires one for the engine (e.g. default.valkey8 or default.redis7). Floci does not."
  type        = string
  default     = null
}

# ---- CloudWatch Logs ----
variable "app_log_group_name" {
  description = "CloudWatch log group the ADOT collector writes application logs to."
  type        = string
  default     = "/orderflow/api"
}

variable "app_log_retention_days" {
  type    = number
  default = 14
}

# ---- SQS ----
variable "queue_names" {
  description = "Work queues. Each also gets a dead-letter queue named <name>-dlq."
  type        = list(string)
  default     = ["inventory", "payment", "workflow", "notification"]
}

variable "queue_name_prefix" {
  type    = string
  default = "orderflow-"
}

variable "queue_visibility_timeout_seconds" {
  description = "Must exceed the worst-case processing time of one message."
  type        = number
  default     = 60
}

variable "queue_max_receive_count" {
  description = "Deliveries before a message moves to the DLQ."
  type        = number
  default     = 5
}
