CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS snapshots (
  station_id    text PRIMARY KEY,
  name          text NOT NULL,
  location      geography(Point, 4326) NOT NULL,
  capacity      integer NOT NULL,
  bikes         integer NOT NULL,
  ebikes        integer NOT NULL,
  docks         integer NOT NULL,
  is_renting    boolean NOT NULL,
  is_returning  boolean NOT NULL,
  last_reported timestamptz,
  fetched_at    timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS snapshots_location_idx ON snapshots USING GIST (location);

CREATE TABLE IF NOT EXISTS history (
  station_id    text NOT NULL,
  fetched_at    timestamptz NOT NULL,
  bikes         integer NOT NULL,
  ebikes        integer NOT NULL,
  docks         integer NOT NULL,
  is_renting    boolean NOT NULL,
  is_returning  boolean NOT NULL,
  PRIMARY KEY (station_id, fetched_at)
);

GRANT SELECT ON snapshots TO :"api_user";
GRANT SELECT, INSERT, UPDATE ON snapshots TO :"refresh_user";
GRANT INSERT ON history TO :"refresh_user";

DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'jacob.rubin18@gmail.com') THEN
    EXECUTE 'GRANT ALL ON ALL TABLES IN SCHEMA public TO "jacob.rubin18@gmail.com"';
    EXECUTE 'ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO "jacob.rubin18@gmail.com"';
  END IF;
END
$do$;
