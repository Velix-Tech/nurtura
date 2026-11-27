-- Development/test only: creates the application login role.
-- In staging/production roles are created by infrastructure code with secrets from the secrets manager.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nurtura_app') THEN
    CREATE ROLE nurtura_app LOGIN PASSWORD 'nurtura_app_dev' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
  END IF;
END $$;
