output "triggers" {
  description = "Trigger settings and the build file each runs, by key."
  value = { for key, trigger in google_cloudbuild_trigger.this : key => {
    name            = trigger.name
    disabled        = trigger.disabled
    service_account = trigger.service_account
    repository      = one(trigger.repository_event_config).repository
    branch          = one(one(trigger.repository_event_config).push).branch
    tag             = one(one(trigger.repository_event_config).push).tag
    substitutions   = trigger.substitutions
    filename        = trigger.filename
  } }
}
