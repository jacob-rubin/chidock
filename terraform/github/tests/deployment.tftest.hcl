mock_provider "github" {}

run "configures_both_deployment_environments" {
  command = plan

  assert {
    condition = toset(keys(github_repository_environment.deploy)) == toset(["development", "production"]) && alltrue([
      for name, environment in github_repository_environment.deploy :
      environment.environment == name &&
      environment.repository == "chidock" &&
      environment.deployment_branch_policy[0].custom_branch_policies &&
      !environment.deployment_branch_policy[0].protected_branches
    ])
    error_message = "Both environments use explicit deployment policies."
  }

  assert {
    condition = alltrue([
      for name, policy in github_repository_environment_deployment_policy.main :
      policy.environment == name && policy.branch_pattern == "main" && policy.tag_pattern == null
    ])
    error_message = "Both environments accept deployments from main only."
  }

  assert {
    condition = toset(keys(github_actions_environment_variable.deploy)) == toset(flatten([
      for environment in ["development", "production"] : [
        for name in ["GCP_PROJECT_ID", "FIREBASE_IOS_APP_ID", "APPCHECK_SIGNER_SA", "WIF_PROVIDER", "DEPLOYER_SA"] : "${environment}/${name}"
      ]
    ]))
    error_message = "Each environment sets every variable its deploy job reads."
  }

  assert {
    condition = alltrue([
      for key, variable in github_actions_environment_variable.deploy :
      key == "${variable.environment}/${variable.variable_name}" && length(variable.value) > 0
    ])
    error_message = "Every key must match the target environment and name and have a value."
  }
}
