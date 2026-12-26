locals {
  queues = toset(var.queue_names)
}

resource "aws_sqs_queue" "dlq" {
  for_each = local.queues

  name = "${var.queue_name_prefix}${each.key}-dlq"
}

resource "aws_sqs_queue" "main" {
  for_each = local.queues

  name                       = "${var.queue_name_prefix}${each.key}"
  visibility_timeout_seconds = var.queue_visibility_timeout_seconds

  redrive_policy = jsonencode({
    deadLetterTargetArn = aws_sqs_queue.dlq[each.key].arn
    maxReceiveCount     = var.queue_max_receive_count
  })
}
