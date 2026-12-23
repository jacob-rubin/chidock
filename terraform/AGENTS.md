# Terraform

Read this before writing or editing Terraform. It applies to modules, roots, and tests.

Read [guardrails](../docs/agents/GUARDRAILS.md) and [deployment](../docs/agents/DEPLOYMENT.md). No on/off toggles. A person reviews live plans and applies changes. Use [credential-free checks](README.md#credential-free-validation) from the repo root. See TD-02 through TD-06 and TD-32 through TD-35 in [technical decisions](../docs/TECHNICAL_DECISIONS.md).

## No state-preservation blocks

Do not use `removed`, `moved`, or `import` blocks. Destroying and recreating infrastructure is acceptable. Do not add those blocks to keep an existing address, avoid a recreate, or forget a resource instead of destroying it.

## No remote state as inputs

Do not read `terraform_remote_state` to supply a variable, local, or module input. Hardcode the string, or take the value from a local or a module output.

## Readable over DRY

Prefer Terraform that is easy to read over Terraform that is compact. Repeat a literal or a small block when a loop, merge, or shared abstraction makes the configuration harder to follow.

`for_each` over a static list of strings or values is fine. Use it when each item is the same resource with one field changing, such as a set of names or a set of numbers.

## Module boundaries

Use a module when several callers share it or when related resources need their own interface and tests. Put simple resources with one caller in a file named for their purpose, like `modules/environment/scheduler.tf`.

Declare common runtime resources in `modules/environment`. Keep settings that differ between dev and prod in each root. Put dev CLI resources in `dev/cli-deploy.tf`.

Keep IAM grants near the resources or identities they concern. Use stable keys for repeated grants with the same role and scope. Keep different privileges visible, especially the dev writer and prod reader grants. Use resource references for ordering and keep explicit dependencies for prerequisites the values do not express.

When resource addresses change, update the mocked tests and document the expected replacements and rollout risks in `terraform/README.md`. A person reviews live plans and applies them.

## No comments

Do not put comments in Terraform files (`.tf` or `.tftest.hcl`). The configuration has to be readable without them. Leave generated `.terraform.lock.hcl` files alone.

## One locals block

Use at most one `locals` block in a file. Put every local in that block.
