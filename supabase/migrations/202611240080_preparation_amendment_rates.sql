begin;

alter table public.product_categories
  add column preparation_kind text unique
    check (preparation_kind in ('fertilizer','manure','compost','soil_amendment'));

-- Keep the role of each starter category stable when its display name changes.
-- The rates are editable planning estimates tied to the reference materials.
with defaults(name, kind, grams) as (
  values ('fertilizer','fertilizer',100),      -- granular 10-10-10
         ('manure','manure',1200),            -- fully composted manure
         ('compost','compost',1200),          -- finished plant compost
         ('soil amendment','soil_amendment',450) -- horticultural biochar
)
update public.product_categories c
set preparation_kind = d.kind,
    rate_amount = coalesce(c.rate_amount,d.grams),
    rate_unit = coalesce(c.rate_unit,'g')
from defaults d
where lower(btrim(c.name)) = d.name;

notify pgrst, 'reload schema';
commit;
