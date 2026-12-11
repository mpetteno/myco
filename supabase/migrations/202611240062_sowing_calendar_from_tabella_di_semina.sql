-- The original dates and notes are recorded verbatim. Planning windows use
-- whole months, the precision supported by the regional calendar.
do $import$
declare
  source record;
  crop_id uuid;
  profile_id uuid;
  entry_id uuid;
  activity_index integer;
  target_method text;
  target_sun text;
  source_shade boolean;
  depth record;
  source_range text;
  endpoints text[];
  ranges jsonb;
  missing_ranges jsonb;
  month_names constant text[] := array[
    'gennaio','febbraio','marzo','aprile','maggio','giugno',
    'luglio','agosto','settembre','ottobre','novembre','dicembre'
  ];
  activities constant text[] := array['seedbed_sowing','direct_sowing','transplant','harvest'];
begin
  lock table public.plant_calendar_entries, public.calendar_windows in share row exclusive mode;
  select id into strict profile_id from public.calendar_profiles where code = 'central-northern-italy';
  for source in select * from (values
    (2, 'Garlic', array['Aglio', '', 'inizio gennaio – fine marzo | metà ottobre – fine dicembre', '', 'metà maggio – fine agosto', 'Calante', '3', '25', '10', 'Molto soleggiato', '']),
    (3, 'Watermelon', array['Angurie', 'metà febbraio – metà aprile', 'inizio aprile – fine maggio', 'metà aprile – metà giugno', 'metà giugno – fine settembre', 'Crescente', '2,5', '200', '120', 'Molto soleggiato', '']),
    (4, 'Peanut', array['Arachidi', '', 'inizio marzo – fine maggio', '', 'metà agosto – fine ottobre', 'Calante', '4', '40', '30', 'Molto soleggiato', '']),
    (5, 'Asparagus', array['Asparagi', 'inizio marzo – fine aprile', 'inizio febbraio – metà aprile', 'inizio maggio – fine giugno', 'inizio aprile – fine giugno', 'Calante', '1,5 / 30', '100', '30', 'Molto soleggiato', 'Barra rossa: da seme; barra blu: da zampe. Profondità riportate: 1,5 e 30 cm.']),
    (6, 'Beetroot', array['Barbabietole', '', 'inizio aprile – fine giugno', '', 'inizio giugno – metà ottobre', 'Calante', '1,5', '25', '10', 'Anche mezzombra', '']),
    (7, 'Basil', array['Basilico', 'inizio marzo – fine aprile', 'metà aprile – fine giugno', 'inizio maggio – fine giugno', 'inizio maggio – metà ottobre', 'Crescente', '0,5', '40', '30', 'Molto soleggiato', '']),
    (8, 'Swiss chard', array['Biete da coste', 'inizio gennaio – fine febbraio | inizio novembre – fine dicembre', 'metà febbraio – metà ottobre', 'inizio marzo – metà ottobre', 'metà marzo – metà dicembre', 'Calante', '1,5', '40', '25', 'Anche mezzombra', '']),
    (9, 'Baby leaf chard', array['Biete da taglio', 'inizio gennaio – fine febbraio | inizio novembre – fine dicembre', 'metà febbraio – metà ottobre', 'inizio marzo – metà ottobre', 'metà marzo – fine novembre', 'Calante', '1,5', '40', '20', 'Anche mezzombra', '']),
    (10, 'Artichoke', array['Carciofi', 'inizio febbraio – fine aprile | inizio settembre – fine ottobre', 'inizio luglio – fine agosto', 'inizio aprile – fine maggio', 'metà febbraio – fine giugno', 'Crescente', '4', '100', '100', 'Soleggiato', 'Barra rossa: carducci; barra blu: ovuli.']),
    (11, 'Cardoon', array['Cardi', 'inizio marzo – fine aprile', 'metà aprile – fine maggio', 'inizio maggio – fine giugno', 'inizio ottobre – fine novembre', 'Crescente', '1,5', '100', '100', 'Soleggiato', '']),
    (12, 'Carrot', array['Carote', '', 'inizio febbraio – fine settembre', '', 'metà marzo – fine ottobre', 'Calante', '0,5', '25', '8', 'Anche mezzombra', '']),
    (13, 'Brussels sprouts', array['Cavoletti Bruxelles', 'inizio aprile – fine maggio', 'metà aprile – fine giugno', 'metà maggio – fine luglio', 'metà settembre – fine dicembre', 'Calante', '0,5', '70', '40', 'Soleggiato', '']),
    (14, 'Cauliflower', array['Cavolfiori', 'inizio marzo – fine aprile', 'metà aprile – metà settembre', 'inizio maggio – fine settembre', 'metà maggio – fine ottobre', 'Calante', '0,5', '70', '50', 'Soleggiato', '']),
    (15, 'Broccoli', array['Cavolo broccolo', 'inizio marzo – fine aprile', 'metà aprile – metà settembre', 'inizio maggio – fine settembre', 'metà maggio – fine ottobre', 'Calante', '0,5', '70', '50', 'Soleggiato', '']),
    (16, 'Cabbage', array['Cavolo cappuccio', 'inizio marzo – fine aprile', 'metà aprile – metà settembre', 'inizio maggio – fine settembre', 'inizio giugno – fine ottobre', 'Calante', '0,5', '70', '50', 'Soleggiato', '']),
    (17, 'Black kale', array['Cavolo nero', 'inizio marzo – fine aprile', 'metà aprile – metà ottobre', 'metà aprile – fine ottobre', 'inizio giugno – metà dicembre', 'Calante', '0,5', '80', '50', 'Soleggiato', '']),
    (18, 'Kohlrabi', array['Cavolo rapa', 'inizio marzo – fine aprile', 'metà aprile – metà settembre', 'metà aprile – fine settembre', 'inizio giugno – fine novembre', 'Calante', '0,5', '50', '30', 'Anche mezzombra', '']),
    (19, 'Savoy cabbage', array['Cavolo verza', 'inizio marzo – fine aprile', 'metà aprile – metà ottobre', 'metà aprile – fine ottobre', 'inizio giugno – fine novembre', 'Calante', '0,5', '70', '50', 'Soleggiato', '']),
    (20, 'Chickpea', array['Ceci', '', 'metà febbraio – fine maggio', '', 'inizio giugno – fine agosto', 'Crescente', '3', '40', '25', 'Molto soleggiato', '']),
    (21, 'Cucumber', array['Cetrioli', 'inizio marzo – fine aprile', 'metà aprile – metà giugno', 'metà aprile – metà luglio', 'metà maggio – metà ottobre', 'Crescente', '2', '100', '50', 'Molto soleggiato', '']),
    (22, 'Head chicory', array['Cicorie da cespo', 'inizio marzo – fine aprile', 'metà marzo – metà settembre', 'metà marzo – fine settembre', 'inizio luglio – metà dicembre', 'Calante', '0,5', '40', '40', 'Anche mezzombra', '']),
    (23, 'Baby leaf chicory', array['Cicorie da taglio', 'inizio febbraio – fine marzo', 'inizio marzo – fine giugno | inizio agosto – metà ottobre', 'inizio marzo – fine giugno | inizio agosto – fine ottobre', 'metà marzo – fine dicembre', 'Calante', '0,5', '30', '15', 'Anche mezzombra', '']),
    (24, 'Turnip greens', array['Cime di rapa', '', 'inizio luglio – fine ottobre', '', 'metà agosto – fine novembre', 'Crescente', '0,5', '40', '25', 'Anche mezzombra', '']),
    (25, 'Summer onion', array['Cipolle estive', 'inizio gennaio – fine febbraio', 'inizio marzo – metà maggio', 'metà marzo – fine maggio', 'inizio giugno – fine agosto', 'Calante', '2', '40', '20', 'Soleggiato', '']),
    (26, 'Winter onion', array['Cipolle invernali', 'metà agosto – fine settembre', 'inizio ottobre – fine novembre', 'inizio ottobre – fine novembre', 'metà marzo – fine giugno', 'Calante', '1', '40', '20', 'Soleggiato', '']),
    (27, 'Bean', array['Fagioli', '', 'inizio aprile – metà luglio', '', 'inizio giugno – fine settembre', 'Crescente', '2', '50', '20', 'Molto soleggiato', '']),
    (28, 'Green bean', array['Fagiolini', '', 'inizio aprile – metà luglio', '', 'metà aprile – fine settembre', 'Crescente', '2', '50', '20', 'Molto soleggiato', '']),
    (29, 'Fava bean', array['Fave', '', 'inizio febbraio – fine marzo | metà settembre – fine novembre', '', 'inizio maggio – metà luglio', 'Crescente', '4', '70', '20', 'Soleggiato', '']),
    (30, 'Fennel', array['Finocchi', 'inizio marzo – fine marzo | metà maggio – fine giugno', 'inizio marzo – metà aprile | inizio giugno – metà settembre', 'metà marzo – fine aprile | metà giugno – fine settembre', 'inizio giugno – fine luglio | inizio settembre – metà novembre', 'Calante', '1', '70', '25', 'Anche mezzombra', '']),
    (31, 'Head lettuce', array['Lattuga da cespo', 'inizio febbraio – fine marzo', 'metà marzo – fine giugno | inizio agosto – metà settembre', 'inizio agosto – metà settembre', 'inizio aprile – metà ottobre', 'Calante', '0,5', '40', '40', 'Anche mezzombra', '']),
    (32, 'Baby leaf lettuce', array['Lattuga da taglio', 'metà gennaio – fine marzo', 'inizio marzo – fine giugno | inizio agosto – metà ottobre', 'inizio marzo – fine giugno | inizio agosto – fine ottobre', 'metà marzo – fine novembre', 'Calante', '0,5', '30', '15', 'Anche mezzombra', '']),
    (33, 'Lentil', array['Lenticchie', '', 'inizio marzo – fine aprile', '', 'inizio giugno – fine agosto', 'Crescente', '1', '50', '15', 'Molto soleggiato', '']),
    (34, 'Corn', array['Mais', 'inizio marzo – fine aprile', 'metà aprile – fine maggio', 'inizio maggio – fine giugno', 'metà luglio – metà ottobre', 'Crescente', '2', '70', '25', 'Molto soleggiato', '']),
    (35, 'Eggplant', array['Melanzane', 'metà febbraio – fine aprile', 'metà aprile – metà giugno', 'metà aprile – metà luglio', 'metà giugno – metà novembre', 'Crescente', '1', '80', '60', 'Molto soleggiato', '']),
    (36, 'Melon', array['Meloni', 'metà febbraio – fine aprile', 'metà aprile – fine maggio', 'metà aprile – fine giugno', 'inizio giugno – fine settembre', 'Crescente', '2', '120', '100', 'Molto soleggiato', '']),
    (37, 'Parsnip', array['Pastinaca', '', 'metà febbraio – fine giugno', '', 'inizio settembre – fine dicembre', 'Calante', '1,5', '40', '15', 'Anche mezzombra', '']),
    (38, 'Potato', array['Patate', '', 'metà febbraio – metà giugno', '', 'metà giugno – fine settembre', 'Calante', '10', '70', '30', 'Soleggiato', '']),
    (39, 'Hot pepper', array['Peperoncini piccanti', 'metà gennaio – fine aprile', 'metà aprile – fine maggio', 'metà aprile – metà giugno', 'metà maggio – fine settembre', 'Crescente', '0,5', '70', '50', 'Molto soleggiato', '']),
    (40, 'Sweet pepper', array['Peperoni dolci', 'inizio febbraio – fine aprile', 'metà aprile – fine maggio', 'metà aprile – metà giugno', 'metà maggio – metà ottobre', 'Crescente', '0,5', '80', '50', 'Molto soleggiato', '']),
    (41, 'Pea', array['Piselli', '', 'inizio febbraio – metà maggio | metà settembre – fine novembre', '', 'metà aprile – fine agosto', 'Crescente', '2', '80', '20', 'Soleggiato', '']),
    (42, 'Tomato', array['Pomodori', 'inizio marzo – fine aprile', 'metà aprile – fine giugno', 'inizio maggio – fine giugno', 'inizio giugno – metà ottobre', 'Crescente', '0,5', '80', '50', 'Molto soleggiato', '']),
    (43, 'Leek', array['Porri', 'metà febbraio – fine aprile', 'metà marzo – fine giugno', 'metà marzo – metà agosto', 'metà aprile – fine ottobre', 'Calante', '1', '40', '15', 'Soleggiato', '']),
    (44, 'Parsley', array['Prezzemolo', 'inizio marzo – fine aprile', 'inizio aprile – fine luglio', 'inizio aprile – metà agosto', 'inizio aprile – metà novembre', 'Crescente', '0,5', '30', '10', 'Anche mezzombra', '']),
    (45, 'Radicchio', array['Radicchio', 'metà aprile – fine luglio', 'inizio maggio – fine agosto', 'inizio maggio – metà settembre', 'metà settembre – fine dicembre', 'Calante', '0,5', '40', '40', 'Soleggiato', '']),
    (46, 'Turnip', array['Rape', '', 'inizio marzo – fine maggio | inizio agosto – fine settembre', '', 'metà aprile – metà dicembre', 'Calante', '1', '40', '20', 'Anche mezzombra', '']),
    (47, 'Radish', array['Rapanelli', '', 'inizio marzo – fine ottobre', '', 'metà marzo – fine novembre', 'Calante', '0,5', '25', '5', 'Anche mezzombra', '']),
    (48, 'Arugula', array['Rucola', '', 'inizio marzo – fine ottobre', '', 'metà marzo – fine novembre', 'Calante', '0,5', '25', '5', 'Anche mezzombra', '']),
    (49, 'Shallot', array['Scalogno', '', 'inizio gennaio – fine marzo | metà ottobre – fine dicembre', '', 'metà maggio – fine agosto', 'Calante', '4', '30', '10', 'Soleggiato', '']),
    (50, 'Celery', array['Sedano', 'metà febbraio – fine giugno', 'inizio aprile – metà luglio', 'inizio aprile – metà agosto', 'inizio settembre – metà novembre', 'Calante', '0,5', '40', '30', 'Anche mezzombra', '']),
    (51, 'Spinach', array['Spinaci', '', 'metà febbraio – fine giugno | inizio agosto – metà novembre', '', 'inizio aprile – metà dicembre', 'Calante', '1,5', '40', '15', 'Anche mezzombra', '']),
    (52, 'Jerusalem artichoke', array['Topinambur', '', 'inizio febbraio – fine maggio', '', 'inizio settembre – fine dicembre', 'Calante', '15', '50', '50', 'Soleggiato', '']),
    (53, 'Corn salad', array['Valerianella', '', 'inizio febbraio – fine maggio | inizio agosto – fine ottobre', '', 'inizio marzo – fine luglio | inizio settembre – fine novembre', 'Calante', '0,5', '25', '6', 'Anche mezzombra', '']),
    (54, 'Pumpkin / winter squash', array['Zucca', 'inizio marzo – fine aprile', 'metà aprile – fine maggio', 'inizio maggio – fine giugno', 'metà agosto – fine ottobre', 'Crescente', '2,5', '200', '150', 'Soleggiato', '']),
    (55, 'Zucchini', array['Zucchina', 'inizio marzo – fine aprile', 'metà aprile – fine giugno', 'metà maggio – fine agosto', 'inizio giugno – fine ottobre', 'Crescente', '2,5', '100', '80', 'Soleggiato', ''])
  ) as input(line, crop, cells)
  loop
    select (array_agg(id))[1] into crop_id
    from public.plant_types where lower(btrim(name)) = lower(source.crop)
    having count(*) = 1;

    insert into public.catalogue_import_sources(source_key, filename, row_number, plant_type_id, source_data, mapping_notes)
    values ('tabella-di-semina:' || source.line, 'Tabella_di_Semina.csv', source.line, crop_id,
      jsonb_build_object('species', source.cells[1], 'seedbed_sowing', source.cells[2],
        'direct_sowing', source.cells[3], 'transplant', source.cells[4], 'harvest', source.cells[5],
        'moon', source.cells[6], 'depth_cm', source.cells[7], 'row_spacing_cm', source.cells[8],
        'plant_spacing_cm', source.cells[9], 'sun', source.cells[10], 'notes', source.cells[11]),
      case when crop_id is null then 'No unambiguous canonical crop match.'
        when source.crop = 'Artichoke' then 'The source does not identify which sowing range belongs to each propagation method. Existing seedbed months are retained.'
        else 'Moon preferences come from this source. Existing spacing, guidance, depths and calendar months are preserved.' end)
    on conflict (source_key) do nothing;
    if crop_id is null then continue; end if;

    -- Consociazioni has no lunar field. Preserve existing explicit spacing.
    update public.plant_types p set
      moon_preference = case source.cells[6] when 'Crescente' then 'waxing' when 'Calante' then 'waning' end,
      row_spacing_cm = coalesce(p.row_spacing_cm, source.cells[8]::numeric),
      plant_spacing_cm = coalesce(p.plant_spacing_cm, source.cells[9]::numeric)
    where p.id = crop_id and (p.moon_preference is distinct from
      case source.cells[6] when 'Crescente' then 'waxing' when 'Calante' then 'waning' end
      or p.row_spacing_cm is null or p.plant_spacing_cm is null);

    target_sun := case source.cells[10] when 'Anche mezzombra' then 'sun_or_part_shade' else 'full_sun' end;
    source_shade := case when source.cells[10] = 'Anche mezzombra' then true end;
    insert into public.plant_guidance(plant_type_id, sun_requirement, tolerates_shade)
    values (crop_id, target_sun, source_shade)
    on conflict (plant_type_id, cultivar_id) do update set
      sun_requirement = coalesce(plant_guidance.sun_requirement, excluded.sun_requirement),
      tolerates_shade = coalesce(plant_guidance.tolerates_shade, excluded.tolerates_shade)
    where (plant_guidance.sun_requirement is null and excluded.sun_requirement is not null)
      or (plant_guidance.tolerates_shade is null and excluded.tolerates_shade is not null);

    for depth in
      select methods.method, replace(parts.cells[methods.depth_index], ',', '.')::numeric as cm
      from (values (string_to_array(source.cells[7], ' / '))) as parts(cells)
      cross join lateral (
        select 'seed', 1 where source.crop <> 'Artichoke'
        union all select 'crown', 2 where source.crop = 'Asparagus'
        union all select method, 1 from unnest(array['crown','sucker','plant']) method where source.crop = 'Artichoke'
      ) as methods(method, depth_index)
    loop
      insert into public.plant_depths(plant_type_id, planting_method, depth_cm)
      values (crop_id, depth.method, depth.cm)
      on conflict (plant_type_id, cultivar_id, planting_method) do nothing;
    end loop;

    for activity_index in 1..array_length(activities, 1) loop
      if source.cells[activity_index + 1] = '' or (source.crop = 'Artichoke' and activity_index = 1) then
        continue;
      end if;
      target_method := case
        when activity_index = 2 and source.crop in ('Asparagus', 'Artichoke') then 'crown'
        when activity_index <= 2 then 'seed'
        else 'plant'
      end;
      ranges := '[]'::jsonb;
      foreach source_range in array string_to_array(source.cells[activity_index + 1], ' | ') loop
        endpoints := regexp_match(source_range, '^(?:inizio|metà|fine) ([a-z]+) – (?:inizio|metà|fine) ([a-z]+)$');
        ranges := ranges || jsonb_build_array(jsonb_build_object(
          'start_month', array_position(month_names, endpoints[1]),
          'end_month', array_position(month_names, endpoints[2])
        ));
      end loop;
      ranges := public.myco_normalize_calendar_windows(ranges);

      insert into public.plant_calendar_entries(plant_type_id, calendar_profile_id, activity, planting_method)
      values (crop_id, profile_id, activities[activity_index], target_method)
      on conflict (calendar_profile_id, plant_type_id, cultivar_id, activity, planting_method) do nothing
      returning id into entry_id;

      if entry_id is not null then
        missing_ranges := ranges;
      else
        select e.id into strict entry_id from public.plant_calendar_entries e
        where e.plant_type_id = crop_id and e.cultivar_id is null and e.calendar_profile_id = profile_id
          and e.activity = activities[activity_index] and e.planting_method = target_method;
        -- A deliberately empty entry marks this activity unavailable.
        if not exists (select 1 from public.calendar_windows w where w.calendar_entry_id = entry_id) then continue; end if;

        select public.myco_normalize_calendar_windows(coalesce(jsonb_agg(
          jsonb_build_object('start_month', month, 'end_month', month)), '[]'::jsonb))
        into missing_ranges
        from generate_series(1, 12) month
        where exists (
          select 1 from jsonb_to_recordset(ranges) r(start_month int, end_month int)
          where (month - r.start_month + 12) % 12 <= (r.end_month - r.start_month + 12) % 12
        ) and not exists (
          select 1 from public.calendar_windows w where w.calendar_entry_id = entry_id
            and (month - w.start_month + 12) % 12 <= (w.end_month - w.start_month + 12) % 12
        );
        if missing_ranges <> '[]'::jsonb then
          update public.plant_calendar_entries e set notes = e.notes where e.id = entry_id;
        end if;
      end if;

      insert into public.calendar_windows(calendar_entry_id, start_month, end_month)
      select entry_id, r.start_month, r.end_month
      from jsonb_to_recordset(missing_ranges) r(start_month int, end_month int);
    end loop;
  end loop;
end
$import$;
