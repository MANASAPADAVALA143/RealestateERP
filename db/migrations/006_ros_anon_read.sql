-- Migration 006: anon SELECT on ros tables
-- Temporary until Phase 5.D2 (Supabase email/password auth).
-- Once users are in estatecfo.user_workspaces, drop these and rely on has_access().

CREATE POLICY vend_anon_select ON ros.vendors
  FOR SELECT TO anon USING (true);

CREATE POLICY mr_anon_select ON ros.maintenance_requests
  FOR SELECT TO anon USING (true);

CREATE POLICY prop_anon_select ON ros.properties
  FOR SELECT TO anon USING (true);

CREATE POLICY bld_anon_select ON ros.buildings
  FOR SELECT TO anon USING (true);

CREATE POLICY unit_anon_select ON ros.units
  FOR SELECT TO anon USING (true);
