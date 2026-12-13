update public.plant_guidance_translations
set fields = jsonb_set(
      fields, '{watering_notes}',
      to_jsonb('Sensibile alle carenze d’acqua e ai ristagni. Si consigliano prode rialzate'::text)
    ),
    version = version + 1,
    updated_at = clock_timestamp()
where locale = 'it'
  and fields->>'watering_notes' = 'Sensibile alle carenze d’acqua e ai ristagni. Si consigliano aiuole rialzate';
