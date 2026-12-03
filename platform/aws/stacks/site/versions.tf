terraform {
  required_version = ">= 1.10.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  # Partial configuration: see backend.hcl.example. The state bucket comes
  # from the bootstrap stack.
  backend "s3" {
    encrypt      = true
    use_lockfile = true
  }
}

# With no deploy_role_arn (the AWS apply workflow), the shared-infra account
# comes from the org stack's outputs and OpenTofu enters it through the
# organisation member role, as stacks/ci-runners does. No account id is
# written here.
data "terraform_remote_state" "org" {
  count   = var.deploy_role_arn == null && var.account_mode != "single" ? 1 : 0
  backend = "s3"
  config = {
    bucket = var.state_bucket
    key    = "org/terraform.tfstate"
    region = var.region
  }
}

locals {
  shared_infra_id     = try(data.terraform_remote_state.org[0].outputs.account_ids["shared-infra"], null)
  deploy_role_arn     = var.deploy_role_arn != null ? var.deploy_role_arn : (local.shared_infra_id == null ? null : "arn:aws:iam::${local.shared_infra_id}:role/${var.member_role_name}")
  allowed_account_ids = var.allowed_account_ids != null ? var.allowed_account_ids : (local.shared_infra_id == null ? null : [local.shared_infra_id])
}

provider "aws" {
  # CloudFront certificates and CloudFront-scoped WAF must be in us-east-1.
  region              = "us-east-1"
  allowed_account_ids = local.allowed_account_ids

  # Single-account mode without a role: the workflow's own credentials.
  dynamic "assume_role" {
    for_each = local.deploy_role_arn == null ? [] : [local.deploy_role_arn]
    content {
      role_arn     = assume_role.value
      session_name = "opentofu-site"
    }
  }

  default_tags {
    tags = {
      managed_by = "opentofu"
      stack      = "site"
      repo       = "oss-monorepo"
    }
  }
}
