mock_provider "google" {}

variables {
  project_id          = "chidock-dev-abcd"
  region              = "us-central1"
  instance_name       = "chidock-dev"
  deletion_protection = false
  labels              = { app = "chidock", env = "dev" }
  iam_service_accounts = {
    api     = "chidock-api@chidock-dev-abcd.iam.gserviceaccount.com"
    refresh = "chidock-refresh@chidock-dev-abcd.iam.gserviceaccount.com"
  }
  owner_email = "database-user@example.com"
}

run "instance_contract" {
  assert {
    condition = (
      google_sql_database_instance.this.project == "chidock-dev-abcd" &&
      google_sql_database_instance.this.name == "chidock-dev" &&
      google_sql_database_instance.this.region == "us-central1" &&
      google_sql_database_instance.this.database_version == "POSTGRES_18" &&
      google_sql_database_instance.this.deletion_protection == false &&
      google_sql_database_instance.this.settings[0].tier == "db-f1-micro" &&
      google_sql_database_instance.this.settings[0].edition == "ENTERPRISE" &&
      google_sql_database_instance.this.settings[0].disk_type == "PD_SSD" &&
      google_sql_database_instance.this.settings[0].disk_size == 10 &&
      google_sql_database_instance.this.settings[0].disk_autoresize &&
      google_sql_database_instance.this.settings[0].availability_type == "ZONAL" &&
      google_sql_database_instance.this.settings[0].backup_configuration[0].enabled &&
      google_sql_database_instance.this.settings[0].backup_configuration[0].start_time == "08:00" &&
      google_sql_database_instance.this.settings[0].backup_configuration[0].point_in_time_recovery_enabled == false &&
      google_sql_database_instance.this.settings[0].ip_configuration[0].ipv4_enabled &&
      google_sql_database_instance.this.settings[0].ip_configuration[0].ssl_mode == "ENCRYPTED_ONLY" &&
      length(google_sql_database_instance.this.settings[0].ip_configuration[0].authorized_networks) == 0 &&
      one(google_sql_database_instance.this.settings[0].database_flags).name == "cloudsql.iam_authentication" &&
      one(google_sql_database_instance.this.settings[0].database_flags).value == "on"
    )
    error_message = "The instance must match the fixed low-cost PostgreSQL 18 and IAM contract."
  }
}

run "database_and_iam_users" {
  assert {
    condition = (
      google_sql_database.this.name == "chidock" &&
      google_sql_user.iam["api"].name == "chidock-api@chidock-dev-abcd.iam" &&
      google_sql_user.iam["refresh"].name == "chidock-refresh@chidock-dev-abcd.iam" &&
      google_sql_user.iam["api"].type == "CLOUD_IAM_SERVICE_ACCOUNT" &&
      google_sql_user.iam["refresh"].type == "CLOUD_IAM_SERVICE_ACCOUNT" &&
      google_sql_user.iam["api"].database_roles == null &&
      google_sql_user.iam["refresh"].database_roles == null
    )
    error_message = "Create chidock and IAM users whose names omit the service-account domain suffix. Workload users are not superusers."
  }
  assert {
    condition = (
      google_sql_user.owner.project == "chidock-dev-abcd" &&
      google_sql_user.owner.instance == "chidock-dev" &&
      google_sql_user.owner.name == "database-user@example.com" &&
      google_sql_user.owner.type == "CLOUD_IAM_USER" &&
      toset(google_sql_user.owner.database_roles) == toset(["cloudsqlsuperuser"])
    )
    error_message = "Create one IAM database superuser, named by the owner's full email."
  }
  assert {
    condition = (
      output.connection_name == google_sql_database_instance.this.connection_name &&
      output.iam_user_names == {
        api     = "chidock-api@chidock-dev-abcd.iam"
        refresh = "chidock-refresh@chidock-dev-abcd.iam"
      }
    )
    error_message = "Expose connection settings without exposing credentials."
  }
}
