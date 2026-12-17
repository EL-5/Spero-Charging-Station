-- 0007 — the vehicle catalogue.
--
-- The garage screen asks a driver to pick their car, and until now the
-- catalogue held exactly one row. These are the electric cars actually
-- imported into Ghana: Chinese and European models through the usual
-- dealer and grey-import routes.
--
-- Two of them cannot use a single bay in the estate, and that is deliberate.
-- Every SPERO bay is CCS2. A Nissan Leaf is CHAdeMO and a Renault Zoe is AC
-- Type 2 only, so a driver who picks one must be told plainly that this
-- network will not charge their car — a thing the product has to say, and
-- therefore a thing the catalogue has to be able to express.
--
-- usable_kwh is the usable pack, not the gross figure the brochure prints.
-- km_per_kwh is a real-world average, not a WLTP number: it feeds the range
-- estimate a driver sees while charging, and an optimistic one there is worse
-- than none.

insert into public.vehicle_catalogue (make, model, standard, usable_kwh, km_per_kwh)
select * from (values
  ('BYD',           'Dolphin',           'CCS2'::connector_standard, 44.9, 6.5),
  ('BYD',           'Seal',              'CCS2'::connector_standard, 82.5, 5.8),
  ('Tesla',         'Model 3 Long Range','CCS2'::connector_standard, 75.0, 6.2),
  ('Tesla',         'Model Y Long Range','CCS2'::connector_standard, 75.0, 5.7),
  ('Hyundai',       'Kona Electric',     'CCS2'::connector_standard, 64.0, 6.3),
  ('Hyundai',       'Ioniq 5',           'CCS2'::connector_standard, 77.4, 5.4),
  ('Kia',           'Niro EV',           'CCS2'::connector_standard, 64.8, 6.1),
  ('Kia',           'EV6',               'CCS2'::connector_standard, 77.4, 5.6),
  ('MG',            'ZS EV',             'CCS2'::connector_standard, 50.3, 5.5),
  ('MG',            'MG4',               'CCS2'::connector_standard, 61.7, 6.0),
  ('Volkswagen',    'ID.4',              'CCS2'::connector_standard, 77.0, 5.2),
  ('Toyota',        'bZ4X',              'CCS2'::connector_standard, 71.4, 5.6),
  ('Mercedes-Benz', 'EQB 300',           'CCS2'::connector_standard, 66.5, 4.8),
  ('Volvo',         'XC40 Recharge',     'CCS2'::connector_standard, 69.0, 4.9),
  ('Chery',         'Omoda E5',          'CCS2'::connector_standard, 61.0, 5.9),
  ('GAC',           'Aion Y',            'CCS2'::connector_standard, 63.2, 5.6),
  ('Peugeot',       'e-2008',            'CCS2'::connector_standard, 50.0, 5.7),
  ('Nissan',        'Leaf e+',           'CHAdeMO'::connector_standard, 59.0, 5.8),
  ('Renault',       'Zoe',               'Type2'::connector_standard, 52.0, 6.4)
) as v(make, model, standard, usable_kwh, km_per_kwh)
where not exists (
  select 1 from public.vehicle_catalogue c
  where c.make = v.make and c.model = v.model
);

-- A catalogue people search by name should be searchable by name.
create index if not exists vehicle_catalogue_make_model_idx
  on public.vehicle_catalogue (make, model);

-- Drivers and anonymous visitors both read it — it is reference data, not
-- anybody's personal information. 0005 already grants select to both; this is
-- the row-level half, stated here so the two are not read separately.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'vehicle_catalogue'
      and policyname = 'vehicle_catalogue_read'
  ) then
    create policy vehicle_catalogue_read on public.vehicle_catalogue
      for select to anon, authenticated using (true);
  end if;
end $$;
