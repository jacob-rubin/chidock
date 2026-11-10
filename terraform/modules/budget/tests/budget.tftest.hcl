mock_provider "google" {}

variables {
  billing_account_id   = "000000-000000-000000"
  display_name         = "chidock-dev"
  project_number       = "111111111111"
  amount_usd           = 25
  notification_channel = "projects/chidock-dev-abcd/notificationChannels/1234567890"
}

run "sets_the_environment_budget" {
  assert {
    condition = (
      google_billing_budget.this.billing_account == "000000-000000-000000" &&
      google_billing_budget.this.display_name == "chidock-dev" &&
      one(google_billing_budget.this.budget_filter).calendar_period == "MONTH" &&
      try(one(google_billing_budget.this.budget_filter).projects == toset(["projects/111111111111"]) &&
        one(one(google_billing_budget.this.amount).specified_amount).currency_code == "USD" &&
      one(one(google_billing_budget.this.amount).specified_amount).units == "25", false)
    )
    error_message = "The budget is USD 25 and filters only this project number."
  }
  assert {
    condition = (
      toset([for rule in google_billing_budget.this.threshold_rules : rule.threshold_percent]) == toset([0.5, 0.9, 1.0]) &&
      try(one(google_billing_budget.this.all_updates_rule).monitoring_notification_channels == tolist([var.notification_channel]) &&
      one(google_billing_budget.this.all_updates_rule).disable_default_iam_recipients == false, false)
    )
    error_message = "Alerts go out at 50, 90, and 100 percent to the channel and default billing recipients."
  }
}
