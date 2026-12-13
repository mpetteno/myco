with notes(source_note, italian_note) as (
  values
    ('Transplant after the last frost, once temperatures are consistently warm.',
     'Trapiantare dopo l’ultima gelata, quando le temperature si mantengono miti.'),
    ('Sow outdoors once the soil has warmed and frost risk has passed.',
     'Seminare all’aperto quando il terreno si è riscaldato e il rischio di gelate è passato.'),
    ('Start in a heated seedbed.',
     'Seminare in un semenzaio riscaldato.'),
    ('For the spring-sown crop, transplant about six weeks after sowing.',
     'Per la coltura seminata in primavera, trapiantare circa sei settimane dopo la semina.'),
    ('Timing depends on the variety and planting stock.',
     'Il periodo di trapianto dipende dalla varietà e dal materiale di propagazione.'),
    ('Sow under cover when starting from seed.',
     'Se si parte dal seme, seminare al riparo.')
)
insert into public.plant_calendar_entries_translations
  (entry_id, locale, fields, source_fields, source_version)
select entry.id, language.locale,
  jsonb_build_object('notes', case when language.locale = 'it' then notes.italian_note else notes.source_note end),
  jsonb_build_object('notes', entry.notes), entry.version
from public.plant_calendar_entries entry
join notes on notes.source_note = entry.notes
cross join (values ('en'), ('it')) language(locale)
on conflict (entry_id, locale) do nothing;
