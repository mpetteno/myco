begin;

-- Source cells are retained with their physical row. The explicit mappings use
-- the catalogue's canonical names. Unavailable or ambiguous matches are skipped.
create temporary table myco_care_import (
  line integer primary key, crops text[], source_row text
) on commit drop;

insert into myco_care_import values
  (2, array['Garlic']::text[], 'AGLIO;LIL;PATATA BIETOLA;COMPOSITE;4;X;LATTUGA - FRAGOLA CAROTA;30;15;MEDIA;;;;X;AL TRAPIANTO E POI SETTIMANALMENTE SOLO IN CASO DI SICCITÀ'),
  (3, array['Watermelon']::text[], 'ANGURIA;CUC;CUCURBITACEE;LEGUMI COMPOSITE;4;NO;LATTUGA - CIPOLLA SEDANO;200;100;ABBONDANTE;X;X;;X;ABBONDARE A INIZIO ALLEGAGIONE E INGROSSAMENTO DEI FRUTTI'),
  (4, array['Asparagus']::text[], 'ASPARAGO;LIL;PATATA CAROTA ASPARAGO;MAIS FRAGOLA;7;X;LATTUGA SPINACIO FAGIOLINO;100;30;ABBONDANTE;X;;;;SETTIMANALMENTE NEI PERIODI ASCIUTTI'),
  (5, array['Basil']::text[], 'BASILICO;LAB;LABIATE;SOLANACEE;2;X;POMODORO FINOCCHIO CETRIOLO;30;20;MEDIA;;X;;;FREQUENTE SENZA BAGNARE LE FOGLIE'),
  (6, array['Swiss chard']::text[], 'BIETOLA DA COSTE;CHE;SPINACIO BIETOLE;CIPOLLA FAGIOLO;3;X;CIPOLLA RAVANELLO CAVOLI;30;25;MEDIA;;;;;FREQUENTE, SENZA RISTAGNI'),
  (7, array['Baby leaf chard']::text[], 'BIETOLINE DA TAGLIO;CHE;SPINACIO BIETOLE;CIPOLLA FAGIOLO;3;X;CIPOLLA RAVANELLO;30;10;MEDIA;;X;;;FREQUENTE, SENZA RISTAGNI'),
  (8, array['Beetroot']::text[], 'BIETOLA DA RADICE;CHE;SPINACIO BIETOLE;CIPOLLA FAGIOLO;3;X;CIPOLLA RAVANELLO LATTUGA;30;10;MEDIA;;;X;;FREQUENTE, SENZA RISTAGNI, RIDURRE PRIMA DELLA RACCOLTA'),
  (9, array['Artichoke']::text[], 'CARCIOFO;COM;CARDO CARCIOFO;SOLANACEE BIETOLA;5;NO;LATTUGA SPINACIO RAVANELLO;100;100;ABBONDANTE;X;;;;SETTIMANALMENTE, IN FASE DI PRODUZIONE, IN CASO DI SICCITÀ'),
  (10, array['Cardoon']::text[], 'CARDO;COM;CARDO CARCIOFO;SOLANACEE BIETOLA;4;NO;LATTUGA SPINACIO RAVANELLO;100;100;ABBONDANTE;X;X;;;FREQUENTI EVITANDO I RISTAGNI NEI PERIODI CALDI E SICCITOSI'),
  (11, array['Carrot']::text[], 'CAROTA;OMB;OMBRELLIFERE BIETOLA;LILIACEE PATATA;3;X;CIPOLLA - PORRO LATTUGA;25;5;MEDIA;X;;X;;SETTIMANALE IN FASE DI INGROSSAMENTO, SENZA RISTAGNI'),
  (12, array[]::text[], 'CAVOLI;CRU;SOLANACEE OMBRELLIFERE;LATTUGA CIPOLLA LEGUMI;2;X;FINOCCHIO SEDANO LATTUGA;50;40;ABBONDANTE;X;X;X;;IRRIGAZIONI FREQUENTI CON VOLUMI NON ECCESSIVI'),
  (13, array['Kohlrabi']::text[], 'CAVOLO RAPA;CRU;SOLANACEE OMBRELLIFERE;LATTUGA CIPOLLA LEGUMI;2;X;BIETOLA - CIPOLLA LATTUGA;40;20;MEDIA;X;;X;;IRRIGAZIONI FREQUENTI CON VOLUMI NON ECCESSIVI'),
  (14, array['Chickpea']::text[], 'CECE;LEG;LEGUMINOSE;;2;NO;CAVOLO - CETRIOLO FINOCCHIO;50;10;SCARSA;;;;X;RESISTENTE ALLA SICCITÀ'),
  (15, array['Cucumber']::text[], 'CETRIOLO;CUC;CUCURBITACEE;LEGUMI;3;;LATTUGA - SEDANO CIPOLLA;100;40;ABBONDANTE;X;X;;;IRRIGAZIONI FREQUENTI CON VOLUMI NON ECCESSIVI'),
  (16, array['Head chicory']::text[], 'CICORIE DA CESPO;COM;LATTUGA;PORRO PISELLO;3;X;FINOCCHIO LATTUGA POMODORO;40;30;MEDIA;;;X;;ATTENDERE SEMPRE L''ASCIUGATURA DEL TERRENO'),
  (17, array['Summer onion','Winter onion']::text[], 'CIPOLLA;LIL;CAVOLO BIETOLA;CETRIOLO POMODORO;3;NO;LATTUGA - CAROTA PISELLO;30;15;MEDIA;;;;X;IN CASO DI SICCITÀ SETTIMANALMENTE IN INGROSSAMENTO'),
  (18, array['Spring onion']::text[], 'CIPOLLOTTO;LIL;LILIACEE;PATATA FAGIOLO;3;X;LATTUGA - CAROTA PISELLO;30;5;MEDIA;;;X;;ATTENDERE SEMPRE L''ASCIUGATURA DEL TERRENO'),
  (19, array['Curly endive and escarole']::text[], 'INDIVIA RICCIA E SCAROLA;COM;LATTUGA CICORIA;RAVANELLO;3;X;RAVANELLO CARCIOFO CIPOLLA;40;30;MEDIA;;;;X;ATTENDERE SEMPRE L''ASCIUGATURA DEL TERRENO'),
  (20, array['Bean','Green bean']::text[], 'FAGIOLO E FAGIOLINO;LEG;CUCURBITACEE BIETOLA;BROCCOLI CAVOLI;2;X;SEDANO - CAVOLI LATTUGA;50;10;SCARSA;;;X;;IRRIGAZIONI SCARSE MA FREQUENTI'),
  (21, array['Fava bean']::text[], 'FAVA;LEG;LEGUMINOSE;BROCCOLI CAVOLI;2;NO;PATATA - LATTUGA CAVOLI;50;10;SCARSA;;;;;ESIGENZE IDRICHE LIMITATE.IRRIGARE SOLO CON SICCITÀ'),
  (22, array['Fennel']::text[], 'FINOCCHIO;OMB;OMBRELLIFERE;LEGUMI;3;NO;LATTUGA - CAVOLO SPINACIO;40;25;ABBONDANTE;X;X;X;;IRRIGAZIONI FREQUENTI EVITANDO I RISTAGNI'),
  (23, array['Strawberry']::text[], 'FRAGOLA;ROS;ROSACEE;CAVOLO;3;X;LATTUGA - CIPOLLA PREZZEMOLO;100;30;MEDIA;X;;X;;IRRIGAZIONI SCARSE MA FREQUENTI'),
  (24, array['Head lettuce']::text[], 'LATTUGA;COM;RADICCHIO LATTUGA;SPINACIO PORRO;2;X;CIPOLLA RAVANELLO POMODORO;40;25;MEDIA;;;;;IRRIGAZIONI FREQUENTI EVITANDO I RISTAGNI'),
  (25, array['Baby leaf lettuce']::text[], 'LATTUGHINI DA TAGLIO;COM;COMPOSITE;SOLANACEE BIETOLA;2;X;SEDANO - SPINACIO FINOCCHIO;30;5;MEDIA;;X;;;IRRIGAZIONI FREQUENTI EVITANDO I RISTAGNI'),
  (26, array['Corn']::text[], 'MAIS DOLCE;GRA;GRAMINACEE;LEGUMI;3;NO;ZUCCA - POMODORO LATTUGA;30;50;ABBONDANTE;X;X;;;ALLA FORMAZIONE E INGROSSAMENTO DELLA PANNOCCHIA'),
  (27, array['Eggplant']::text[], 'MELANZANA;SOL;SOLNACEE CUCURBITACEE;CIC. LATT.;4;NO;LATTUGA FAGIOLINO CAVOLO;100;40;ABBONDANTE;X;X;;;TEME CARENZA E RISTAGNI. INNESTATA È MENO DELICATA'),
  (28, array['Melon']::text[], 'MELONE;CUC;CUCURBITACEE;LEGUMI;4;NO;LATTUGA - CAVOLO FINOCCHIO;150;80;ABBONDANTE;X;X;;X;ABBONDARE A INIZIO ALLEGAGIONE E FINE INGROSSAMENTO'),
  (29, array['Okra']::text[], 'OKRA;MAL;MALVACEE;LEGUMI;3;NO;LATTUGA PEPERONE SEDANO;100;100;MEDIA;;X;;;NEI PERIODI ARIDI, IRRIGAZIONI SCARSE MA FREQUENTI'),
  (30, array['Potato']::text[], 'PATATA;SOL;SOLANACEE;LEGUMI CAVOLI;4;X;FAVA - SPINACIO FAGIOLO - MAIS;80;30;ABBONDANTE;X;X;;X;EVITARE CARENZE PRIMA E DURANTE LA FIORITURA'),
  (31, array['Sweet pepper']::text[], 'PEPERONE;SOL;SOLANACEE;CIC. LATT.;4;X;LATTUGA - CAVOLO FINOCCHIO;100;40;ABBONDANTE;X;X;;;TEME CARENZA E RISTAGNI. CONSIGLIATA BAULATURA'),
  (32, array['Pea']::text[], 'PISELLI;LEG;FAGIOLO;CICORIA CAVOLI;2;X;CAVOLO - CETRIOLO FINOCCHIO;50;10;SCARSA;;;;;ESIGENZE IDRICHE LIMITATE.IRRIGARE CON SICCITÀ'),
  (33, array['Tomato']::text[], 'POMODORO;SOL;CUCURBITACEE ASPARAGO;CIC. LATT.;3;NO;LATTUGA - SEDANO PISELLO;100;40;ABBONDANTE;X;X;X;;ABBONDARE NEI PERIODI SICCITOSI'),
  (34, array['Leek']::text[], 'PORRO;LIL;LILIACEE;CAVOLO CETRIOLO POMODORO;3;X;CAVOLO - SEDANO FINOCCHIO;30;15;ABBONDANTE;X;X;X;;IRRIGAZIONI FREQUENTI EVITANDO I RISTAGNI'),
  (35, array['Parsley']::text[], 'PREZZEMOLO;OMB;OMBRELLIFERE;LATTUGA;3;X;RAVANELLO SPINACIO - FRAGOLA;15;5;SCARSA;;;;;IRRIGAZIONI SCARSE MA FREQUENTI'),
  (36, array['Radish']::text[], 'RAVANELLO;CRU;CRUCIFERE;INSALATE POMODORI PORRI;2;X;PREZZEMOLO - SPINACIO LATTUGA;15;5;SCARSA;;;X;;IRRIGAZIONI SCARSE MA FREQUENTI'),
  (37, array['Arugula']::text[], 'RUCOLA;CRU;CRUCIFERE;;2;X;PORRO - SPINACIO LATTUGA;15;5;MEDIA;;;X;;IRRIGAZIONI FREQUENTI EVITANDO I RISTAGNI. IRRIGANDO SALTUARIAMENTE SI OTTIENE UN SAPORE PIÙ INTENSO'),
  (38, array['Shallot']::text[], 'SCALOGNO;LIL;CAVOLO BIETOLA;CETRIOLO POMODORO;3;X;LATTUGA - CAROTA PISELLO;30;15;MEDIA;;;;X;SETTIMANALMENTE SOLO IN CASO DI SICCITÀ'),
  (39, array['Celery']::text[], 'SEDANO;OMB;OMBRELLIFERE;LEGUMI;3;X;MELANZANA POMODORO PORRO;40;25;ABBONDANTE;X;X;X;;IRRIGAZIONI FREQUENTI EVITANDO I RISTAGNI'),
  (40, array['Spinach']::text[], 'SPINACIO;CHE;BIETOLA SPINACIO;CAVOLO INSALATE ZUCCHINE;2;X;FAGIOLO - CIPOLLA CARCIOFO;25;5;MEDIA;;;;;IRRIGAZIONI FREQUENTI EVITANDO I RISTAGNI'),
  (41, array['Corn salad']::text[], 'VALERIANA;VAL;VALERINACEE;;2;X;LATTUGA - CICORIA PORRO;25;5;MEDIA;;;;;IRRIGAZIONI FREQUENTI EVITANDO I RISTAGNI'),
  (42, array['Pumpkin / winter squash']::text[], 'ZUCCA;CUC;ZUCCHINO POMODORO;LEGUMI LATTUGA;3;NO;SEDANO FINOCCHIO CAVOLO;200;100;MEDIA;X;X;;X;ABBONDARE A INIZIO ALLEGAGIONE E INGROSSAMENTO DEI FRUTTI'),
  (43, array['Zucchini']::text[], 'ZUCCHINO;CUC;CUCURBIT. POMODORO;LEGUMI LATTUGA CAVOLI;3;NO;LATTUGA RAVANELLO SPINACIO;120;80;ABBONDANTE;X;X;;;ABBONDARE A GIORNI ALTERNI NEI PERIODI MOLTO CALDI');

with canonical as (
  select lower(btrim(name)) as name,(array_agg(id))[1] as id from public.plant_types
  group by lower(btrim(name)) having count(*)=1
), source as (
  select i.line,i.source_row,string_to_array(i.source_row,';') as cells,p.id as crop_id
  from myco_care_import i cross join lateral unnest(i.crops) crop_name
  join canonical p on p.name=lower(crop_name)
), unresolved as (
  insert into public.catalogue_import_sources(source_key,filename,row_number,source_data,mapping_notes)
  select 'consociazioni-care:'||i.line||':unresolved','Tabella_Consociazioni.csv',i.line,
    jsonb_build_object('species',split_part(i.source_row,';',1),'originalRow',i.source_row,'candidateCrops',i.crops),
    'Care values retained for review. No unambiguous canonical crop was selected.'
  from myco_care_import i where not exists (select 1 from source s where s.line=i.line)
  on conflict (source_key) do nothing
), values_to_import as (
  select *,case cells[10] when 'SCARSA' then 'low' when 'MEDIA' then 'medium' when 'ABBONDANTE' then 'abundant' end as feed,
    case cells[11] when 'X' then true end as in_hole,
    case cells[12] when 'X' then true end as monthly,
    case cells[13] when 'X' then true end as reduce_water,
    case cells[14] when 'X' then true end as stop_water,
    nullif(cells[15],'') as water_notes
  from source
), provenance as (
  insert into public.catalogue_import_sources(source_key,filename,row_number,source_data,plant_type_id,mapping_notes)
  select 'consociazioni-care:'||line||':'||crop_id,'Tabella_Consociazioni.csv',line,
    jsonb_build_object('species',cells[1],'originalRow',source_row,'organicFeedLevel',cells[10],
      'feedInPlantingHole',cells[11],'monthlyFeed',cells[12],'reduceWaterBeforeHarvest',cells[13],
      'stopWaterBeforeHarvest',cells[14],'wateringNotes',cells[15]),crop_id,
    concat('Only crop care fields were imported.',
      case when g.organic_feed_level is not null and feed is distinct from g.organic_feed_level then ' Kept existing organic feed level.' end,
      case when in_hole is not null and g.feed_in_planting_hole=false then ' Kept existing planting-hole guidance.' end,
      case when monthly is not null and g.monthly_feed=false then ' Kept existing monthly feeding guidance.' end,
      case when reduce_water is not null and g.reduce_water_before_harvest=false then ' Kept existing preharvest watering reduction.' end,
      case when stop_water is not null and g.stop_water_before_harvest=false then ' Kept existing preharvest watering stop.' end,
      case when g.watering_notes is not null and water_notes is distinct from g.watering_notes then ' Kept existing watering notes.' end)
  from values_to_import left join public.plant_guidance g on g.plant_type_id=crop_id and g.cultivar_id is null
  on conflict (source_key) do nothing
)
insert into public.plant_guidance(plant_type_id,organic_feed_level,feed_in_planting_hole,monthly_feed,
  reduce_water_before_harvest,stop_water_before_harvest,watering_notes)
select crop_id,feed,in_hole,monthly,reduce_water,stop_water,water_notes from values_to_import
on conflict(plant_type_id,cultivar_id) do update set
  organic_feed_level=coalesce(plant_guidance.organic_feed_level,excluded.organic_feed_level),
  feed_in_planting_hole=coalesce(plant_guidance.feed_in_planting_hole,excluded.feed_in_planting_hole),
  monthly_feed=coalesce(plant_guidance.monthly_feed,excluded.monthly_feed),
  reduce_water_before_harvest=coalesce(plant_guidance.reduce_water_before_harvest,excluded.reduce_water_before_harvest),
  stop_water_before_harvest=coalesce(plant_guidance.stop_water_before_harvest,excluded.stop_water_before_harvest),
  watering_notes=coalesce(plant_guidance.watering_notes,excluded.watering_notes)
where (plant_guidance.organic_feed_level is null and excluded.organic_feed_level is not null)
   or (plant_guidance.feed_in_planting_hole is null and excluded.feed_in_planting_hole is not null)
   or (plant_guidance.monthly_feed is null and excluded.monthly_feed is not null)
   or (plant_guidance.reduce_water_before_harvest is null and excluded.reduce_water_before_harvest is not null)
   or (plant_guidance.stop_water_before_harvest is null and excluded.stop_water_before_harvest is not null)
   or (plant_guidance.watering_notes is null and excluded.watering_notes is not null);

commit;
