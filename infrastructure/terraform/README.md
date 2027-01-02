# Infrastructure (Terraform)

Creates everything that is AWS-dependent: **MySQL** (RDS), **Valkey** (ElastiCache; the engine is the `cache_engine` variable, default `valkey`) and the **SQS queues with dead-letter queues**. Locally these run inside **Floci**, an AWS emulator. Moving to real AWS means changing variables here, not application code.

## What gets created

| Resource                                            | Local result                                                                                                                                                                                     |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `aws_db_instance` (MySQL 8.0)                       | `localhost:7001`, database `orderflow`                                                                                                                                                           |
| `aws_elasticache_cluster` (Valkey)                  | `localhost:6379`                                                                                                                                                                                 |
| `aws_cloudwatch_log_group`                          | `/orderflow/api`, where the ADOT collector writes application logs                                                                                                                               |
| `aws_cognito_user_pool` + client + `customer` group | Customer sign-in at `localhost:4566`: the email as the username (Cognito sends no messages: the API emails the confirmation code), password flow, 60-minute access tokens, 30-day refresh tokens |
| `aws_sqs_queue` x4 + 4 DLQs                         | `orderflow-inventory`, `-payment`, `-workflow`, `-notification` and `<name>-dlq`, redrive after 5 receives                                                                                                        |

IAM roles and policies are not defined yet.

## Prerequisites

- Docker (with Compose)
- Terraform >= 1.6 (or OpenTofu)

## Start locally

1. From the repository root, start Floci (it starts the MySQL and Valkey containers itself):

   ```bash
   docker compose up -d
   ```

2. Create the resources:

   ```bash
   cd infrastructure/terraform
   terraform init
   terraform apply -var-file=floci.tfvars
   ```

3. Read the connection details:

   ```bash
   terraform output
   ```

   MySQL reports `available` slightly before it accepts connections. If a client is refused right after `apply`, wait a few seconds and retry.

## Outputs → app configuration

| Output                                         | Used for                                       |
| ---------------------------------------------- | ---------------------------------------------- |
| `aws_endpoint_url`                             | `AWS_ENDPOINT_URL` (Floci only; `null` on AWS) |
| `db_host`, `db_port`, `db_name`, `db_username` | Database settings (see the table below)        |
| `cache_host`, `cache_port`                     | Valkey client                                  |
| `queue_urls`, `dlq_urls`                       | SQS producers and consumers                    |
| `app_log_group_name`                           | `APP_LOG_GROUP_NAME` for the ADOT collector    |

Apps read these through environment variables. No host, port or queue URL is hardcoded in application code.

| Terraform output           | `.env` variable            |
| -------------------------- | -------------------------- |
| `db_host`, `db_port`       | `DB_HOST`, `DB_PORT`       |
| `db_name`                  | `DB_NAME`                  |
| `cache_host`, `cache_port` | `CACHE_HOST`, `CACHE_PORT` |
| `cognito_user_pool_id`     | `COGNITO_USER_POOL_ID`     |
| `cognito_client_id`        | `COGNITO_CLIENT_ID`        |
| `cognito_issuer`           | `COGNITO_ISSUER`           |

`db_username` and the `db_password` variable are the RDS **admin** account. They go in `DB_ADMIN_USER` and `DB_ADMIN_PASSWORD` and are used only to create the other database users by hand. The apps use the separate CRUD user (`DB_USER`, `DB_PASSWORD`) that script creates.

## Stop and reset

```bash
terraform destroy -var-file=floci.tfvars
docker compose down
```

Floci keeps nothing between restarts. After `docker compose down` and `up`, the Terraform state no longer matches reality. Delete the stale state, then apply again:

```bash
rm -f terraform.tfstate terraform.tfstate.backup
terraform apply -var-file=floci.tfvars
```

## Switch to real AWS

1. Copy `aws.tfvars.example` to `aws.tfvars` and fill in the subnet group, security groups and parameter group.
2. Use normal AWS credentials (profile or environment). Do not set `floci_endpoint` or `connect_host_override`.
3. Pass the password through the environment, then apply:

   ```bash
   export TF_VAR_db_password='...'
   terraform apply -var-file=aws.tfvars
   ```

Nothing else changes: `providers.tf` only adds the custom endpoints when `floci_endpoint` is set.

## Files

| File                                 | Purpose                                             |
| ------------------------------------ | --------------------------------------------------- |
| `versions.tf`, `providers.tf`        | Terraform and provider setup, Floci endpoint switch |
| `variables.tf`                       | All inputs                                          |
| `rds.tf`, `elasticache.tf`, `sqs.tf` | Resources                                           |
| `outputs.tf`                         | Values the apps consume                             |
| `floci.tfvars`                       | Local values (test credentials only)                |
| `aws.tfvars.example`                 | Template for AWS values                             |
