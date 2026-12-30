/*
 * Catalogue rows that database tests rely on. Migrations leave the catalogue
 * empty, so tests add these rows the way an imported catalogue would.
 */

export const cuttingsMaterialId = '0aa4fce9-5b3e-45c1-8a4c-a38636dde995';

export const supportedRegions = [
  'IT-21',
  'IT-23',
  'IT-25',
  'IT-32',
  'IT-34',
  'IT-36',
  'IT-42',
  'IT-45',
  'IT-52',
  'IT-55',
  'IT-57',
  'IT-62',
];

/** Adds the starter catalogue. Call it as the superuser, before acting as a user. */
export async function seedCatalogue(db) {
  await db.exec(`
    insert into public.mulch_categories(code,name) values ('organic','Organic mulch'),('synthetic','Synthetic mulch'),('living','Living mulch');
    insert into public.calendar_profiles(code,name,notes) values ('central-northern-italy','Central and northern Italy','Reference calendar for central and northern Italy, including Pianura Padana.');
    insert into public.calendar_coverage(calendar_profile_id,country_code,region_code)
    select id,'IT',region from public.calendar_profiles cross join unnest(array['${supportedRegions.join("','")}']) region
    where code='central-northern-italy';
    insert into public.mulch_types(name, category_id, look)
    select seed.name, category.id, seed.look
    from (values
      ('leaves', 'organic', 'leaves'), ('fieno', 'organic', 'hay'), ('paglia', 'organic', 'straw'),
      ('sfalci d''erba', 'organic', 'grass'), ('cartone', 'organic', 'cardboard'), ('corteccia', 'organic', 'bark'),
      ('compost', 'organic', 'compost'), ('telo sintetico', 'synthetic', 'fabric')
    ) as seed(name, code, look)
    join public.mulch_categories category on category.code = seed.code;
    insert into public.mulch_types(id,name,category_id,role)
    select '${cuttingsMaterialId}','Green manure cuttings',id,'green_manure_cuttings'
    from public.mulch_categories where code='organic';
    insert into public.catalogue_translations(entity,entry_id,locale,fields,source_fields,source_version)
    select 'mulch_types',id,'it','{"name":"Sfalcio di sovescio"}',jsonb_build_object('name',name,'notes',notes),version
    from public.mulch_types where id='${cuttingsMaterialId}';
    insert into public.product_categories(name) values ('Fertilizer'),('Manure'),('Compost'),('Soil amendment'),('Crop care'),('Other');
    insert into public.catalogue_translations(entity,entry_id,locale,fields,source_fields,source_version)
    select 'product_categories',category.id,'it',jsonb_build_object('name',seed.italian),jsonb_build_object('name',category.name),category.version
    from public.product_categories category
    join (values ('Fertilizer','Fertilizzanti'),('Manure','Letame'),('Compost','Compost'),
      ('Soil amendment','Ammendanti'),('Crop care','Cura delle colture'),('Other','Altro')) as seed(name,italian) on seed.name=category.name;
  `);
}
