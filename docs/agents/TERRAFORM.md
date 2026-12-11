# Terraform

Read this before writing or editing Terraform. It applies to modules, roots, and tests.

## No state-preservation blocks

Do not use `removed`, `moved`, or `import` blocks. Destroying and recreating infrastructure is acceptable. Do not add those blocks to keep an existing address, avoid a recreate, or forget a resource instead of destroying it.

## No remote state as inputs

Do not read `terraform_remote_state` to supply a variable, local, or module input. Hardcode the string, or take the value from a local or a module output.

## Readable over DRY

Prefer Terraform that is easy to read over Terraform that is compact. Repeat a literal or a small block when a loop, merge, or shared abstraction makes the configuration harder to follow.

`for_each` over a static list of strings or values is fine. Use it when each item is the same resource with one field changing, such as a set of names or a set of numbers.

## No comments

Do not put comments in Terraform files (`.tf` or `.tftest.hcl`). The configuration has to be readable without them. Leave generated `.terraform.lock.hcl` files alone.

## One locals block

Use at most one `locals` block in a file. Put every local in that block.
