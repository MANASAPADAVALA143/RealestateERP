-- Seed 005: ros schema — 5 properties, 11 buildings, ~179 units, 5 vendors
-- workspace_id = 'meridian-ventures' (matches DEFAULT_TENANT in src/integrations/service/master.ts)
-- Runs as postgres (bypasses RLS).  Safe to re-run: all statements use ON CONFLICT DO NOTHING.

-- ── 0. Ensure workspace exists ────────────────────────────────────────────────
INSERT INTO estatecfo.workspaces (id)
VALUES ('meridian-ventures')
ON CONFLICT DO NOTHING;

-- ── 1. Properties ─────────────────────────────────────────────────────────────
INSERT INTO ros.properties
  (id, workspace_id, name, address, city, state, property_type,
   total_area_sqft, market_value, entity_id, created_at, updated_at)
VALUES
  ('PROP-001','meridian-ventures','Greenview Residences',
   'Plot 42, Banjara Hills','Hyderabad','Telangana','Apartment Complex',
   110000, 130000000,'GNV-RE',
   '2019-04-15 10:00:00+00','2026-10-01 08:00:00+00'),
  ('PROP-002','meridian-ventures','Skyline Commercial Tower',
   'Road No. 1, HITEC City','Hyderabad','Telangana','Office Building',
   95000, 310000000,'GNV-RE',
   '2020-01-10 10:00:00+00','2026-10-01 08:00:00+00'),
  ('PROP-003','meridian-ventures','Sunset Villas',
   'Survey No. 112, Gachibowli','Hyderabad','Telangana','Villa Complex',
   48000, 240000000,'GNV-PROP',
   '2021-07-20 10:00:00+00','2026-10-01 08:00:00+00'),
  ('PROP-004','meridian-ventures','Metro Retail Plaza',
   'Main Road, Kukatpally','Hyderabad','Telangana','Shopping Center',
   38000, 115000000,'GNV-PROP',
   '2022-03-05 10:00:00+00','2026-10-01 08:00:00+00'),
  ('PROP-005','meridian-ventures','Industrial Logistics Hub',
   'IDA Bollaram, Medak Road','Hyderabad','Telangana','Warehouse Complex',
   75000,  72000000,'GNV-INFRA',
   '2023-01-12 10:00:00+00','2026-10-01 08:00:00+00')
ON CONFLICT DO NOTHING;

-- ── 2. Buildings ──────────────────────────────────────────────────────────────
INSERT INTO ros.buildings
  (id, workspace_id, property_id, name, floors, created_at)
VALUES
  ('BLD-001','meridian-ventures','PROP-001','Tower A',         10,'2020-01-01 00:00:00+00'),
  ('BLD-002','meridian-ventures','PROP-001','Tower B',         10,'2020-01-01 00:00:00+00'),
  ('BLD-003','meridian-ventures','PROP-002','Main Tower',      15,'2021-01-01 00:00:00+00'),
  ('BLD-004','meridian-ventures','PROP-003','Villa Block A',    2,'2022-01-01 00:00:00+00'),
  ('BLD-005','meridian-ventures','PROP-003','Villa Block B',    2,'2022-01-01 00:00:00+00'),
  ('BLD-006','meridian-ventures','PROP-003','Villa Block C',    2,'2022-01-01 00:00:00+00'),
  ('BLD-007','meridian-ventures','PROP-003','Villa Block D',    2,'2022-01-01 00:00:00+00'),
  ('BLD-008','meridian-ventures','PROP-004','Ground + First Floor',2,'2023-01-01 00:00:00+00'),
  ('BLD-009','meridian-ventures','PROP-005','Warehouse 1',      1,'2023-01-01 00:00:00+00'),
  ('BLD-010','meridian-ventures','PROP-005','Warehouse 2',      1,'2023-01-01 00:00:00+00'),
  ('BLD-011','meridian-ventures','PROP-005','Warehouse 3',      1,'2024-01-01 00:00:00+00')
ON CONFLICT DO NOTHING;

-- ── 3. Vendors ────────────────────────────────────────────────────────────────
INSERT INTO ros.vendors
  (id, workspace_id, name, category, phone, email, status, created_at)
VALUES
  ('VND-001','meridian-ventures','Cooltech Services Pvt Ltd','HVAC',
   '9876500010','service@cooltech.com','Active','2022-01-01 00:00:00+00'),
  ('VND-002','meridian-ventures','AquaFix Solutions','Plumbing',
   '9876500011','info@aquafix.in','Active','2022-03-01 00:00:00+00'),
  ('VND-003','meridian-ventures','Bright Spark Electricals','Electrical',
   '9876500012','work@brightspark.com','Active','2021-06-01 00:00:00+00'),
  ('VND-004','meridian-ventures','Buildcare Civil Works','Civil',
   '9876500013','projects@buildcare.in','Active','2022-08-01 00:00:00+00'),
  ('VND-005','meridian-ventures','ColourPro Painters','Painting',
   '9876500014','colourpro@gmail.com','Active','2023-02-01 00:00:00+00')
ON CONFLICT DO NOTHING;

-- ── 4. Units ──────────────────────────────────────────────────────────────────
-- Generated deterministically to match data.ts patterns.
-- Occupancy: residential ~87%, commercial ~80%, retail ~75%, warehouse ~70%.
-- unit_type mapped: 1/2/3BHK/Villa → 'Residential', Office/Retail/Warehouse → 'Commercial'.
-- status mapped: Occupied → 'Occupied', Available → 'Vacant'.

DO $$
DECLARE
  ws          text    := 'meridian-ventures';
  f           int;
  u           int;
  bi          int;
  num         int;
  uid         text;
  areas       int[]   := ARRAY[1150, 1150, 1600, 750];
  rents       int[]   := ARRAY[28000, 28000, 42000, 18000];
  wh_counts   int[]   := ARRAY[6, 6, 4];
  wh_blds     text[]  := ARRAY['BLD-009','BLD-010','BLD-011'];
  wh_max      int;
  occ         boolean;
BEGIN

  -- BLD-001 Tower A: 10 floors × 4 = 40 units  UNIT-0001..0040
  num := 1;
  FOR f IN 1..10 LOOP
    FOR u IN 0..3 LOOP
      uid  := 'UNIT-' || lpad(num::text, 4, '0');
      occ  := (num % 8 <> 0);  -- ~87% occupied
      INSERT INTO ros.units
        (id, workspace_id, property_id, building_id, unit_number, floor,
         area_sqft, unit_type, status, monthly_rent, created_at, updated_at)
      VALUES
        (uid, ws, 'PROP-001', 'BLD-001',
         f::text || '0' || (u+1)::text,
         f, areas[u+1], 'Residential',
         CASE WHEN occ THEN 'Occupied' ELSE 'Vacant' END,
         CASE WHEN occ THEN rents[u+1] ELSE 0 END,
         '2020-06-01 00:00:00+00', '2026-10-01 00:00:00+00')
      ON CONFLICT DO NOTHING;
      num := num + 1;
    END LOOP;
  END LOOP;

  -- BLD-002 Tower B: 10 floors × 4 = 40 units  UNIT-0041..0080
  num := 41;
  FOR f IN 1..10 LOOP
    FOR u IN 0..3 LOOP
      uid  := 'UNIT-' || lpad(num::text, 4, '0');
      occ  := (num % 8 <> 0);
      INSERT INTO ros.units
        (id, workspace_id, property_id, building_id, unit_number, floor,
         area_sqft, unit_type, status, monthly_rent, created_at, updated_at)
      VALUES
        (uid, ws, 'PROP-001', 'BLD-002',
         f::text || '0' || (u+1)::text,
         f, areas[u+1], 'Residential',
         CASE WHEN occ THEN 'Occupied' ELSE 'Vacant' END,
         CASE WHEN occ THEN rents[u+1] ELSE 0 END,
         '2020-06-01 00:00:00+00', '2026-10-01 00:00:00+00')
      ON CONFLICT DO NOTHING;
      num := num + 1;
    END LOOP;
  END LOOP;

  -- BLD-003 Main Tower: 15 floors × 3 = 45 units  UNIT-0201..0245
  FOR f IN 1..15 LOOP
    FOR u IN 1..3 LOOP
      num := (f-1)*3 + u + 200;
      uid := 'UNIT-' || lpad(num::text, 4, '0');
      occ := (num % 5 <> 0);  -- ~80% occupied
      INSERT INTO ros.units
        (id, workspace_id, property_id, building_id, unit_number, floor,
         area_sqft, unit_type, status, monthly_rent, created_at, updated_at)
      VALUES
        (uid, ws, 'PROP-002', 'BLD-003',
         f::text || 'F-' || lpad(u::text, 2, '0'),
         f,
         CASE u WHEN 1 THEN 2200 WHEN 2 THEN 1800 ELSE 3500 END,
         'Commercial',
         CASE WHEN occ THEN 'Occupied' ELSE 'Vacant' END,
         CASE WHEN occ THEN
           CASE u WHEN 1 THEN 110000 WHEN 2 THEN 90000 ELSE 175000 END
         ELSE 0 END,
         '2021-03-01 00:00:00+00', '2026-10-01 00:00:00+00')
      ON CONFLICT DO NOTHING;
    END LOOP;
  END LOOP;

  -- BLD-008 Retail: 32 units  UNIT-0301..0332
  FOR u IN 1..32 LOOP
    num  := u + 300;
    uid  := 'UNIT-' || lpad(num::text, 4, '0');
    occ  := (u % 4 <> 0);  -- ~75% occupied
    INSERT INTO ros.units
      (id, workspace_id, property_id, building_id, unit_number, floor,
       area_sqft, unit_type, status, monthly_rent, created_at, updated_at)
    VALUES
      (uid, ws, 'PROP-004', 'BLD-008',
       CASE WHEN u <= 16 THEN 'G-' ELSE 'F1-' END || lpad(u::text, 2, '0'),
       CASE WHEN u <= 16 THEN 0 ELSE 1 END,
       400 + ((num * 37) % 601),   -- deterministic pseudo-random area 400–1000
       'Commercial',
       CASE WHEN occ THEN 'Occupied' ELSE 'Vacant' END,
       CASE WHEN occ THEN 45000 + ((num * 73) % 25001) ELSE 0 END,
       '2023-04-01 00:00:00+00', '2026-10-01 00:00:00+00')
    ON CONFLICT DO NOTHING;
  END LOOP;

  -- BLD-009/010/011 Warehouses: 6+6+4 = 16 units  UNIT-0401..0416
  num := 400;
  FOR bi IN 1..3 LOOP
    wh_max := wh_counts[bi];
    FOR u IN 1..wh_max LOOP
      num := num + 1;
      uid := 'UNIT-' || lpad(num::text, 4, '0');
      occ := (num % 10 < 7);  -- ~70% occupied
      INSERT INTO ros.units
        (id, workspace_id, property_id, building_id, unit_number, floor,
         area_sqft, unit_type, status, monthly_rent, created_at, updated_at)
      VALUES
        (uid, ws, 'PROP-005',
         wh_blds[bi],
         'WH-' || lpad(u::text, 2, '0'),
         0,
         5000 + ((num * 97) % 5001),
         'Commercial',
         CASE WHEN occ THEN 'Occupied' ELSE 'Vacant' END,
         CASE WHEN occ THEN 85000 + ((num * 61) % 65001) ELSE 0 END,
         '2023-06-01 00:00:00+00', '2026-10-01 00:00:00+00')
      ON CONFLICT DO NOTHING;
    END LOOP;
  END LOOP;

  -- BLD-004 Villas Block A: 6 units  UNIT-V01A..V06A
  FOR u IN 1..6 LOOP
    uid := 'UNIT-V' || lpad(u::text, 2, '0') || 'A';
    occ := (u <= 5);
    INSERT INTO ros.units
      (id, workspace_id, property_id, building_id, unit_number, floor,
       area_sqft, unit_type, status, monthly_rent, created_at, updated_at)
    VALUES
      (uid, ws, 'PROP-003', 'BLD-004',
       'VA-' || lpad(u::text, 2, '0'),
       CASE WHEN u <= 3 THEN 0 ELSE 1 END,
       2800, 'Residential',
       CASE WHEN occ THEN 'Occupied' ELSE 'Vacant' END,
       CASE WHEN occ THEN 95000 ELSE 0 END,
       '2022-04-01 00:00:00+00', '2026-10-01 00:00:00+00')
    ON CONFLICT DO NOTHING;
  END LOOP;

END $$;

-- ── 5. Exit criteria check ────────────────────────────────────────────────────
SELECT 'properties' AS table_name, count(*) AS rows FROM ros.properties WHERE workspace_id = 'meridian-ventures'
UNION ALL
SELECT 'buildings',  count(*) FROM ros.buildings  WHERE workspace_id = 'meridian-ventures'
UNION ALL
SELECT 'vendors',    count(*) FROM ros.vendors     WHERE workspace_id = 'meridian-ventures'
UNION ALL
SELECT 'units',      count(*) FROM ros.units       WHERE workspace_id = 'meridian-ventures';
-- Expected: properties=5, buildings=11, vendors=5, units=179
