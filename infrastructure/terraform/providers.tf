# The only place that differs between Floci (local) and real AWS.
# Floci: set `floci_endpoint` (and test credentials). AWS: leave it null.
provider "aws" {
  region     = var.aws_region
  access_key = var.aws_access_key
  secret_key = var.aws_secret_key

  skip_credentials_validation = var.floci_endpoint != null
  skip_requesting_account_id  = var.floci_endpoint != null
  skip_metadata_api_check     = var.floci_endpoint != null

  dynamic "endpoints" {
    for_each = var.floci_endpoint != null ? [var.floci_endpoint] : []
    content {
      iam            = endpoints.value
      sts            = endpoints.value
      sqs            = endpoints.value
      rds            = endpoints.value
      elasticache    = endpoints.value
      cloudwatchlogs = endpoints.value
      cognitoidp     = endpoints.value
    }
  }
}
