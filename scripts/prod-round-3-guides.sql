-- Round 3 re-check: Mallorca and North Wales copy/photos, plus three draft guides.
-- Safe to re-run. New guides stay drafts.

-- ========== Mallorca ==========
UPDATE travel_guides
SET cover_image_url = 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/mallorca-hero.jpg',
    updated_at = now()
WHERE slug = 'mallorca-hidden-gems';

UPDATE travel_guide_places
SET description = $d$
Banyalbufar sits on the Tramuntana coast, where cultivated terraces look out over the Mediterranean. The Balearic tourism board describes the village and its historic centre, and notes that Malvasía grapes were once prized here. Wineries in the area now offer tours and tastings.

Good for: sunset · wine · coastal drives
FIBI category: Village / Viewpoint
$d$,
    image_url = 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/banyalbufar.jpg',
    source_url = 'https://www.illesbalears.travel/en/mallorca/municipalities/banyalbufar',
    updated_at = now()
WHERE name = 'Banyalbufar'
  AND guide_id = (SELECT id FROM travel_guides WHERE slug = 'mallorca-hidden-gems');

UPDATE travel_guide_places
SET image_url = 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/fornalutx.jpg',
    updated_at = now()
WHERE name = 'Fornalutx'
  AND guide_id = (SELECT id FROM travel_guides WHERE slug = 'mallorca-hidden-gems');

-- ========== North Wales ==========
UPDATE travel_guides
SET cover_image_url = 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/north-wales-hero.jpg',
    updated_at = now()
WHERE slug = 'north-wales-hidden-gems';

UPDATE travel_guide_places
SET description = $d$
Llyn Geirionydd sits among the hills and woodland of Gwydir Forest, with walking routes connecting the lake with nearby Llyn Crafnant. It is also a spot for non-motorised watersports, and the north bank has a monument to Welsh poet Taliesin.

You could combine Geirionydd, Crafnant and Betws-y-Coed into one day.
$d$,
    image_url = 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/llyn-geirionydd.jpg',
    updated_at = now()
WHERE name = 'Llyn Geirionydd'
  AND guide_id = (SELECT id FROM travel_guides WHERE slug = 'north-wales-hidden-gems');

UPDATE travel_guide_places
SET description = $d$
Porthdinllaen is an old fishing village curled around a sheltered bay on the Llŷn Peninsula. You approach on foot rather than driving into the village, which makes arriving at the beach feel even better.

There's clear water, fishing cottages and Tŷ Coch Inn sitting right on the beach. The bay also contains an important seagrass habitat.

Good for: coastal walks · beach days · pub stops · sunsets
$d$,
    image_url = 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/porthdinllaen.jpg',
    updated_at = now()
WHERE name = 'Porthdinllaen'
  AND guide_id = (SELECT id FROM travel_guides WHERE slug = 'north-wales-hidden-gems');

UPDATE travel_guide_places
SET description = replace(description, 'romantic weekend board', 'romantic weekends'),
    updated_at = now()
WHERE name = 'Ynys Llanddwyn'
  AND guide_id = (SELECT id FROM travel_guides WHERE slug = 'north-wales-hidden-gems');

UPDATE travel_guide_places
SET image_url = 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/llyn-crafnant.jpg',
    updated_at = now()
WHERE name = 'Llyn Crafnant'
  AND guide_id = (SELECT id FROM travel_guides WHERE slug = 'north-wales-hidden-gems');

UPDATE travel_guide_places
SET image_url = 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/llynnau-mymbyr.jpg',
    source_url = 'https://www.visitconwy.org.uk/explore/towns-and-villages/capel-curig/',
    updated_at = now()
WHERE name = 'Llynnau Mymbyr'
  AND guide_id = (SELECT id FROM travel_guides WHERE slug = 'north-wales-hidden-gems');

UPDATE travel_guide_places
SET image_url = 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/beddgelert.jpg',
    updated_at = now()
WHERE name = 'Beddgelert & Aberglaslyn Pass'
  AND guide_id = (SELECT id FROM travel_guides WHERE slug = 'north-wales-hidden-gems');

-- ========== Cornwall draft ==========
INSERT INTO travel_guides (
  title, slug, excerpt, introduction,
  destination_name, region, country,
  cover_image_url, seo_title, seo_description,
  status, featured, author_name
) VALUES (
  '8 Cornwall Hidden Gems Worth Saving',
  'cornwall-hidden-gems',
  'Coves, cliff paths and quiet harbours beyond the busiest Cornish beaches.',
  $intro$
Cornwall is more than the best-known beaches. Save a tidal cove, a clifftop theatre, a restored garden and a harbour that still feels like a working port.

These eight places are worth keeping for a slower trip, with notes checked against official visitor pages.
$intro$,
  'Cornwall',
  'South West England',
  'United Kingdom',
  'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/cornwall-hero.jpg',
  '8 Cornwall Hidden Gems Worth Saving | FIBI',
  'Coves, cliff paths, gardens and harbours in Cornwall worth saving to FIBI.',
  'draft',
  false,
  'FIBI'
)
ON CONFLICT (slug) DO UPDATE SET
  title = EXCLUDED.title,
  excerpt = EXCLUDED.excerpt,
  introduction = EXCLUDED.introduction,
  destination_name = EXCLUDED.destination_name,
  region = EXCLUDED.region,
  country = EXCLUDED.country,
  cover_image_url = EXCLUDED.cover_image_url,
  seo_title = EXCLUDED.seo_title,
  seo_description = EXCLUDED.seo_description,
  status = 'draft',
  featured = false,
  published_at = NULL,
  updated_at = now();

DELETE FROM travel_guide_places
WHERE guide_id = (SELECT id FROM travel_guides WHERE slug = 'cornwall-hidden-gems');

INSERT INTO travel_guide_places (
  guide_id, name, description, section, display_order,
  latitude, longitude, location_city, location_country,
  source_url, source_platform, image_url
)
SELECT g.id, v.name, v.description, v.section, v.display_order,
  v.latitude, v.longitude, v.location_city, v.location_country,
  v.source_url, v.source_platform, v.image_url
FROM travel_guides g
CROSS JOIN (VALUES
  (
    'Kynance Cove',
    $d1$
A tidal beach on the Lizard, known for white sand, turquoise water and serpentine rock stacks. The National Trust notes that parking is limited in July, August and September, and there are no lifeguards.

At low tide you can explore caves and rock pools. Check the tide before you linger, as the beach can be cut off.

Good for: swimming · coast path · photography
FIBI category: Beach
$d1$,
    'Coves', 0, 49.9747::float8, -5.2306::float8,
    'The Lizard', 'United Kingdom',
    'https://www.nationaltrust.org.uk/visit/cornwall/kynance-cove',
    'Web', 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/kynance-cove.jpg'
  ),
  (
    'Carnewas at Bedruthan',
    $d2$
The National Trust looks after the clifftop at Carnewas, with views over the Bedruthan Steps sea stacks. The stairs to the beach have been closed since a rock fall in 2019, and visitors are asked not to try another route down.

Stay on the coast path for the view, then continue towards Park Head or Porth Mear.

Good for: clifftop walks · photography
FIBI category: Coast
$d2$,
    'Coast', 1, 50.4795::float8, -5.0418::float8,
    'Bedruthan', 'United Kingdom',
    'https://www.nationaltrust.org.uk/visit/cornwall/carnewas-at-bedruthan',
    'Web', 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/bedruthan-steps.jpg'
  ),
  (
    'Tintagel Castle',
    $d3$
English Heritage cares for Tintagel Castle, whose ruins sit partly on the mainland and partly on the island. A footbridge now links the two halves. Geoffrey of Monmouth later wrote that King Arthur was conceived here.

When the tide is out, you can also walk down to the beach and Merlin’s Cave.

Good for: history · coast · legends
FIBI category: Heritage
$d3$,
    'Heritage', 2, 50.6685::float8, -4.7593::float8,
    'Tintagel', 'United Kingdom',
    'https://www.english-heritage.org.uk/visit/places/tintagel-castle/',
    'Web', 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/tintagel-castle.jpg'
  ),
  (
    'Minack Theatre',
    $d4$
An open-air theatre carved into the cliff above Porthcurno Bay. The Minack was created through the vision and labour of Rowena Cade. You can visit the theatre and garden, or book a performance in the season.

Advance booking is essential in school holidays and strongly advised at other times.

Good for: theatre · gardens · sea views
FIBI category: Culture
$d4$,
    'Culture', 3, 50.0415::float8, -5.6504::float8,
    'Porthcurno', 'United Kingdom',
    'https://www.minack.com/',
    'Web', 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/minack-theatre.jpg'
  ),
  (
    'The Lost Gardens of Heligan',
    $d5$
A Victorian garden near St Austell that was lost to neglect after the First World War, then restored. Heligan now covers more than 200 acres of gardens and estate, including woodland paths and the Jungle.

Good for: gardens · slow walks
FIBI category: Garden
$d5$,
    'Gardens', 4, 50.2826::float8, -4.8127::float8,
    'Pentewan', 'United Kingdom',
    'https://www.heligan.com/',
    'Web', 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/heligan.jpg'
  ),
  (
    'St Michael''s Mount',
    $d6$
A tidal island off Marazion, crowned by a medieval church and castle and still home to a small community. The National Trust and the St Aubyn family manage the Mount together.

Walk the causeway at low tide, or take the boat when the tide is in. Check opening days before you travel.

Good for: history · causeway walk · gardens
FIBI category: Heritage
$d6$,
    'Heritage', 5, 50.1160::float8, -5.4774::float8,
    'Marazion', 'United Kingdom',
    'https://www.nationaltrust.org.uk/visit/cornwall/st-michaels-mount',
    'Web', 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/st-michaels-mount.jpg'
  ),
  (
    'Godrevy',
    $d7$
A wide sandy beach at the far end of St Ives Bay, with cliffs, rock pools and the Godrevy lighthouse offshore. The National Trust looks after the headland. Trinity House built the lighthouse in 1859 to mark the Stones reef.

Good for: beach walks · surfing · coast path
FIBI category: Coast
$d7$,
    'Coast', 6, 50.2396::float8, -5.3928::float8,
    'Gwithian', 'United Kingdom',
    'https://www.nationaltrust.org.uk/visit/cornwall/godrevy',
    'Web', 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/godrevy.jpg'
  ),
  (
    'Charlestown Harbour',
    $d8$
Charlestown Harbour describes itself as the last open 18th-century Georgian harbour in the UK, and part of the Cornwall and West Devon Mining Landscape UNESCO site. Walk the quays, look at the lock gate, and keep it as a harbour stop rather than another beach day.

Good for: harbour walks · maritime history
FIBI category: Harbour
$d8$,
    'Harbours', 7, 50.3326::float8, -4.7570::float8,
    'Charlestown', 'United Kingdom',
    'https://charlestownharbour.com/',
    'Web', 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/charlestown.jpg'
  )
) AS v(name, description, section, display_order, latitude, longitude, location_city, location_country, source_url, source_platform, image_url)
WHERE g.slug = 'cornwall-hidden-gems';

-- ========== Dorset Coast draft ==========
INSERT INTO travel_guides (
  title, slug, excerpt, introduction,
  destination_name, region, country,
  cover_image_url, seo_title, seo_description,
  status, featured, author_name
) VALUES (
  '8 Dorset Coast Hidden Gems Worth Saving',
  'dorset-coast-hidden-gems',
  'Coves, chalk stacks and a village that opens only on certain days.',
  $intro$
The Dorset coast is famous for Durdle Door, and still full of quieter stops nearby: a forming cove, a stone ledge, a fossil bay and a village you can only visit when the ranges are open.

These eight places sit on or near the Jurassic Coast. Check access before you go, especially at Tyneham.
$intro$,
  'Dorset',
  'South West England',
  'United Kingdom',
  'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/dorset-hero.jpg',
  '8 Dorset Coast Hidden Gems Worth Saving | FIBI',
  'Coves, chalk stacks and quieter Dorset coast stops worth saving to FIBI.',
  'draft',
  false,
  'FIBI'
)
ON CONFLICT (slug) DO UPDATE SET
  title = EXCLUDED.title,
  excerpt = EXCLUDED.excerpt,
  introduction = EXCLUDED.introduction,
  destination_name = EXCLUDED.destination_name,
  region = EXCLUDED.region,
  country = EXCLUDED.country,
  cover_image_url = EXCLUDED.cover_image_url,
  seo_title = EXCLUDED.seo_title,
  seo_description = EXCLUDED.seo_description,
  status = 'draft',
  featured = false,
  published_at = NULL,
  updated_at = now();

DELETE FROM travel_guide_places
WHERE guide_id = (SELECT id FROM travel_guides WHERE slug = 'dorset-coast-hidden-gems');

INSERT INTO travel_guide_places (
  guide_id, name, description, section, display_order,
  latitude, longitude, location_city, location_country,
  source_url, source_platform, image_url
)
SELECT g.id, v.name, v.description, v.section, v.display_order,
  v.latitude, v.longitude, v.location_city, v.location_country,
  v.source_url, v.source_platform, v.image_url
FROM travel_guides g
CROSS JOIN (VALUES
  (
    'Durdle Door',
    $e1$
A limestone arch on the Jurassic Coast, a short walk from Lulworth Cove. The path is steep in places, so walking shoes help more than beach shoes.

Save it with Lulworth Cove and Stair Hole if you want one coast day rather than three separate pins.

Good for: coast walks · photography
FIBI category: Coast
$e1$,
    'Coast', 0, 50.6214::float8, -2.2767::float8,
    'West Lulworth', 'United Kingdom',
    'https://www.jurassiccoast.org/',
    'Web', 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/durdle-door.jpg'
  ),
  (
    'Lulworth Cove',
    $e2$
A nearly circular bay just east of Durdle Door. The Lulworth Estate describes the cove, the nearby Crumple and Stair Hole as places where you can see how the coast is being shaped.

Park at Lulworth Cove and walk the coast path from there.

Good for: swimming · coast walks
FIBI category: Coast
$e2$,
    'Coast', 1, 50.6186::float8, -2.2472::float8,
    'West Lulworth', 'United Kingdom',
    'https://lulworth.com/visit/places-to-visit/lulworth-cove/',
    'Web', 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/lulworth-cove.jpg'
  ),
  (
    'Stair Hole',
    $e3$
A small cove just west of Lulworth Cove. From the viewpoint you can see caves, arches and the folded rock of the Lulworth Crumple. The Lulworth Estate describes an embryonic cove forming behind the eroding Portland Stone.

It is about a five-minute walk from Lulworth Cove.

Good for: geology · short walks
FIBI category: Coast
$e3$,
    'Coast', 2, 50.6181::float8, -2.2506::float8,
    'West Lulworth', 'United Kingdom',
    'https://lulworth.com/visit/places-to-visit/lulworth-crumple-stair-hole/',
    'Web', 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/stair-hole.jpg'
  ),
  (
    'Dancing Ledge',
    $e4$
A flat rock shelf left by quarrying on the south Purbeck coast. The National Trust describes it as a popular picnic and swimming spot, reached by steep, uneven paths from Spyway.

Stay back from the edges, and do not rely on a phone signal along this stretch.

Good for: coast walks · picnics
FIBI category: Coast
$e4$,
    'Coast', 3, 50.5926::float8, -1.9978::float8,
    'Langton Matravers', 'United Kingdom',
    'https://www.nationaltrust.org.uk/visit/dorset/spyway',
    'Web', 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/dancing-ledge.jpg'
  ),
  (
    'Tyneham Village',
    $e5$
A village evacuated in 1943 for military training. GOV.UK publishes the 2027 access dates: Tyneham is open most weekends, with some closed weekends, and every day in listed holiday periods.

Check the official access times before you travel. Opening can change at short notice.

Good for: history · coast walks
FIBI category: Heritage
$e5$,
    'Heritage', 4, 50.6230::float8, -2.1690::float8,
    'Tyneham', 'United Kingdom',
    'https://www.gov.uk/government/publications/lulworth-access-times',
    'Web', 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/tyneham.jpg'
  ),
  (
    'Kimmeridge Bay',
    $e6$
A Jurassic Coast bay with rock ledges, fossils and a marine wildlife centre run by Dorset Wildlife Trust. Kimmeridge is a Marine Conservation Zone, so follow the seashore code.

There is a road toll for parking. The Wild Seas Centre closes for the winter.

Good for: rock pooling · fossils · snorkelling
FIBI category: Coast
$e6$,
    'Coast', 5, 50.6097::float8, -2.1286::float8,
    'Kimmeridge', 'United Kingdom',
    'https://www.dorsetwildlifetrust.org.uk/wild-seas-centre',
    'Web', 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/kimmeridge.jpg'
  ),
  (
    'Old Harry Rocks',
    $e7$
Chalk stacks at the eastern end of the Jurassic Coast, reached on a clifftop walk from Studland. The National Trust asks visitors to keep well back from the sheer edges.

The walk from South Beach car park is about 3.5 miles there and back.

Good for: coast walks · photography
FIBI category: Coast
$e7$,
    'Coast', 6, 50.6425::float8, -1.9228::float8,
    'Studland', 'United Kingdom',
    'https://www.nationaltrust.org.uk/visit/dorset/studland-bay/old-harry-rocks-walk',
    'Web', 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/old-harry.jpg'
  ),
  (
    'Corfe Castle',
    $e8$
A royal castle above the village of Corfe Castle, partly destroyed in the English Civil War. The National Trust looks after the ruins, with views across Purbeck.

It pairs well with a coast day, or with the Swanage Railway when it is running.

Good for: history · views
FIBI category: Heritage
$e8$,
    'Heritage', 7, 50.6396::float8, -2.0567::float8,
    'Corfe Castle', 'United Kingdom',
    'https://www.nationaltrust.org.uk/visit/dorset/corfe-castle',
    'Web', 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/corfe-castle.jpg'
  )
) AS v(name, description, section, display_order, latitude, longitude, location_city, location_country, source_url, source_platform, image_url)
WHERE g.slug = 'dorset-coast-hidden-gems';

-- ========== Scotland weekend draft ==========
INSERT INTO travel_guides (
  title, slug, excerpt, introduction,
  destination_name, region, country,
  cover_image_url, seo_title, seo_description,
  status, featured, author_name
) VALUES (
  '8 Places for a Scotland Weekend',
  'scotland-weekend-hidden-gems',
  'Villages, palaces and loch shores that fit a slower Scottish weekend.',
  $intro$
A Scotland weekend does not have to be a race around the whole country. Save a Fife village, a palace garden, a castle on a crag, and a loch you can walk beside.

These eight places work as a short break from Edinburgh or Glasgow, with notes checked against official visitor pages.
$intro$,
  'Scotland',
  'Scotland',
  'United Kingdom',
  'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/scotland-hero.jpg',
  '8 Places for a Scotland Weekend | FIBI',
  'Villages, palaces, castles and lochs for a slower Scotland weekend, worth saving to FIBI.',
  'draft',
  false,
  'FIBI'
)
ON CONFLICT (slug) DO UPDATE SET
  title = EXCLUDED.title,
  excerpt = EXCLUDED.excerpt,
  introduction = EXCLUDED.introduction,
  destination_name = EXCLUDED.destination_name,
  region = EXCLUDED.region,
  country = EXCLUDED.country,
  cover_image_url = EXCLUDED.cover_image_url,
  seo_title = EXCLUDED.seo_title,
  seo_description = EXCLUDED.seo_description,
  status = 'draft',
  featured = false,
  published_at = NULL,
  updated_at = now();

DELETE FROM travel_guide_places
WHERE guide_id = (SELECT id FROM travel_guides WHERE slug = 'scotland-weekend-hidden-gems');

INSERT INTO travel_guide_places (
  guide_id, name, description, section, display_order,
  latitude, longitude, location_city, location_country,
  source_url, source_platform, image_url
)
SELECT g.id, v.name, v.description, v.section, v.display_order,
  v.latitude, v.longitude, v.location_city, v.location_country,
  v.source_url, v.source_platform, v.image_url
FROM travel_guides g
CROSS JOIN (VALUES
  (
    'Culross',
    $f1$
A Fife village with cobbled streets, red pantiles and Culross Palace. The National Trust for Scotland describes it as Scotland’s most complete example of a 17th- and 18th-century burgh.

Palace entry is timed. The village streets can be walked without a ticket.

Good for: village walks · history
FIBI category: Village
$f1$,
    'Villages', 0, 56.0553::float8, -3.6286::float8,
    'Culross', 'United Kingdom',
    'https://www.nts.org.uk/visit/places/culross',
    'Web', 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/culross.jpg'
  ),
  (
    'Falkland Palace',
    $f2$
A royal hunting lodge in Fife, used by Mary, Queen of Scots. The National Trust for Scotland looks after the palace, garden and one of Britain’s oldest real tennis courts.

Good for: gardens · history
FIBI category: Heritage
$f2$,
    'Heritage', 1, 56.2536::float8, -3.2064::float8,
    'Falkland', 'United Kingdom',
    'https://www.nts.org.uk/visit/places/falkland-palace',
    'Web', 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/falkland.jpg'
  ),
  (
    'Stirling Castle',
    $f3$
A castle on a volcanic crag above Stirling. Historic Environment Scotland cares for the Great Hall, the Royal Palace and the ramparts, with wide views over the surrounding country.

The car park is closed except for coaches and accessible parking, so check the visit page before you drive up.

Good for: history · views
FIBI category: Heritage
$f3$,
    'Heritage', 2, 56.1238::float8, -3.9478::float8,
    'Stirling', 'United Kingdom',
    'https://www.historicenvironment.scot/visit-a-place/places/stirling-castle/',
    'Web', 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/stirling-castle.jpg'
  ),
  (
    'Loch Katrine',
    $f4$
A loch in Loch Lomond & The Trossachs National Park. VisitScotland highlights boat trips from Trossachs Pier, including the steamship Sir Walter Scott, and walks around the shore.

Good for: boat trips · loch walks
FIBI category: Nature
$f4$,
    'Lochs', 3, 56.2570::float8, -4.5160::float8,
    'Trossachs', 'United Kingdom',
    'https://www.visitscotland.com/places-to-go/loch-lomond',
    'Web', 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/loch-katrine.jpg'
  ),
  (
    'Dunkeld Cathedral',
    $f5$
A cathedral beside the River Tay. Historic Environment Scotland notes that relics of St Columba were brought here in 849. The nave is currently closed for conservation, while the grounds and the working choir remain open.

Good for: history · riverside walks
FIBI category: Heritage
$f5$,
    'Heritage', 4, 56.5654::float8, -3.5864::float8,
    'Dunkeld', 'United Kingdom',
    'https://www.historicenvironment.scot/visit-a-place/places/dunkeld-cathedral/',
    'Web', 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/dunkeld.jpg'
  ),
  (
    'St Andrews',
    $f6$
A coastal town in Fife with beaches, cathedral ruins and the Old Course. VisitScotland describes St Andrews as a place of pilgrimage, golf and university history, with East and West Sands on either side of the town.

Good for: beaches · history · walks
FIBI category: Town
$f6$,
    'Towns', 5, 56.3398::float8, -2.7967::float8,
    'St Andrews', 'United Kingdom',
    'https://www.visitscotland.com/places-to-go/st-andrews',
    'Web', 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/st-andrews.jpg'
  ),
  (
    'Urquhart Castle',
    $f7$
Castle ruins on a rocky promontory on Loch Ness, near Drumnadrochit. Historic Environment Scotland describes more than 1,000 years of history here, with views up and down the loch from Grant Tower.

Good for: history · loch views
FIBI category: Heritage
$f7$,
    'Heritage', 6, 57.3242::float8, -4.4418::float8,
    'Drumnadrochit', 'United Kingdom',
    'https://www.historicenvironment.scot/visit-a-place/places/urquhart-castle/',
    'Web', 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/urquhart-castle.jpg'
  ),
  (
    'Glencoe',
    $f8$
A Highland glen of steep mountains, river and open road. It is a longer drive than the Fife stops, so it suits a weekend that heads north rather than a single afternoon from Edinburgh.

Good for: mountain scenery · road trips
FIBI category: Nature
$f8$,
    'Highlands', 7, 56.6826::float8, -5.1023::float8,
    'Glencoe', 'United Kingdom',
    'https://www.visitscotland.com/places-to-go/glencoe',
    'Web', 'https://yjvztlidisxkxkarjfce.supabase.co/storage/v1/object/public/screenshots/guides/glencoe.jpg'
  )
) AS v(name, description, section, display_order, latitude, longitude, location_city, location_country, source_url, source_platform, image_url)
WHERE g.slug = 'scotland-weekend-hidden-gems';
