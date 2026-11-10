output "triggers" {
  description = "Trigger settings and inline build steps by key."
  value = { for key, trigger in google_cloudbuild_trigger.this : key => {
    name            = trigger.name
    disabled        = trigger.disabled
    service_account = trigger.service_account
    repository      = one(trigger.repository_event_config).repository
    branch          = one(one(trigger.repository_event_config).push).branch
    tag             = one(one(trigger.repository_event_config).push).tag
    substitutions   = trigger.substitutions
    inline_build    = trigger.filename == null && length(trigger.git_file_source) == 0
    timeout         = one(trigger.build).timeout
    logging         = one(one(trigger.build).options).logging
    step_ids        = [for step in one(trigger.build).step : step.id]
    steps = { for step in one(trigger.build).step : step.id => {
      name       = step.name
      entrypoint = step.entrypoint
      args       = step.args
      env        = step.env
      wait_for   = step.wait_for
      timeout    = step.timeout
      volumes    = [for volume in step.volumes : "${volume.name}:${volume.path}"]
    } }
  } }
}
