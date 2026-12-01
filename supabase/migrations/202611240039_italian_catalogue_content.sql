begin;

-- Exact source-text mappings reviewed against the connected catalogue on 24 Nov 2026.
-- Only display text is translated: no horticultural facts, source records, versions,
-- IDs, rules, numeric recommendations, garden plans or history are modified.
-- Unknown/new source strings keep their original fallback. Existing translations win.
do $seed$
declare seed_entity text; source_row record; item record; italian jsonb; english jsonb;
  dictionary jsonb := $translations${
  "Artichoke": "Carciofo",
  "Arugula": "Rucola",
  "Asparagus": "Asparago",
  "Baby leaf chard": "Bietola da taglio",
  "Baby leaf chicory": "Cicoria da taglio",
  "Baby leaf lettuce": "Lattuga da taglio",
  "Basil": "Basilico",
  "Bean": "Fagiolo",
  "Beetroot": "Barbabietola da orto",
  "Black kale": "Cavolo nero",
  "Broccoli": "Broccolo",
  "Brussels sprouts": "Cavolini di Bruxelles",
  "Cabbage": "Cavolo cappuccio",
  "Cardoon": "Cardo",
  "Carrot": "Carota",
  "Cauliflower": "Cavolfiore",
  "Celery": "Sedano",
  "Chickpea": "Cece",
  "Corn": "Mais",
  "Corn salad": "Valerianella",
  "Cucumber": "Cetriolo",
  "Curly endive and escarole": "Indivia riccia e scarola",
  "Eggplant": "Melanzana",
  "Fava bean": "Fava",
  "Fennel": "Finocchio",
  "Garlic": "Aglio",
  "Green bean": "Fagiolino",
  "Head chicory": "Cicoria da cespo",
  "Head lettuce": "Lattuga da cespo",
  "Hot pepper": "Peperoncino",
  "Jerusalem artichoke": "Topinambur",
  "Kohlrabi": "Cavolo rapa",
  "Leek": "Porro",
  "Lentil": "Lenticchia",
  "Melon": "Melone",
  "Okra": "Gombo",
  "Pak choi": "Pak choi",
  "Parsley": "Prezzemolo",
  "Parsnip": "Pastinaca",
  "Pea": "Pisello",
  "Peanut": "Arachide",
  "Potato": "Patata",
  "Pumpkin / winter squash": "Zucca",
  "Radicchio": "Radicchio",
  "Radish": "Ravanello",
  "Savoy cabbage": "Cavolo verza",
  "Shallot": "Scalogno",
  "Spinach": "Spinacio",
  "Spring onion": "Cipollotto",
  "Strawberry": "Fragola",
  "Summer onion": "Cipolla estiva",
  "Sweet pepper": "Peperone dolce",
  "Swiss chard": "Bietola da coste",
  "Tomato": "Pomodoro",
  "Turnip": "Rapa",
  "Turnip greens": "Cime di rapa",
  "Watermelon": "Anguria",
  "Winter onion": "Cipolla invernale",
  "Zucchini": "Zucchino",
  "Apiaceae": "Apiacee",
  "Asteraceae": "Asteracee",
  "Brassicaceae": "Brassicacee",
  "Chenopodiaceae": "Chenopodiacee",
  "Cucurbitaceae": "Cucurbitacee",
  "Fabaceae": "Fabacee",
  "Lamiaceae": "Lamiacee",
  "Liliaceae": "Liliacee",
  "Malvaceae": "Malvacee",
  "Poaceae": "Poacee",
  "Rosaceae": "Rosacee",
  "Solanaceae": "Solanacee",
  "Valerianaceae": "Valerianacee",
  "Cardboard": "Cartone",
  "Compost": "Compost",
  "Bark": "Corteccia",
  "Hay": "Fieno",
  "Leaves": "Foglie",
  "Straw": "Paglia",
  "Grass Clippings": "Sfalci d’erba",
  "Landscape Fabric": "Telo sintetico",
  "Organic mulch": "Pacciamatura organica",
  "Synthetic mulch": "Pacciamatura sintetica",
  "Living mulch": "Pacciamatura viva",
  "Demo seed mixture (test only)": "Miscuglio di semi dimostrativo (solo per test)",
  "Dummy mixture for editor testing only. The 50/50 composition is illustrative; replace it with your real mixture.": "Miscuglio fittizio solo per provare l’editor. La composizione 50/50 è illustrativa; sostituiscila con il miscuglio reale.",
  "Central and northern Italy": "Italia centrale e settentrionale",
  "Reference calendar for central and northern Italy, including Pianura Padana.": "Calendario di riferimento per l’Italia centrale e settentrionale, inclusa la Pianura Padana.",
  "Beet/chard": "Barbabietola/bietola",
  "Beets/chard": "Barbabietole/bietole",
  "Brassicas": "Brassicacee",
  "Chicory": "Cicoria",
  "Lettuce": "Lattuga",
  "Onion": "Cipolla",
  "Pepper": "Peperone",
  "Pumpkin": "Zucca",
  "Alliums": "Agliacee",
  "Chicory/lettuce": "Cicoria/lattuga",
  "Composites": "Composite",
  "Cucurbits": "Cucurbitacee",
  "Grasses": "Graminacee",
  "Leeks": "Porri",
  "Legumes": "Leguminose",
  "Salad greens": "Ortaggi da insalata",
  "Tomatoes": "Pomodori",
  "Umbellifers": "Ombrellifere",
  "Always let the soil dry out between waterings": "Lascia sempre asciugare il terreno tra un’irrigazione e l’altra",
  "At cob formation and swelling": "Alla formazione e all’ingrossamento delle pannocchie",
  "At transplanting, then weekly only in drought": "Al trapianto, poi settimanalmente solo in caso di siccità",
  "Avoid water shortage before and during flowering": "Evita carenze d’acqua prima e durante la fioritura",
  "Drought resistant": "Resistente alla siccità",
  "Frequent watering with moderate volumes": "Irrigazioni frequenti con volumi moderati",
  "Frequent watering, avoiding standing water": "Irrigazioni frequenti, evitando i ristagni",
  "Frequent watering, avoiding standing water. Watering irregularly gives a stronger flavour": "Irrigazioni frequenti, evitando i ristagni. Irrigare in modo irregolare conferisce un sapore più intenso",
  "Frequent, avoiding standing water, in hot dry periods": "Frequente nei periodi caldi e secchi, evitando i ristagni",
  "Frequent, no standing water": "Frequente, senza ristagni",
  "Frequent, no standing water, reduce before harvest": "Frequente, senza ristagni; riduci prima della raccolta",
  "Frequent, without wetting the leaves": "Frequente, senza bagnare le foglie",
  "In drought, weekly during bulb swelling": "In caso di siccità, settimanalmente durante l’ingrossamento dei bulbi",
  "In dry periods, light but frequent watering": "Nei periodi secchi, irrigazioni leggere ma frequenti",
  "Light but frequent watering": "Irrigazioni leggere ma frequenti",
  "Low water needs. Water in drought": "Fabbisogno idrico ridotto. Irriga in caso di siccità",
  "Low water needs. Water only in drought": "Fabbisogno idrico ridotto. Irriga solo in caso di siccità",
  "Regular watering, avoiding standing water": "Irrigazioni regolari, evitando i ristagni",
  "Sensitive to water shortage and standing water. Grafted plants are less delicate": "Sensibile alle carenze d’acqua e ai ristagni. Le piante innestate sono meno delicate",
  "Sensitive to water shortage and standing water. Raised beds recommended": "Sensibile alle carenze d’acqua e ai ristagni. Si consigliano aiuole rialzate",
  "Water generously at fruit set and end of swelling": "Irriga abbondantemente all’allegagione e alla fine dell’ingrossamento dei frutti",
  "Water generously at fruit set and fruit swelling": "Irriga abbondantemente all’allegagione e durante l’ingrossamento dei frutti",
  "Water generously every other day in very hot periods": "Irriga abbondantemente a giorni alterni nei periodi molto caldi",
  "Water generously in dry periods": "Irriga abbondantemente nei periodi secchi",
  "Weekly during dry spells": "Settimanalmente nei periodi secchi",
  "Weekly during production, in case of drought": "Settimanalmente durante la produzione, in caso di siccità",
  "Weekly during root swelling, no standing water": "Settimanalmente durante l’ingrossamento delle radici, senza ristagni",
  "Weekly only in case of drought": "Settimanalmente solo in caso di siccità"
}$translations$::jsonb;
begin
  foreach seed_entity in array array['plant_families','plant_types','plant_cultivars','seed_mixtures','mulch_types','mulch_categories','calendar_profiles','plant_guidance','plant_depths','plant_calendar_entries','companion_rules','rotation_rules'] loop
    for source_row in select * from public.catalogue_translation_entries where catalogue_translation_entries.entity = seed_entity loop
      italian := '{}'::jsonb; english := '{}'::jsonb;
      for item in select * from jsonb_each_text(source_row.source) loop
        if item.value is not null and dictionary ? item.value then
          italian := italian || jsonb_build_object(item.key, dictionary->>item.value);
          english := english || jsonb_build_object(item.key, item.value);
        end if;
      end loop;
      if italian <> '{}'::jsonb then
        execute format('insert into public.%I(entry_id,locale,source_version,fields,source_fields) values($1,$2,$3,$4,$5) on conflict(entry_id,locale) do nothing', seed_entity || '_translations')
          using source_row.entry_id, 'it', source_row.source_version, italian, source_row.source;
        execute format('insert into public.%I(entry_id,locale,source_version,fields,source_fields) values($1,$2,$3,$4,$5) on conflict(entry_id,locale) do nothing', seed_entity || '_translations')
          using source_row.entry_id, 'en', source_row.source_version, english, source_row.source;
      end if;
    end loop;
  end loop;
end;
$seed$;

notify pgrst, 'reload schema';
commit;
