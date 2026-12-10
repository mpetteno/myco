begin;

-- Some catalogues renamed these starters to English before estimates were added.
-- Limit the backfill to materials that still have no estimate settings.
update public.mulch_types material
set estimate_mode = starter.mode, default_depth_cm = starter.depth_cm
from (values
  ('hay', 'organic', 'bulk', 5::numeric),
  ('straw', 'organic', 'bulk', 5),
  ('grass clippings', 'organic', 'bulk', 0.5),
  ('bark', 'organic', 'bulk', 8),
  ('cardboard', 'organic', 'sheet', null),
  ('landscape fabric', 'synthetic', 'sheet', null)
) as starter(name, category, mode, depth_cm)
join public.mulch_categories category on category.code = starter.category
where lower(btrim(material.name)) = starter.name
  and material.category_id = category.id
  and material.estimate_mode is null;

commit;
