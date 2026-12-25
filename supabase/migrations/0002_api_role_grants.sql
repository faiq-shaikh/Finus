-- Allow the Supabase Data API roles to reach application objects.
-- Row Level Security remains responsible for restricting each user's rows.
GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- Anonymous requests may perform SELECT only. RLS policies require auth.uid()
-- to match the row owner, so anonymous requests cannot see user-owned records.
GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon;

-- Signed-in users need table privileges for CRUD; per-table RLS policies
-- still constrain these operations to the authenticated user's own records.
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated;

-- Apply the same defaults to future objects created by the migration owner.
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO authenticated;
