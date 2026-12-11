const APP_VERSION = 'v30';
const STATIC_CACHE_NAME = `family-hub-${APP_VERSION}`;
const DAILY_WORD_ANCHOR = '2026-12-01';
const DAILY_VIDEO_CACHE = 'famhub-daily-video-v2';
const FIREBASE_DB_URL = 'https://famhub-shklr-sync-default-rtdb.firebaseio.com';
const SYNC_KEY_STORAGE = 'famhub_sync_key';
const DISMISSED_STORAGE = 'famhub_dismissed';
const LAST_CMD_STORAGE = 'famhub_last_cmd_id';
const WALL_RECEIVER_STORAGE = 'famhub_wall_receiver';
const SYNC_KEY_LEN = 24;
const REMOTE_APP_ORIGIN = 'https://sergioshklr.github.io/famhub';
const SYNC_CMD_MAX_AGE_MS = 60 * 1000;
const SYNC_STATE_HEARTBEAT_MS = 6000;
const SYNC_ONLINE_MS = 25000;
const DAILY_VIDEO_CACHE_LEGACY = ['famhub-daily-video-v1'];
const DAILY_CC_KEY = 'hub_daily_cc';
const DAILY_CC_MODES = ['en', 'pt', 'off'];
const DAILY_WORD_CATALOG_URL = './daily-word-catalog.json';
const DAILY_WORD_VIDEOS = [];
let dailyWordCatalogPromise = null;

function dailyCaptionUrl(entry, lang) {
  if (!entry) return '';
  if (lang === 'pt') return entry.ptVtt || `./assets/captions/${entry.id}.pt.vtt`;
  return entry.enVtt || `./assets/captions/${entry.id}.en.vtt`;
}

function normalizeDailyWordEntry(raw) {
  const id = raw && (raw.id || raw.slug);
  if (!raw || !id) return null;
  return {
    id,
    title: raw.title || '',
    quote: raw.quote || '',
    reference: raw.reference || '',
    url: raw.url || raw.videoUrl || '',
    enVtt: raw.enVtt || `./assets/captions/${id}.en.vtt`,
    ptVtt: raw.ptVtt || `./assets/captions/${id}.pt.vtt`
  };
}

async function loadDailyWordCatalog() {
  if (DAILY_WORD_VIDEOS.length) return DAILY_WORD_VIDEOS;
  if (dailyWordCatalogPromise) return dailyWordCatalogPromise;
  dailyWordCatalogPromise = (async () => {
    const res = await fetch(DAILY_WORD_CATALOG_URL);
    if (!res || !res.ok) throw new Error('Daily Word catalog failed to load');
    const data = await res.json();
    const list = Array.isArray(data) ? data : ((data && data.videos) || []);
    const next = list.map(normalizeDailyWordEntry).filter(Boolean);
    DAILY_WORD_VIDEOS.length = 0;
    next.forEach((entry) => DAILY_WORD_VIDEOS.push(entry));
    return DAILY_WORD_VIDEOS;
  })();
  try {
    return await dailyWordCatalogPromise;
  } catch (err) {
    dailyWordCatalogPromise = null;
    throw err;
  }
}

async function prefetchDailyCaptions(entry) {
  const target = entry || getDailyWordEntry();
  if (!target || !target.id) return;
  const urls = [dailyCaptionUrl(target, 'en'), dailyCaptionUrl(target, 'pt')].filter(Boolean);
  try {
    const cache = (window.caches && typeof caches.open === 'function')
      ? await caches.open(STATIC_CACHE_NAME)
      : null;
    await Promise.all(urls.map(async (url) => {
      const res = await fetch(url);
      if (res && res.ok && cache) {
        try { await cache.put(url, res.clone()); } catch (err) { /* ignore */ }
      }
    }));
  } catch (err) {
    // Captions can still load from the network when the player opens.
  }
}

// --- CONFIGURATION ---
// Curated Art Mode photo themes. Every URL was verified HTTP 200 (image/jpeg).
const PHOTO_THEMES = {
  geo: {
    label: 'Geo',
    photos: [
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/ec/Lower_Antelope_Canyon_November_2018_008.jpg/1920px-Lower_Antelope_Canyon_November_2018_008.jpg', label: 'Lower Antelope Canyon' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f7/Bryce_Canyon_Amphitheater_Hoodoos_Panorama.jpg/1920px-Bryce_Canyon_Amphitheater_Hoodoos_Panorama.jpg', label: 'Bryce Canyon hoodoos' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/93/Bryce_Amphitheater_from_Sunrise_Point%2C_Bryce_Canyon_National_Park%2C_Utah.jpg/1920px-Bryce_Amphitheater_from_Sunrise_Point%2C_Bryce_Canyon_National_Park%2C_Utah.jpg', label: 'Bryce Canyon at sunrise' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/01/Grand_Canyon_Powell_Point_Evening_Light_02_2013.jpg/1920px-Grand_Canyon_Powell_Point_Evening_Light_02_2013.jpg', label: 'Grand Canyon evening light' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b9/Le_Grand_Canyon_du_Colorado_panorama_en_2016.JPG/1920px-Le_Grand_Canyon_du_Colorado_panorama_en_2016.JPG', label: 'Grand Canyon panorama' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/85/Zhangye_Danxia_National_Geopark.jpg/1920px-Zhangye_Danxia_National_Geopark.jpg', label: 'Zhangye Danxia' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e6/Petermann_Ranges_%28AU%29%2C_Uluru-Kata_Tjuta_National_Park%2C_Uluru_--_2019_--_3688.jpg/1920px-Petermann_Ranges_%28AU%29%2C_Uluru-Kata_Tjuta_National_Park%2C_Uluru_--_2019_--_3688.jpg', label: 'Uluru' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/94/038_Svartifoss_waterfall_%28Iceland%29_Photo_by_Giles_Laurent.jpg/1920px-038_Svartifoss_waterfall_%28Iceland%29_Photo_by_Giles_Laurent.jpg', label: 'Svartifoss basalt columns' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/60/Forrest_Gump_Point_Monument_Valley_November_2018_001.jpg/1920px-Forrest_Gump_Point_Monument_Valley_November_2018_001.jpg', label: 'Monument Valley' }
    ]
  },
  fauna: {
    label: 'Fauna',
    photos: [
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/52/Savanna_Elephants_%28Loxodonta_africana%29_family_..._%2852844381572%29.jpg/1920px-Savanna_Elephants_%28Loxodonta_africana%29_family_..._%2852844381572%29.jpg', label: 'Savanna elephants' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/68/Makalali_Game_Reserve_%28ZA%29%2C_Elefant_--_2024_--_1806.jpg/1920px-Makalali_Game_Reserve_%28ZA%29%2C_Elefant_--_2024_--_1806.jpg', label: 'Elephant at Makalali' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/ba/Yellowstone_National_Park_%28WY%2C_USA%29%2C_Upper_Geyser_Basin%2C_Bison_--_2022_--_2582.jpg/1920px-Yellowstone_National_Park_%28WY%2C_USA%29%2C_Upper_Geyser_Basin%2C_Bison_--_2022_--_2582.jpg', label: 'Yellowstone bison' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/48/Deer_and_Fog_in_Big_Meadows_%2844883257445%29.jpg/1920px-Deer_and_Fog_in_Big_Meadows_%2844883257445%29.jpg', label: 'Deer in Big Meadows fog' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2e/Roe_deer_in_morning_mist_Lower_Havel_Valley.jpg/1920px-Roe_deer_in_morning_mist_Lower_Havel_Valley.jpg', label: 'Roe deer in morning mist' }
    ]
  },
  flora: {
    label: 'Flora',
    photos: [
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/03/Lavender_field_and_Mont_Ventoux.jpg/1920px-Lavender_field_and_Mont_Ventoux.jpg', label: 'Lavender and Mont Ventoux' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/35/Lavender_Field_Provence_France_021.JPG/1920px-Lavender_Field_Provence_France_021.JPG', label: 'Provence lavender field' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/78/Sun_through_the_redwoods.jpg/1920px-Sun_through_the_redwoods.jpg', label: 'Sun through the redwoods' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/6/69/Sunflower_field_in_Italy.jpg', label: 'Sunflower field in Italy' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/ea/Sunflower_landscape_%288079990962%29.jpg/1920px-Sunflower_landscape_%288079990962%29.jpg', label: 'Sunflower landscape' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/32/Netherlands-4031_-_Bulb_Fields_%2811612856506%29.jpg/1920px-Netherlands-4031_-_Bulb_Fields_%2811612856506%29.jpg', label: 'Tulip fields in the Netherlands' }
    ]
  },
  beach: {
    label: 'Beach',
    photos: [
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/de/Koh_Lipe_%28island%29%2C_Tropical_beach%2C_Thailand.jpg/1920px-Koh_Lipe_%28island%29%2C_Tropical_beach%2C_Thailand.jpg', label: 'Koh Lipe beach' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/18/Koh_Lipe_%28island%29%2C_Tropical_beach_2%2C_Thailand.jpg/1920px-Koh_Lipe_%28island%29%2C_Tropical_beach_2%2C_Thailand.jpg', label: 'Koh Lipe shore' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e2/Malapascua_%28island%29%2C_Tropical_beach%2C_Turquoise_water%2C_Philippines.jpg/1920px-Malapascua_%28island%29%2C_Tropical_beach%2C_Turquoise_water%2C_Philippines.jpg', label: 'Malapascua turquoise water' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/51/Havelock_Island%2C_Mangrove_tree_on_the_beach%2C_Andaman_Islands.jpg/1920px-Havelock_Island%2C_Mangrove_tree_on_the_beach%2C_Andaman_Islands.jpg', label: 'Havelock Island' }
    ]
  },
  mountains: {
    label: 'Mountains',
    photos: [
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f0/Valley_View_Yosemite_August_2013_002.jpg/1920px-Valley_View_Yosemite_August_2013_002.jpg', label: 'Yosemite Valley View' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c3/Mount_Fitz_Roy_at_Sunset.jpg/1920px-Mount_Fitz_Roy_at_Sunset.jpg', label: 'Fitz Roy at sunset' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/4/49/Cuernos_del_Paine_from_Lake_Peho%C3%A9.jpg', label: 'Cuernos del Paine' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/e/ee/Torres_del_Paine_%28Chile%29.jpg', label: 'Torres del Paine' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2d/A_view_towards_Torres_Del_Paine.jpg/1920px-A_view_towards_Torres_Del_Paine.jpg', label: 'Toward Torres del Paine' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/91/Matterhorn_Riffelsee.jpg/1920px-Matterhorn_Riffelsee.jpg', label: 'Matterhorn from the Riffelsee' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/80/Eiger_M%C3%B6nch_Jungfrau_bei_Abendrot.jpg/1920px-Eiger_M%C3%B6nch_Jungfrau_bei_Abendrot.jpg', label: 'Eiger, Mönch and Jungfrau' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f6/Lake_Moraine-Banff_National_Park.jpg/1920px-Lake_Moraine-Banff_National_Park.jpg', label: 'Moraine Lake, Banff' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f8/Peyto_Lake.jpg/1920px-Peyto_Lake.jpg', label: 'Peyto Lake' }
    ]
  },
  seasons: {
    label: 'Seasons',
    photos: [
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/92/Autumn-forest-foliage-country-road_-_West_Virginia_-_ForestWander.jpg/1920px-Autumn-forest-foliage-country-road_-_West_Virginia_-_ForestWander.jpg', label: 'Autumn country road' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/18/Autumn-foliage-mountain-sunset_-_West_Virginia_-_ForestWander.jpg/1920px-Autumn-foliage-mountain-sunset_-_West_Virginia_-_ForestWander.jpg', label: 'Autumn mountain sunset' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c9/Winter_landscape_of_Carpathian_forest.jpg/1920px-Winter_landscape_of_Carpathian_forest.jpg', label: 'Carpathian winter forest' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/a/ae/Winter-Snow-Stream-Forest_-_West_Virginia_-_ForestWander.jpg', label: 'Winter snow stream' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c1/River_gorge_with_red_bridge_and_cherry_blossoms_at_a_hot-spring_area%2C_Kochi_Prefecture%2C_March_2014.jpg/1920px-River_gorge_with_red_bridge_and_cherry_blossoms_at_a_hot-spring_area%2C_Kochi_Prefecture%2C_March_2014.jpg', label: 'Spring cherry blossoms, Kochi' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/03/Lavender_field_and_Mont_Ventoux.jpg/1920px-Lavender_field_and_Mont_Ventoux.jpg', label: 'Summer lavender fields' }
    ]
  },
  texas: {
    label: 'Texas',
    photos: [
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b8/The_Alamo_%28facade%29.jpg/1920px-The_Alamo_%28facade%29.jpg', label: 'The Alamo, San Antonio' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f8/River_walk_with_tower.jpg/1920px-River_walk_with_tower.jpg', label: 'San Antonio River Walk' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/df/TexasStateCapitol-2010-01.JPG/1920px-TexasStateCapitol-2010-01.JPG', label: 'Texas State Capitol, Austin' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/64/Big_Bend_Santa_Elena_Canyon_2006.JPG/1920px-Big_Bend_Santa_Elena_Canyon_2006.JPG', label: 'Santa Elena Canyon, Big Bend' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/0f/Space_Center_Houston_Saturn_V.jpg/1920px-Space_Center_Houston_Saturn_V.jpg', label: 'Saturn V at Space Center Houston' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5a/Lighthouse_at_Palo_Duro_Canyon_State_Park.jpg/1920px-Lighthouse_at_Palo_Duro_Canyon_State_Park.jpg', label: 'Lighthouse formation, Palo Duro Canyon' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/34/Fort_Worth_Stockyards_Historic_District.jpg/1920px-Fort_Worth_Stockyards_Historic_District.jpg', label: 'Fort Worth Stockyards' }
    ]
  },
  florida: {
    label: 'Florida',
    photos: [
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9a/Seven_Mile_Bridge%2C_Florida_Keys_aerial_%282003%29.jpg/1920px-Seven_Mile_Bridge%2C_Florida_Keys_aerial_%282003%29.jpg', label: 'Seven Mile Bridge, Florida Keys' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/37/Southernmost_point_buoy%2C_NE_view.jpg/1920px-Southernmost_point_buoy%2C_NE_view.jpg', label: 'Southernmost Point, Key West' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5c/Castillo_de_San_Marcos.jpg/1920px-Castillo_de_San_Marcos.jpg', label: 'Castillo de San Marcos, St. Augustine' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e2/Ocean_Drive_in_the_Miami_Beach_Art_Deco_Historic_District.jpg/1920px-Ocean_Drive_in_the_Miami_Beach_Art_Deco_Historic_District.jpg', label: 'Art Deco Historic District, Miami Beach' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/20/Vehicle_Assembly_Building_at_NASA_Kennedy_Space_Center.jpg/1920px-Vehicle_Assembly_Building_at_NASA_Kennedy_Space_Center.jpg', label: 'Vehicle Assembly Building, Kennedy Space Center' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/94/Everglades_Landscape_%2849833757502%29.jpg/1920px-Everglades_Landscape_%2849833757502%29.jpg', label: 'Everglades National Park' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5f/Fort-Jefferson_Dry-Tortugas.jpg/1920px-Fort-Jefferson_Dry-Tortugas.jpg', label: 'Fort Jefferson, Dry Tortugas' }
    ]
  },
  itajai: {
    label: 'Itajaí',
    photos: [
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/fd/Bico_do_Papagaio_%28Itaja%C3%AD%29.JPG/1920px-Bico_do_Papagaio_%28Itaja%C3%AD%29.JPG', label: 'Bico do Papagaio, Itajaí' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3d/Panoramica_da_cidade_vista_do_alto_do_morro_da_cruz_localizado_no_bairro_fazenda_pr%C3%B3ximo_ao_centro_da_cidade_-_panoramio.jpg/1920px-Panoramica_da_cidade_vista_do_alto_do_morro_da_cruz_localizado_no_bairro_fazenda_pr%C3%B3ximo_ao_centro_da_cidade_-_panoramio.jpg', label: 'View from Morro da Cruz, Itajaí' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/15/Igreja_Matriz_-_Itajai_-_panoramio.jpg/1920px-Igreja_Matriz_-_Itajai_-_panoramio.jpg', label: 'Igreja Matriz do Santíssimo Sacramento' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6d/Praia_Brava_Itaja%C3%AD.jpg/1920px-Praia_Brava_Itaja%C3%AD.jpg', label: 'Praia Brava, Itajaí' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1c/Praia_de_Cabe%C3%A7udas.jpg/1920px-Praia_de_Cabe%C3%A7udas.jpg', label: 'Praia de Cabeçudas, Itajaí' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2d/Renato_Soares_Farol_e_Molhes_da_Barra_Itajai_SC_%2826713614887%29.jpg/1920px-Renato_Soares_Farol_e_Molhes_da_Barra_Itajai_SC_%2826713614887%29.jpg', label: 'Molhes da Barra, Itajaí' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/44/Porto_de_Itaja%C3%AD%2C_Santa_Catarina_-_2021.jpg/1920px-Porto_de_Itaja%C3%AD%2C_Santa_Catarina_-_2021.jpg', label: 'Porto de Itajaí' }
    ]
  },
  nightsky: {
    label: 'Night Sky',
    photos: [
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/be/Davis_Mountains_View_of_Milky_Way.jpg/1920px-Davis_Mountains_View_of_Milky_Way.jpg', label: 'Milky Way over the Davis Mountains' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/cb/Ka%C3%A7kar_Mountains_Night_Sky_View.jpg/1920px-Ka%C3%A7kar_Mountains_Night_Sky_View.jpg', label: 'Night sky over the Kaçkar Mountains' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2e/Bontecou_Lake_Milky_Way_panorama.jpg/1920px-Bontecou_Lake_Milky_Way_panorama.jpg', label: 'Milky Way over Bontecou Lake' }
    ]
  },
  chosen: {
    label: 'The Chosen',
    photos: [
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a7/The_Chosen_-_Jesus_at_wedding_with_kids.jpg/1920px-The_Chosen_-_Jesus_at_wedding_with_kids.jpg', label: 'Jesus at the wedding banquet' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/72/The_Chosen_-_Nicodemus_and_Jesus.jpg/1920px-The_Chosen_-_Nicodemus_and_Jesus.jpg', label: 'Jesus and Nicodemus' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f3/The_Chosen_-_A_toast_at_the_wedding_banquet.jpg/1920px-The_Chosen_-_A_toast_at_the_wedding_banquet.jpg', label: 'A toast at the wedding banquet' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/48/The_Chosen_-_Disciples_at_the_wedding_banquet.jpg/1920px-The_Chosen_-_Disciples_at_the_wedding_banquet.jpg', label: 'Disciples at the wedding banquet' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/79/The_Chosen_-_Jesus_touches_the_leper.jpg/1920px-The_Chosen_-_Jesus_touches_the_leper.jpg', label: 'Jesus touches the leper' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/31/The_Chosen_-_Nicodemus_talks_with_Mary.jpg/1920px-The_Chosen_-_Nicodemus_talks_with_Mary.jpg', label: 'Nicodemus and Mary Magdalene' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/51/The_Chosen_-_Simon_and_Andrew_on_Galilee.jpg/1920px-The_Chosen_-_Simon_and_Andrew_on_Galilee.jpg', label: 'Simon and Andrew on the Sea of Galilee' },
      { url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/df/The_Chosen_-_Simon_fishes_at_night.jpg/1920px-The_Chosen_-_Simon_fishes_at_night.jpg', label: 'Simon fishing at night' }
    ]
  },
  navy: {
    label: 'Navy',
    photos: [
      { url: "https://upload.wikimedia.org/wikipedia/commons/thumb/8/83/Overhead_view_of_USS_Gerald_R._Ford_(CVN_78)_transiting_the_Atlantic_Ocean,_March_19,_2023.jpg/1920px-Overhead_view_of_USS_Gerald_R._Ford_(CVN_78)_transiting_the_Atlantic_Ocean,_March_19,_2023.jpg", label: "USS Gerald R. Ford (CVN-78) transits the Atlantic" },
      { url: "https://upload.wikimedia.org/wikipedia/commons/thumb/2/23/The_Nimitz_Carrier_Strike_Group_conducts_an_underway._(8698851008).jpg/1920px-The_Nimitz_Carrier_Strike_Group_conducts_an_underway._(8698851008).jpg", label: "The Nimitz Carrier Strike Group underway" },
      { url: "https://upload.wikimedia.org/wikipedia/commons/thumb/9/9a/US_Navy_120125-N-NL401-497_The_sun_sets_over_the_foc'sle_of_the_Arleigh_Burke-class_guided-missile_destroyer_USS_James_E._Williams_(DDG_95).jpg/1920px-US_Navy_120125-N-NL401-497_The_sun_sets_over_the_foc'sle_of_the_Arleigh_Burke-class_guided-missile_destroyer_USS_James_E._Williams_(DDG_95).jpg", label: "Sunset over USS James E. Williams (DDG-95)" },
      { url: "https://upload.wikimedia.org/wikipedia/commons/thumb/9/9b/F-35C_Lightning_II_carrier_variant_conducts_catapult_launch_141104-N-DC018-049.jpg/1920px-F-35C_Lightning_II_carrier_variant_conducts_catapult_launch_141104-N-DC018-049.jpg", label: "F-35C Lightning II launches from the carrier catapult" },
      { url: "https://upload.wikimedia.org/wikipedia/commons/thumb/f/ff/Boeing_FA-18E_Super_Hornet_of_VFA-192_launches_from_USS_Carl_Vinson_(CVN-70)_on_17_January_2022_(220117-N-YN807-1332).JPG/1920px-Boeing_FA-18E_Super_Hornet_of_VFA-192_launches_from_USS_Carl_Vinson_(CVN-70)_on_17_January_2022_(220117-N-YN807-1332).JPG", label: "F/A-18E Super Hornet launches from USS Carl Vinson" },
      { url: "https://upload.wikimedia.org/wikipedia/commons/thumb/6/6a/US_Navy_090526-N-9928E-157_n_MH-60R_Sea_Hawk_helicopter_from_the_Raptors_of_Helicopter_Maritime_Strike_Squadron_(HSM)_71_circles_the_aircraft_carrier_USS_John_C._Stennis_(CVN_74)_during_flight_operations.jpg/1920px-US_Navy_090526-N-9928E-157_n_MH-60R_Sea_Hawk_helicopter_from_the_Raptors_of_Helicopter_Maritime_Strike_Squadron_(HSM)_71_circles_the_aircraft_carrier_USS_John_C._Stennis_(CVN_74)_during_flight_operations.jpg", label: "MH-60R Seahawk circles USS John C. Stennis" },
      { url: "https://upload.wikimedia.org/wikipedia/commons/thumb/7/78/140322-N-RB579-390_(13448454953).jpg/1920px-140322-N-RB579-390_(13448454953).jpg", label: "USS New Mexico (SSN-779) surfaces through Arctic ice" },
      { url: "https://upload.wikimedia.org/wikipedia/commons/thumb/f/f5/USS_Asheville_(SSN-758)_underway.jpg/1920px-USS_Asheville_(SSN-758)_underway.jpg", label: "USS Asheville (SSN-758) cruises on the surface" },
      { url: "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a7/US_Navy_120125-N-CG436-071_Landing_Craft_Air-Cushion_(LCAC)_53_lands_on_the_beach_during_an_exercise_off_the_coast_of_Virginia.jpg/1920px-US_Navy_120125-N-CG436-071_Landing_Craft_Air-Cushion_(LCAC)_53_lands_on_the_beach_during_an_exercise_off_the_coast_of_Virginia.jpg", label: "LCAC 53 lands on the beach off Virginia" },
      { url: "https://upload.wikimedia.org/wikipedia/commons/thumb/9/9f/US_Navy_091012-N-3165S-114_A_landing_craft,_air_cushion_(LCAC)_from_Assault_Craft_Unit_(ACU)_4_turns_after_exiting_the_well_deck_of_the_multi-purpose_amphibious_assault_ship_USS_Bataan_(LHD_5).jpg/1920px-US_Navy_091012-N-3165S-114_A_landing_craft,_air_cushion_(LCAC)_from_Assault_Craft_Unit_(ACU)_4_turns_after_exiting_the_well_deck_of_the_multi-purpose_amphibious_assault_ship_USS_Bataan_(LHD_5).jpg", label: "LCAC exits the well deck of USS Bataan (LHD-5)" }
    ]
  },
  christmas: {
    label: 'Christmas',
    photos: [
      { url: './assets/art/christmas/01-blue-santa-lantern-forest.jpg', label: 'Father Christmas in the Winter Woods' },
      { url: './assets/art/christmas/02-blue-santa-workshop.jpg', label: 'The Candlelit Toy Workshop' },
      { url: './assets/art/christmas/03-blue-santa-sleigh-night.jpg', label: 'Midnight Sleigh Over the Village' },
      { url: './assets/art/christmas/04-blue-santa-village-lane.jpg', label: 'Gifts Along the Snowy Lane' },
      { url: './assets/art/christmas/05-blue-santa-hearth.jpg', label: 'By the Christmas Hearth' }
    ]
  }
};


const THEME_ORDER = [
  ['all', 'All'],
  ['geo', 'Geo'],
  ['fauna', 'Fauna'],
  ['flora', 'Flora'],
  ['beach', 'Beach'],
  ['mountains', 'Mountains'],
  ['seasons', 'Seasons'],
  ['texas', 'Texas'],
  ['florida', 'Florida'],
  ['itajai', 'Itajaí'],
  ['nightsky', 'Night Sky'],
  ['chosen', 'The Chosen'],
  ['navy', 'Navy'],
  ['christmas', 'Christmas']
];

const QUOTES = [
  { text: "Simplicity is about subtracting the obvious and adding the meaningful.", author: "John Maeda" },
  { text: "You do not rise to the level of your goals. You fall to the level of your systems.", author: "James Clear" },
  { text: "Well begun is half done.", author: "Aristotle" },
  { text: "Action is the foundational key to all success.", author: "Pablo Picasso" },
  { text: "The best way to predict the future is to invent it.", author: "Alan Kay" },
  { text: "Discipline equals freedom.", author: "Jocko Willink" }
];

// Optional: Paste a public Google Calendar ICS URL routed through a CORS proxy if desired
const ICS_FEED_URL = "";

const DATA_URL = './data.json';
const DATA_REFRESH_MS = 15 * 60 * 1000;
const SLIDE_MS = 11 * 1000;
const TZ = 'America/Sao_Paulo';
const WEATHER_REFRESH_MS = 30 * 60 * 1000;
const CALENDAR_VIEW_KEY = 'hub_calendar_view';
const RADIO_STATION_KEY = 'hub_radio_station';
const RADIO_VOLUME_KEY = 'famhub_radio_volume';
const RADIO_VOLUME_LEGACY_KEY = 'hub_radio_volume';
const RADIO_MUTED_KEY = 'famhub_radio_muted';
const RADIO_VOLUME_DEFAULT = 80;
const LOCAL_AUDIO_DB = 'famhub_local_audio';
const LOCAL_AUDIO_STORE = 'tracks';
/* Bundled US Country tracks: CC BY 4.0, instrumental only.
   Kevin MacLeod (incompetech.com): Hillbilly Swing, Bama Country, Guts and Bourbon.
   Jason Shaw (audionautix.com): Tennessee Hayride, Dirt Road Traveler, Hoedown.
   See assets/audio/country/CREDITS.txt. */
const COUNTRY_TRACKS = [
  { id: 'hillbilly-swing', url: './assets/audio/country/01-hillbilly-swing.mp3', title: 'Hillbilly Swing', artist: 'Kevin MacLeod' },
  { id: 'bama-country', url: './assets/audio/country/02-bama-country.mp3', title: 'Bama Country', artist: 'Kevin MacLeod' },
  { id: 'guts-and-bourbon', url: './assets/audio/country/03-guts-and-bourbon.mp3', title: 'Guts and Bourbon', artist: 'Kevin MacLeod' },
  { id: 'tennessee-hayride', url: './assets/audio/country/04-tennessee-hayride.mp3', title: 'Tennessee Hayride', artist: 'Jason Shaw' },
  { id: 'dirt-road-traveler', url: './assets/audio/country/05-dirt-road-traveler.mp3', title: 'Dirt Road Traveler', artist: 'Jason Shaw' },
  { id: 'hoedown', url: './assets/audio/country/06-hoedown.mp3', title: 'Hoedown', artist: 'Jason Shaw' }
];

const RADIO_STATIONS = [
  {
    id: 'elevator',
    label: 'Elevator / Lounge',
    name: 'Easy Instrumentals',
    backupName: 'Instrumentals Forever',
    url: 'https://streaming.exclusive.radio/uber/easyinstrumentals/icecast.audio',
    backupUrl: 'https://c30.radioboss.fm/stream/1031'
  },
  {
    id: 'country',
    label: 'US Country',
    name: 'Offline Instrumental',
    mode: 'bundle',
    tracks: COUNTRY_TRACKS
  },
  {
    id: 'bossa',
    label: 'Bossa Nova',
    name: 'Smooth Bossa Nova',
    backupName: 'Radio Art (air)',
    url: 'https://live.radioart.com/fSmooth_bossa_nova.mp3',
    backupUrl: 'https://air.radioart.com/fSmooth_bossa_nova.mp3'
  },
  {
    id: 'smoothjazz',
    label: 'Smooth Jazz',
    name: 'Smooth Jazz',
    backupName: 'Jazz Radio Saxo',
    url: 'https://live.radioart.com/fSmooth_jazz.mp3',
    backupUrl: 'https://jzr-saxo.ice.infomaniak.ch/jzr-saxo.mp3'
  },
  {
    id: 'piano',
    label: 'Solo Piano',
    name: 'Radio Art Solo Piano',
    backupName: 'Radio Art (air)',
    url: 'https://live.radioart.com/fSolo_piano.mp3',
    backupUrl: 'https://air.radioart.com/fSolo_piano.mp3'
  },
  {
    id: 'ambient',
    label: 'Ambient / Spa',
    name: 'Radio Art Spa',
    backupName: 'Radio Art (air)',
    url: 'https://live.radioart.com/fSpa.mp3',
    backupUrl: 'https://air.radioart.com/fSpa.mp3'
  },
  {
    id: 'christmas',
    label: 'Christmas',
    name: 'Radio Art Christmas Classics',
    backupName: 'Radio Art (air)',
    url: 'https://live.radioart.com/fChristmas_classics.mp3',
    backupUrl: 'https://air.radioart.com/fChristmas_classics.mp3'
  }
];
const FLYOUT_DISMISS_MS = 60 * 1000;
const CALENDAR_DISMISS_MS = 90 * 1000;
const WORLD_CLOCKS = [
  { city: 'San Diego', tz: 'America/Los_Angeles' },
  { city: 'Houston', tz: 'America/Chicago' },
  { city: 'Tampa', tz: 'America/New_York' },
  { city: 'Haifa', tz: 'Asia/Jerusalem' }
];
const WEATHER_CACHE_KEY = 'hub_weather';
const MENU_KEY = 'hub_menu';
const MEAL_SLOTS = ['breakfast', 'lunch', 'snack', 'dinner'];
const MEAL_LABELS = { breakfast: 'Breakfast', lunch: 'Lunch', snack: 'Snack', dinner: 'Dinner' };
const MEAL_TIME_DEFAULTS = { breakfast: '08:00', lunch: '12:30', snack: '16:00', dinner: '19:00' };
const MEAL_TIMES_KEY = 'famhub_meal_times';
const CHEF_ANNOUNCE_KEY = 'famhub_chef_announce';
const CHEF_ANNOUNCED_KEY = 'famhub_chef_announced';
const MEAL_ANNOUNCE_SLOTS_KEY = 'famhub_meal_announce_slots';
const SHEET_MENU_ID = '1_BkWdAxuXqGmGT1pQ8jjk7AvqBVFkKO2YF_LS2jxAUM';
const SHEET_MENU_TABS = ['Form Responses 1', 'Menu'];
const SHEET_POLL_MS = 3 * 60 * 1000;
const CHEF_CLIPS = {
  'menu-ready': 'assets/audio/chef/menu-ready.mp3',
  breakfast: 'assets/audio/chef/breakfast-10min.mp3',
  lunch: 'assets/audio/chef/lunch-10min.mp3',
  snack: 'assets/audio/chef/snack-10min.mp3',
  dinner: 'assets/audio/chef/dinner-10min.mp3'
};
const ART_THEME_KEY = 'hub_art_theme';
const ROUTINES_EXTRA_KEY = 'hub_routines_extra';
const ROUTINES_HIDDEN_KEY = 'hub_routines_hidden';
const ROUTINES_DONE_KEY = 'hub_routines_done';
const SYNC_STALE_MS = 18 * 60 * 60 * 1000;
const DEFAULT_WEATHER = { label: 'Itajaí', lat: -26.9078, lon: -48.6619, unit: 'celsius' };
const MENU_PLACEHOLDER = "Tap chalkboard to set today's menu";
const MENU_PLACEHOLDER_LINES = ['Tap to set', "today's menu"];
const BILL_COLOR = '#e05252';
const MONEY_COLOR = '#2e7d32';
const HEALTH_COLOR = '#74c69d';
const PLACEHOLDER_TASKS = new Set([
  'Check tire pressure & fluids',
  'Pick up hardware supplies',
  'Coding (Oct-Dec): shadowbox much more active than librus/doutrina (1393 vs 21 deploy-only commits each; last pushes 22 Nov). This week: famhub, nametag. None idle over 2 weeks.'
]);
const PLACEHOLDER_EVENTS = new Set(['Family Dinner']);

const PHOTO_CYCLE_MS = 60 * 1000;
const BREATHER_INTERVAL_MS = 12 * 60 * 1000;
const BREATHER_DURATION_MS = 40 * 1000;
const SPOTLIGHT_INTERVAL_MS = 3.5 * 60 * 1000;
const SPOTLIGHT_CLEAR_MS = 25 * 1000;
const COLUMN_SWAP_MS = 45 * 60 * 1000;
const COLUMN_FADE_MS = 800;
const NIGHT_START_HOUR = 22;
const NIGHT_END_HOUR = 6;
const PRESENCE_KEY = 'hub_presence_enabled';
const CHEF_VOICE_KEY = 'famhub_chef_voice';
const CHEF_PITCH_KEY = 'famhub_chef_pitch';
const CHEF_RATE_KEY = 'famhub_chef_rate';
const CHEF_PITCH_DEFAULT = 0.66;
const CHEF_RATE_DEFAULT = 0.97;
const CHEF_PITCH_PRESETS = [0.66, 0.74, 0.88];
const CHEF_RATE_PRESETS = [0.97, 0.90, 1.04];
const PRESENCE_STATUS_LABELS = {
  off: 'Off',
  on: 'On (watching)',
  present: 'Present',
  sleep: 'Sleeping (camera active)',
  denied: 'Camera denied',
  nocamera: 'No camera',
  unsupported: 'Unsupported',
  nowake: 'On (watching, no Wake Lock)',
  error: 'Error'
};
const PRESENCE_POLL_MS = 550;
const PRESENCE_IDLE_MS = 180 * 1000;
const PRESENCE_W = 160;
const PRESENCE_H = 120;
const NOISE_DIFF = 15;
const MOTION_MEAN_DIFF = 5;
const MOTION_CHANGED_RATIO = 0.028;
const FLICKER_GLOBAL = 18;
const FLICKER_DELTA_STD = 7;
const APPROACH_SHIFT = 6;
const APPROACH_CHANGED_RATIO = 0.02;
const PRESENCE_RESTART_MAX = 4;
const PRESENCE_RESTART_BASE_MS = 1200;
const COVER_MEAN_MAX = 30;
const COVER_CONTRAST_MAX = 16;
const COVER_MIN_MS = 700;
const COVER_MAX_MS = 2500;
const GESTURE_COOLDOWN_MS = 3000;
const PRESENCE_TITLES = {
  off: 'Presence — keep the screen awake when someone is in front. Uses the camera locally; nothing is recorded or sent.',
  on: 'Presence on — watching for motion so the screen stays awake. Nothing is recorded or sent.',
  present: 'Presence on — motion detected, screen held awake.',
  sleep: 'Presence on — room looks empty, display sleeping, camera still watching. Move closer or tap to wake.',
  denied: 'Camera permission denied — enable it in the browser or site settings, then tap Presence again.',
  nocamera: 'No camera found on this device.',
  unsupported: 'Camera is not available in this browser.',
  nowake: 'Presence on — Wake Lock is not supported, but the sleep overlay will still dim the page. Nothing is recorded or sent.',
  error: 'Could not start the camera. Tap Presence to try again.'
};

// --- STATE ---
let photoIdx = 0;
let quoteIdx = new Date().getDate() % QUOTES.length;
let slideIdx = 0;
let slideTimer = null;
let photoTimer = null;
let tasks = JSON.parse(localStorage.getItem('hub_tasks')) || [];
let events = JSON.parse(localStorage.getItem('hub_events')) || [];
let repos = JSON.parse(localStorage.getItem('hub_repos')) || [];

let isArtMode = false;
let isMenuView = false;
let isSleeping = false;
let isBreathing = false;
let breatherTimer = null;
let spotlightIdx = 0;
let spotlightClearTimer = null;
let columnShift = 0;
let columnSwapBusy = false;
let lastBreatherAt = Date.now();
let lastSpotlightAt = Date.now();
let lastColumnSwapAt = Date.now();
let displayCareTimer = null;

let presenceEnabled = localStorage.getItem(PRESENCE_KEY) === 'true';
let presenceStatus = 'off';
let presenceStream = null;
let presenceVideo = null;
let presenceCanvas = null;
let presenceCtx = null;
let presenceTimer = null;
let presencePrevGray = null;
let presenceLastMotionAt = 0;
let wakeLockSentinel = null;
let gestureState = createGestureState();
let presenceStarting = false;
let presenceRestartAttempts = 0;
let presenceRestartTimer = null;

let weatherConfig = { ...DEFAULT_WEATHER };
let weatherData = null;
let weatherTimer = null;
let photoLayerIdx = 0;
let photoLoadToken = 0;
let openFlyout = null;
let flyoutTimer = null;
let calendarView = localStorage.getItem(CALENDAR_VIEW_KEY) === 'weekly' ? 'weekly' : 'monthly';
let calendarCursorYmd = '';
let calendarSelectedYmd = '';
let radioStationId = localStorage.getItem(RADIO_STATION_KEY) || 'elevator';
if (radioStationId === 'acoustic') radioStationId = 'country';
let radioVolume = (() => {
  let stored = null;
  try {
    stored = localStorage.getItem(RADIO_VOLUME_KEY);
    if (stored == null || stored === '') stored = localStorage.getItem(RADIO_VOLUME_LEGACY_KEY);
  } catch (err) { /* ignore */ }
  if (stored == null || stored === '') return RADIO_VOLUME_DEFAULT;
  const raw = Math.round(Number(stored));
  return Number.isFinite(raw) ? Math.min(100, Math.max(0, raw)) : RADIO_VOLUME_DEFAULT;
})();
let radioMuted = (() => {
  try { return localStorage.getItem(RADIO_MUTED_KEY) === 'true'; } catch (err) { return false; }
})();
let radioStatus = 'paused';
let radioUsingBackup = false;
let radioMode = 'stream';
let countryOrder = [];
let countryCursor = 0;

let radioStallTimer = null;
let radioSwitching = false;
let radioPreduck = null;
let localAudioTracks = [];
let localAudioOrder = [];
let localAudioCursor = 0;
let rainAlert = null;
let countdowns = [];
let remoteMenu = { date: '', items: [], meals: { breakfast: [], lunch: [], snack: [], dinner: [] } };
let highlightedMeal = null;
let chefResumeRadio = false;
let lastChefClip = null;
let chefToastTimer = null;
let mealAnnounceTimer = null;
let sheetMenuTimer = null;
let albumPhotos = [];
let localPhotos = [];
let localPhotosReady = false;
let localPhotosReadyResolve;
const localPhotosReadyPromise = new Promise((resolve) => { localPhotosReadyResolve = resolve; });
let artTheme = localStorage.getItem(ART_THEME_KEY) || 'all';
let dismissedMap = {};
try {
  const raw = JSON.parse(localStorage.getItem(DISMISSED_STORAGE) || '{}');
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) dismissedMap = raw;
} catch (err) { dismissedMap = {}; }
let syncKey = '';
try { syncKey = String(localStorage.getItem(SYNC_KEY_STORAGE) || '').trim(); } catch (err) { syncKey = ''; }
let syncStatus = 'off';
let syncEventSource = null;
let syncReconnectTimer = null;
let syncStateTimer = null;
let lastHandledCmdId = '';
try { lastHandledCmdId = String(localStorage.getItem(LAST_CMD_STORAGE) || ''); } catch (err) { lastHandledCmdId = ''; }
let remoteTabletState = null;
let syncApplyingRemote = false;
let hubSyncReady = false;
let lastRoomEvents = [];
let syncPollTimer = null;
let lastSyncWriteError = null;
let lastPublishAt = 0;
let lastPublishState = null;
let lastCommandLog = [];
let publishTail = Promise.resolve();
let publishGen = 0;
let pollInFlight = false;
let lastPollAt = 0;
let lastPollError = null;
let slideHoldTimer = null;
let routines = [];
let dataUpdatedAt = '';
let lastDataFetchAt = 0;
let lastDataFetchOk = false;
let lastClockYmd = '';

let timerDurationMs = 5 * 60 * 1000;
let timerRemainingMs = timerDurationMs;
let timerEndsAt = 0;
let timerRunning = false;
let timerDone = false;
let timerInterval = null;
let timerAudioCtx = null;

// --- CLOCK ---
function updateClock() {
  const now = new Date();
  const hours = String(now.getHours()).padStart(2, '0');
  const mins = String(now.getMinutes()).padStart(2, '0');
  document.getElementById('clock-time').textContent = `${hours}:${mins}`;

  const options = { weekday: 'long', month: 'short', day: 'numeric' };
  document.getElementById('clock-date').textContent = now.toLocaleDateString('en-US', options);

  const ymd = todayYmd();
  if (ymd !== lastClockYmd) {
    lastClockYmd = ymd;
    renderRoutines();
    renderMenu();
    renderCountdowns();
    renderOverview();
    renderDailyWord();
    syncDailyVideoCache();
    if (openFlyout === 'calendar') renderCalendarFlyout();
  }
  updateTimerChrome();
  if (openFlyout === 'world') renderWorldClock();
}

// --- SLIDESHOW ---
function dedupePhotos(list) {
  const seen = new Set();
  return (list || []).filter((item) => {
    const key = resolvePhotoUrl(item && (item.url || item.src) || '');
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function themePhotos(id) {
  const pack = PHOTO_THEMES[id];
  return pack && Array.isArray(pack.photos) ? pack.photos.slice() : [];
}

function allThemePhotos() {
  const list = [];
  THEME_ORDER.forEach(([id]) => {
    if (id === 'all' || id === 'personal') return;
    list.push(...themePhotos(id));
  });
  return dedupePhotos(list);
}

function hasLocalPhotos() {
  return Array.isArray(localPhotos) && localPhotos.length > 0;
}

function personalPhotoList() {
  return dedupePhotos((localPhotos || []).concat(albumPhotos || []));
}

function hasPersonalPhotos() {
  return personalPhotoList().length > 0;
}

function isValidArtTheme(id) {
  if (id === 'all') return true;
  if (id === 'personal') return hasPersonalPhotos();
  return Boolean(PHOTO_THEMES[id] && themePhotos(id).length);
}

function photoList() {
  const theme = isValidArtTheme(artTheme) ? artTheme : 'all';
  if (theme === 'personal') return hasPersonalPhotos() ? personalPhotoList() : allThemePhotos();
  if (theme === 'all') {
    const combined = allThemePhotos();
    const personal = personalPhotoList();
    if (personal.length) return dedupePhotos(personal.concat(combined));
    return combined;
  }
  const pack = themePhotos(theme);
  return pack.length ? pack : allThemePhotos();
}

function resolvePhotoUrl(url) {
  const value = String(url || '').trim();
  if (!value) return '';
  if (/^(https?:|data:|blob:)/i.test(value)) return value;
  if (value.startsWith('//')) return `https:${value}`;
  try {
    return new URL(value, window.location.href).href;
  } catch (err) {
    return value.startsWith('./') ? value : `./${value}`;
  }
}

function cssUrl(url) {
  return `url("${String(url || '').replace(/\\/g, '\\').replace(/"/g, '%22')}")`;
}

function photoIsPortrait(img) {
  const nw = img.naturalWidth || 0;
  const nh = img.naturalHeight || 0;
  return nh > nw;
}

function syncPortraitRoot() {
  const root = document.getElementById('slideshow-root');
  const active = root && root.querySelector('.slideshow-layer.is-active');
  if (root) root.classList.toggle('is-portrait', Boolean(active && active.classList.contains('is-portrait')));
}

function paintPhotoLayer(url, isPortrait, token) {
  const layers = [
    document.getElementById('slideshow-a'),
    document.getElementById('slideshow-b')
  ].filter(Boolean);
  if (!layers.length) return;
  const current = layers[photoLayerIdx] || layers[0];
  const currentImg = current && current.querySelector('.slideshow-photo');
  const hasPhoto = Boolean(currentImg && currentImg.getAttribute('src'));
  const next = hasPhoto && layers.length > 1 ? (photoLayerIdx + 1) % layers.length : (layers.indexOf(current) >= 0 ? layers.indexOf(current) : 0);
  const layer = layers[next];
  const ambient = layer.querySelector('.slideshow-ambient');
  const photo = layer.querySelector('.slideshow-photo');
  if (ambient) {
    ambient.style.backgroundImage = isPortrait ? cssUrl(url) : '';
  }
  if (photo) photo.src = url;
  layer.classList.toggle('is-portrait', isPortrait);
  const reveal = () => {
    if (token !== photoLoadToken) return;
    layers.forEach((el, i) => el.classList.toggle('is-active', i === next));
    photoLayerIdx = next;
    syncPortraitRoot();
  };
  const ready = photo && typeof photo.decode === 'function' ? photo.decode() : Promise.resolve();
  Promise.resolve(ready).catch(() => {}).then(() => {
    if (token !== photoLoadToken) return;
    requestAnimationFrame(() => requestAnimationFrame(reveal));
  });
}

function isRawPhotoName(name) {
  const raw = String(name || '').trim();
  if (!raw) return true;
  const base = raw.replace(/\.[a-z0-9]{2,5}$/i, '').trim();
  if (!base) return true;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(base)) return true;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(base)) return true;
  if (/^[0-9a-f]{16,}$/i.test(base)) return true;
  if (/^(IMG|PXL|DSC|DCIM|PIC|PHOTO|MOV|VID)[_-]?\d/i.test(base)) return true;
  if (/^local-\d+/i.test(base)) return true;
  if (/^\d{8,}([_-]\d+)*$/i.test(base)) return true;
  return false;
}

function displayPhotoCaption(photo) {
  if (!photo) return '';
  const raw = String(photo.caption || photo.label || photo.name || '').trim();
  if (photo.local || photo.personal) {
    return isRawPhotoName(raw) || !raw ? 'Personal' : raw;
  }
  if (isRawPhotoName(raw)) return 'Personal';
  return raw;
}

function setPhoto(index) {
  const list = photoList();
  if (!list.length) return;
  photoIdx = ((index % list.length) + list.length) % list.length;
  const current = list[photoIdx] || {};
  const url = resolvePhotoUrl(current.url || current.src || '');
  if (!url) return;
  const caption = document.getElementById('photo-caption');
  if (caption) caption.textContent = displayPhotoCaption(current);
  const token = ++photoLoadToken;
  const probe = new Image();
  probe.onload = () => {
    if (token !== photoLoadToken) return;
    paintPhotoLayer(url, photoIsPortrait(probe), token);
  };
  probe.onerror = () => {
    if (token !== photoLoadToken) return;
    paintPhotoLayer(url, false, token);
  };
  probe.src = url;
}

function getPhotoMetrics() {
  const layer = document.querySelector('.slideshow-layer.is-active');
  const photo = layer && layer.querySelector('.slideshow-photo');
  const ambient = layer && layer.querySelector('.slideshow-ambient');
  const rect = photo ? photo.getBoundingClientRect() : null;
  return {
    isPortrait: Boolean(layer && layer.classList.contains('is-portrait')),
    src: photo ? photo.currentSrc || photo.src : '',
    width: rect ? rect.width : 0,
    height: rect ? rect.height : 0,
    top: rect ? rect.top : 0,
    bottom: rect ? rect.bottom : 0,
    left: rect ? rect.left : 0,
    right: rect ? rect.right : 0,
    ambientOpacity: ambient ? Number(getComputedStyle(ambient).opacity) : 0,
    ambientFilter: ambient ? getComputedStyle(ambient).filter : '',
    ambientImage: ambient ? getComputedStyle(ambient).backgroundImage : '',
    overlayOpacity: (() => {
      const overlay = document.getElementById('backdrop-overlay');
      return overlay ? Number(getComputedStyle(overlay).opacity) : 0;
    })(),
    rootPortrait: Boolean(document.getElementById('slideshow-root')?.classList.contains('is-portrait')),
    viewport: { width: window.innerWidth, height: window.innerHeight }
  };
}

function startPhotoCycle() {
  if (photoTimer) clearInterval(photoTimer);
  photoTimer = setInterval(() => setPhoto(photoIdx + 1), PHOTO_CYCLE_MS);
}

function stopPhotoCycle() {
  if (photoTimer) {
    clearInterval(photoTimer);
    photoTimer = null;
  }
}

// --- QUOTES ---
function setQuote(index) {
  quoteIdx = (index + QUOTES.length) % QUOTES.length;
  document.getElementById('quote-text').textContent = `"${QUOTES[quoteIdx].text}"`;
  document.getElementById('quote-author').textContent = `— ${QUOTES[quoteIdx].author}`;
}

// --- COLORS & DATES ---
function sanitizeHex(color) {
  if (typeof color !== 'string') return '';
  const value = color.trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value) ? value : '';
}

function applyItemColor(el, color) {
  const hex = sanitizeHex(color);
  if (!hex) return;
  el.classList.add('has-color');
  el.style.setProperty('--item-color', hex);
}

function normColor(color) {
  const hex = sanitizeHex(color);
  if (!hex) return '';
  if (hex.length === 4) {
    return `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`.toLowerCase();
  }
  return hex.toLowerCase();
}

function todayYmd(date) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date ? new Date(date) : new Date());
}

function ymdValue(ymd) {
  const [year, month, day] = String(ymd).split('-').map(Number);
  if (!year || !month || !day) return NaN;
  return Date.UTC(year, month - 1, day);
}

function daysIdleFrom(lastPush, fallback) {
  const fallbackDays = Number.isFinite(Number(fallback)) ? Math.max(0, Math.floor(Number(fallback))) : 0;
  if (!lastPush) return fallbackDays;
  const last = new Date(lastPush);
  if (Number.isNaN(last.getTime())) return fallbackDays;
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  const todayStr = fmt.format(new Date());
  const lastStr = fmt.format(last);
  const ms = ymdValue(todayStr) - ymdValue(lastStr);
  return Math.max(0, Math.round(ms / 86400000));
}

function formatDaysIdle(days) {
  return `${days}d`;
}

function inNext14Days(dateStr) {
  const start = ymdValue(todayYmd());
  const value = ymdValue(dateStr);
  if (Number.isNaN(start) || Number.isNaN(value)) return false;
  return value >= start && value <= start + (13 * 86400000);
}

function sortedRepos() {
  return [...repos].sort((a, b) => {
    const daysA = daysIdleFrom(a.lastPush, a.daysIdle);
    const daysB = daysIdleFrom(b.lastPush, b.daysIdle);
    if (daysA !== daysB) return daysA - daysB;
    return String(a.name).localeCompare(String(b.name));
  });
}

// --- CALENDAR ---
function isAllDay(time) {
  return !time || time === 'all-day';
}

function formatEventTime(time) {
  return isAllDay(time) ? 'All day' : time;
}

function formatEventDate(dateStr) {
  const [year, month, day] = String(dateStr).split('-').map(Number);
  if (!year || !month || !day) return dateStr;
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function eventSortKey(ev) {
  const time = isAllDay(ev.time) ? '00:00' : ev.time;
  return `${ev.date}T${time}`;
}

function saveEvents() {
  events.sort((a, b) => eventSortKey(a).localeCompare(eventSortKey(b)));
  localStorage.setItem('hub_events', JSON.stringify(events));
  renderEvents();
  renderOverview();
  if (openFlyout === 'calendar') renderCalendarFlyout();
}

function renderEvents() {
  const list = document.getElementById('calendar-list');
  list.innerHTML = '';
  events.forEach(ev => {
    if (isItemDismissed('event', ev.id)) return;
    const li = document.createElement('li');
    li.className = 'cal-item';
    applyItemColor(li, ev.color);

    const body = document.createElement('div');
    const meta = document.createElement('div');
    meta.className = 'cal-meta';
    meta.textContent = `${formatEventDate(ev.date)} • ${formatEventTime(ev.time)}`;
    const title = document.createElement('div');
    title.className = 'cal-title';
    title.textContent = ev.title;
    body.append(meta, title);

    const btn = document.createElement('button');
    btn.className = 'delete-btn';
    btn.setAttribute('aria-label', 'Dismiss event');
    btn.textContent = '✕';
    btn.onclick = () => {
      dismissItem(dismissKey('event', ev.id));
    };

    li.append(body, btn);
    list.appendChild(li);
  });
}

// --- TASKS ---
function saveTasks() {
  localStorage.setItem('hub_tasks', JSON.stringify(tasks));
  renderTasks();
  renderOverview();
}

function renderTasks() {
  const list = document.getElementById('task-list');
  list.innerHTML = '';
  tasks.forEach(task => {
    if (isItemDismissed('task', task.id)) return;
    const li = document.createElement('li');
    li.className = `task-item ${task.done ? 'done' : ''}`;
    applyItemColor(li, task.color);

    const label = document.createElement('span');
    label.textContent = `${task.done ? '☑' : '☐'} ${task.text}`;
    label.onclick = () => {
      task.done = !task.done;
      saveTasks();
    };

    const btn = document.createElement('button');
    btn.className = 'delete-btn';
    btn.setAttribute('aria-label', 'Dismiss task');
    btn.textContent = '✕';
    btn.onclick = (e) => {
      e.stopPropagation();
      dismissItem(dismissKey('task', task.id));
    };

    li.append(label, btn);
    list.appendChild(li);
  });
}

// --- REPOS ---
function saveRepos() {
  localStorage.setItem('hub_repos', JSON.stringify(repos));
  renderRepos();
  renderOverview();
}

function renderRepos() {
  const list = document.getElementById('repo-list');
  if (!list) return;
  list.innerHTML = '';
  const items = sortedRepos();
  if (!items.length) {
    const empty = document.createElement('li');
    empty.className = 'repo-empty';
    empty.style.gridColumn = '1 / -1';
    empty.textContent = 'No project data yet';
    list.appendChild(empty);
    return;
  }
  items.forEach(repo => {
    const days = daysIdleFrom(repo.lastPush, repo.daysIdle);
    const li = document.createElement('li');
    li.className = days > 14 ? 'repo-item idle-warn' : 'repo-item';
    applyItemColor(li, repo.color);

    const name = document.createElement('span');
    name.className = 'repo-name';
    name.textContent = repo.name;

    const badge = document.createElement('span');
    badge.className = 'repo-idle';
    badge.textContent = formatDaysIdle(days);

    li.append(name, badge);
    list.appendChild(li);
  });
}

// --- OVERVIEW STATS ---
function renderOverview() {
  const list = document.getElementById('overview-list');
  if (!list) return;
  list.innerHTML = '';

  const upcoming = events.filter(ev => !isItemDismissed('event', ev.id) && inNext14Days(ev.date));
  const openTasks = tasks.filter(task => !isItemDismissed('task', task.id) && !task.done);
  const billCount = upcoming.filter(ev => normColor(ev.color) === BILL_COLOR).length;
  const paydayCount = upcoming.filter(ev => normColor(ev.color) === MONEY_COLOR).length;
  const healthCount = upcoming.filter(ev => normColor(ev.color) === HEALTH_COLOR).length;
  const idleCount = repos.filter(repo => daysIdleFrom(repo.lastPush, repo.daysIdle) > 14).length;

  const stats = [
    { value: upcoming.length, label: 'Events · 14 days', color: '#f5f5f5' },
    { value: openTasks.length, label: 'Open items', color: '#f5f5f5' },
    { value: billCount, label: 'Bills due', color: BILL_COLOR },
    { value: paydayCount, label: 'Money in', color: MONEY_COLOR }
  ];
  if (healthCount > 0) {
    stats.push({ value: healthCount, label: 'Health', color: HEALTH_COLOR });
  }
  stats.push({
    value: idleCount,
    label: 'Idle >14d',
    color: idleCount > 0 ? '#f5c16c' : '#a3a3a3'
  });

  stats.forEach(stat => {
    const li = document.createElement('li');
    li.className = 'overview-item';
    applyItemColor(li, stat.color);

    const value = document.createElement('span');
    value.className = 'overview-value';
    value.textContent = String(stat.value);

    const label = document.createElement('span');
    label.className = 'overview-label';
    label.textContent = stat.label;

    li.append(value, label);
    list.appendChild(li);
  });
}

// --- ACTIVITY SLIDE (Health Connect to Webhook → /rooms/<key>/hc) ---
// Source app: mcnaveen/health-connect-webhook. Each webhook POST is one JSON object
// ({timestamp, app_version, timezone, steps:[{count,start_time,end_time,metadata}], distance:[{meters,..}],
//  exercise:[{type,start_time,end_time,duration_seconds,distance_meters,steps}], active_calories:[{calories,..}],
//  deleted:[{type,id}]}). Firebase stores a POST as {"<pushId>": payload, ...} and a PUT as the payload itself;
// both shapes are accepted. Health data is kept in memory only (never written to localStorage).
const HC_ACTIVE_STEPS = 2500;
const HC_DAYS = 14;
const HC_MIN_SESSION_SEC = 300;
const HC_LONG_RECORD_MS = 20 * 3600 * 1000;
const HC_REFRESH_MS = 60 * 1000;
const HC_KEYS = {
  steps: ['steps', 'stepsrecord', 'stepscount', 'stepcount', 'stepsrecords'],
  distance: ['distance', 'distancerecord', 'distancerecords', 'distancemeters'],
  exercise: ['exercise', 'exercises', 'exercisesession', 'exercisesessions', 'exerciserecord', 'workout', 'workouts', 'walk', 'walks', 'walking', 'session', 'sessions'],
  calories: ['activecalories', 'activecaloriesburned', 'activecaloriesburnedrecord', 'activecalorie']
};
const HC_ALL_KEYS = new Set([].concat(HC_KEYS.steps, HC_KEYS.distance, HC_KEYS.exercise, HC_KEYS.calories, ['deleted', 'totalcalories']));
let hcRoot = null;
let hcRenderTimer = null;
let hcRefreshTimer = null;

function hcNorm(key) {
  return String(key).toLowerCase().replace(/[^a-z0-9]/g, '');
}

function hcIsObj(v) {
  return v != null && typeof v === 'object' && !Array.isArray(v);
}

function hcLooksLikePayload(node) {
  if (!hcIsObj(node)) return false;
  const keys = Object.keys(node).map(hcNorm);
  if (keys.some((k) => HC_ALL_KEYS.has(k))) return true;
  return keys.includes('timestamp') && keys.includes('appversion');
}

function hcCollectPayloads(node, out, depth) {
  if (node == null || typeof node !== 'object' || depth > 4) return out;
  if (Array.isArray(node)) {
    node.forEach((child) => hcCollectPayloads(child, out, depth + 1));
    return out;
  }
  if (hcLooksLikePayload(node)) {
    out.push(node);
    return out;
  }
  Object.keys(node).forEach((k) => hcCollectPayloads(node[k], out, depth + 1));
  return out;
}

function hcField(rec, names) {
  if (!hcIsObj(rec)) return undefined;
  const wanted = names.map(hcNorm);
  const keys = Object.keys(rec);
  for (let i = 0; i < wanted.length; i += 1) {
    const hit = keys.find((k) => hcNorm(k) === wanted[i]);
    if (hit !== undefined && rec[hit] != null && rec[hit] !== '') return rec[hit];
  }
  return undefined;
}

function hcNum(rec, names) {
  let v = hcField(rec, names);
  if (hcIsObj(v)) v = hcField(v, ['value', 'count', 'meters', 'inMeters', 'kilocalories', 'seconds']);
  if (typeof v === 'string') v = Number(v.replace(/,/g, ''));
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function hcTimeMs(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return v > 1e12 ? v : (v > 1e9 ? v * 1000 : null);
  if (hcIsObj(v)) return hcTimeMs(hcField(v, ['time', 'instant', 'iso', 'dateTime']));
  const ms = Date.parse(String(v));
  return Number.isFinite(ms) ? ms : null;
}

function hcList(value) {
  if (value == null) return [];
  if (Array.isArray(value)) return value.filter(hcIsObj);
  if (hcIsObj(value)) {
    if (hcField(value, ['start_time', 'startTime', 'start', 'count', 'meters', 'time']) !== undefined) return [value];
    return Object.keys(value).map((k) => value[k]).filter(hcIsObj);
  }
  return [];
}

function hcDurationSec(rec, startMs, endMs) {
  const sec = hcNum(rec, ['duration_seconds', 'durationSeconds', 'duration_sec', 'seconds']);
  if (sec != null) return sec;
  const min = hcNum(rec, ['duration_minutes', 'durationMinutes', 'minutes', 'duration_min']);
  if (min != null) return min * 60;
  const raw = hcField(rec, ['duration']);
  if (typeof raw === 'number') return raw;
  if (typeof raw === 'string') {
    const m = raw.match(/^P?T?(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?$/i);
    if (m && (m[1] || m[2] || m[3])) return (Number(m[1] || 0) * 3600) + (Number(m[2] || 0) * 60) + Number(m[3] || 0);
    const n = Number(raw);
    if (Number.isFinite(n)) return n;
  }
  if (startMs != null && endMs != null && endMs > startMs) return (endMs - startMs) / 1000;
  return null;
}

function hcDistanceMeters(rec) {
  const m = hcNum(rec, ['meters', 'distance_meters', 'distanceMeters', 'meter', 'inMeters']);
  if (m != null) return m;
  const km = hcNum(rec, ['kilometers', 'km', 'distance_km', 'distanceKm', 'inKilometers']);
  if (km != null) return km * 1000;
  const mi = hcNum(rec, ['miles', 'distance_miles', 'inMiles']);
  if (mi != null) return mi * 1609.344;
  const raw = hcNum(rec, ['distance', 'value']);
  if (raw == null) return null;
  const unit = String(hcField(rec, ['unit', 'units']) || '').toLowerCase();
  if (unit === 'km' || unit === 'kilometers' || unit === 'kilometres') return raw * 1000;
  if (unit === 'mi' || unit === 'miles') return raw * 1609.344;
  return raw;
}

function hcLocalDayKey(d) {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function hcZoneDayKey(ms, tz) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms));
    const get = (t) => (parts.find((p) => p.type === t) || {}).value;
    return `${get('year')}-${get('month')}-${get('day')}`;
  } catch (err) {
    return null;
  }
}

// Local calendar day of a record start. Prefers the phone's own offset (metadata / ISO offset / payload zone),
// then the tablet's local zone. UTC-midnight daily buckets keep their UTC date.
function hcDayKey(raw, ms, rec, tz, isLong) {
  const meta = hcIsObj(rec.metadata) ? rec.metadata : {};
  const off = hcNum(meta, ['start_zone_offset_seconds', 'zone_offset_seconds']);
  if (off != null) return new Date(ms + off * 1000).toISOString().slice(0, 10);
  if (typeof raw === 'string') {
    const lit = raw.match(/^(\d{4}-\d{2}-\d{2})T[\d:.]+([+-]\d{2}:?\d{2})$/);
    if (lit) return lit[1];
    const utcMidnight = /^(\d{4}-\d{2}-\d{2})T00:00:00(?:\.0+)?Z$/.exec(raw);
    if (utcMidnight && isLong) return utcMidnight[1];
  }
  if (tz && tz !== 'UTC' && tz !== 'Z') {
    const z = hcZoneDayKey(ms, tz);
    if (z) return z;
  }
  return hcLocalDayKey(new Date(ms));
}

function hcParseRecords(root) {
  const payloads = hcCollectPayloads(root, [], 0).map((p, i) => ({ p, i, ts: hcTimeMs(hcField(p, ['timestamp'])) || 0 }));
  payloads.sort((a, b) => (a.ts - b.ts) || (a.i - b.i));
  const records = { steps: new Map(), distance: new Map(), exercise: new Map(), calories: new Map() };
  const deleted = new Set();
  const spanIndex = {};
  let latestSync = 0;
  let relevant = 0;
  payloads.forEach(({ p, ts, i }) => {
    if (ts > latestSync) latestSync = ts;
    const tz = String(hcField(p, ['timezone', 'time_zone', 'tz']) || '');
    hcList(hcField(p, ['deleted'])).forEach((d) => {
      const id = hcField(d, ['id', 'record_id']);
      if (id != null) deleted.add(String(id));
    });
    Object.keys(HC_KEYS).forEach((kind) => {
      Object.keys(p).forEach((k) => {
        if (!HC_KEYS[kind].includes(hcNorm(k))) return;
        hcList(p[k]).forEach((rec, j) => {
          const meta = hcIsObj(rec.metadata) ? rec.metadata : {};
          const id = hcField(meta, ['id']) ?? hcField(rec, ['id', 'record_id', 'uid']);
          const startRaw = hcField(rec, ['start_time', 'startTime', 'start', 'startDate', 'time', 'timestamp', 'date']);
          const endRaw = hcField(rec, ['end_time', 'endTime', 'end', 'endDate']);
          const startMs = hcTimeMs(startRaw);
          const endMs = hcTimeMs(endRaw);
          if (startMs == null) return;
          const hasId = id != null && id !== '';
          const span = `${kind}|${startMs}|${endMs == null ? '' : endMs}`;
          const startKey = `${kind}|start|${startMs}`;
          // Identity: record id. Id-less aggregates (the app's daily/N-minute buckets) are upserted by
          // type + start (the app re-sends a growing "today" bucket with a later end_time each sync, so
          // keying on the end would add every sync on top of the last). An id-less record never
          // double-counts an id'd record covering the same interval.
          const key = hasId ? `${kind}|id|${id}` : (spanIndex[span] || startKey);
          const version = hcTimeMs(hcField(meta, ['last_modified_time', 'lastModifiedTime'])) || 0;
          const order = ts * 1000 + i + j * 0.001;
          if (hasId) {
            const twin = records[kind].get(startKey);
            if (twin && twin.endMs === endMs) records[kind].delete(startKey);
          }
          const prev = records[kind].get(key);
          if (prev && (prev.version > version || (prev.version === version && prev.order > order))) return;
          records[kind].set(key, { rec, id: hasId ? String(id) : null, startRaw, startMs, endMs, tz, version, order });
          if (hasId) spanIndex[span] = key;
          relevant += 1;
        });
      });
    });
  });
  deleted.forEach((id) => {
    Object.keys(records).forEach((kind) => {
      [...records[kind].entries()].forEach(([key, r]) => { if (r.id === id) records[kind].delete(key); });
    });
  });
  return { records, latestSync, payloadCount: payloads.length, relevant };
}

function computeActivity(root, nowDate) {
  const now = nowDate instanceof Date ? nowDate : new Date();
  const parsed = hcParseRecords(root);
  const { records } = parsed;
  const byDay = {};
  const day = (key) => {
    if (!byDay[key]) byDay[key] = { steps: 0, stepsLong: 0, distM: 0, distLong: 0, kcal: 0, kcalLong: 0, sessions: 0, activeMin: 0, sessSteps: 0, sessDist: 0, title: '', titleAt: 0 };
    return byDay[key];
  };
  const dur = (r) => (r.endMs != null ? r.endMs - r.startMs : 0);
  records.steps.forEach((r) => {
    const n = hcNum(r.rec, ['count', 'value', 'steps', 'step_count', 'stepCount', 'total']);
    if (n == null || n < 0) return;
    const long = dur(r) >= HC_LONG_RECORD_MS;
    const d = day(hcDayKey(r.startRaw, r.startMs, r.rec, r.tz, long));
    if (long) d.stepsLong = Math.max(d.stepsLong, n); else d.steps += n;
  });
  records.distance.forEach((r) => {
    const m = hcDistanceMeters(r.rec);
    if (m == null || m < 0) return;
    const long = dur(r) >= HC_LONG_RECORD_MS;
    const d = day(hcDayKey(r.startRaw, r.startMs, r.rec, r.tz, long));
    if (long) d.distLong = Math.max(d.distLong, m); else d.distM += m;
  });
  records.calories.forEach((r) => {
    const c = hcNum(r.rec, ['calories', 'kcal', 'kilocalories', 'energy', 'value']);
    if (c == null || c < 0) return;
    const long = dur(r) >= HC_LONG_RECORD_MS;
    const d = day(hcDayKey(r.startRaw, r.startMs, r.rec, r.tz, long));
    if (long) d.kcalLong = Math.max(d.kcalLong, c); else d.kcal += c;
  });
  records.exercise.forEach((r) => {
    const sec = hcDurationSec(r.rec, r.startMs, r.endMs);
    if (sec != null && sec < HC_MIN_SESSION_SEC) return;
    const d = day(hcDayKey(r.startRaw, r.startMs, r.rec, r.tz, false));
    d.sessions += 1;
    d.activeMin += sec != null ? sec / 60 : 0;
    d.sessSteps += hcNum(r.rec, ['steps', 'step_count']) || 0;
    d.sessDist += hcNum(r.rec, ['distance_meters', 'distanceMeters', 'meters']) || 0;
    const title = hcField(r.rec, ['title', 'name']);
    if (typeof title === 'string' && title.trim() && r.startMs >= (d.titleAt || 0)) { d.title = title.trim().slice(0, 40); d.titleAt = r.startMs; }
  });

  const keys = Object.keys(byDay).sort();
  const firstKey = keys[0] || null;
  const cells = [];
  for (let i = HC_DAYS - 1; i >= 0; i -= 1) {
    const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const key = hcLocalDayKey(dt);
    const d = byDay[key];
    const tracked = Boolean(firstKey && key >= firstKey);
    const steps = d ? Math.round(Math.max(d.steps, d.stepsLong, d.sessSteps)) : 0;
    const distM = d ? Math.max(d.distM, d.distLong, d.sessDist) : 0;
    const sessions = d ? d.sessions : 0;
    const active = tracked && (steps >= HC_ACTIVE_STEPS || sessions > 0);
    cells.push({
      key, dow: dt.getDay(), dom: dt.getDate(), tracked, steps, distM, kcal: d ? Math.round(Math.max(d.kcal, d.kcalLong)) : 0,
      sessions, activeMin: d ? Math.round(d.activeMin) : 0, title: d ? d.title : '', active, hasData: Boolean(d), isToday: i === 0
    });
  }
  const today = cells[cells.length - 1];
  const trackedCells = cells.filter((c) => c.tracked);
  const activeDays = trackedCells.filter((c) => c.active).length;
  const inactiveDays = trackedCells.length - activeDays;
  const countBack = (fromIdx, pred) => {
    let n = 0;
    for (let i = fromIdx; i >= 0 && cells[i].tracked && pred(cells[i]); i -= 1) n += 1;
    return n;
  };
  const last = cells.length - 1;
  let lastActiveAgo = null;
  for (let i = last; i >= 0; i -= 1) {
    if (cells[i].tracked && cells[i].active) { lastActiveAgo = last - i; break; }
  }
  const streak = today.active ? countBack(last, (c) => c.active) : countBack(last - 1, (c) => c.active);
  const last7 = cells.slice(-7).filter((c) => c.tracked);
  const avgSteps7 = last7.length ? Math.round(last7.reduce((s, c) => s + c.steps, 0) / last7.length) : 0;
  const avgKm7 = last7.length ? last7.reduce((s, c) => s + c.distM, 0) / last7.length / 1000 : 0;
  return {
    hasData: parsed.relevant > 0 && trackedCells.length > 0,
    payloadCount: parsed.payloadCount,
    latestSync: parsed.latestSync,
    cells, today, activeDays, inactiveDays, trackedDays: trackedCells.length,
    streak, lastActiveAgo, avgSteps7, avgKm7,
    dedupedCounts: { steps: records.steps.size, distance: records.distance.size, exercise: records.exercise.size, calories: records.calories.size }
  };
}

function hcFmtInt(n) {
  return Math.round(n).toLocaleString('en-US');
}

function hcAgoLabel(ms, now) {
  if (!ms) return '';
  const min = Math.max(0, Math.round(((now || Date.now()) - ms) / 60000));
  if (min < 1) return 'synced just now';
  if (min < 60) return `synced ${min}m ago`;
  if (min < 1440) return `synced ${Math.round(min / 60)}h ago`;
  return `synced ${Math.round(min / 1440)}d ago`;
}

function renderActivity() {
  const host = document.getElementById('activity-body');
  if (!host) return null;
  let a;
  try {
    a = computeActivity(hcRoot, new Date());
  } catch (err) {
    // Health data must never be able to break the hub: fall back to the waiting state.
    console.warn('Famhub activity parse failed', err && err.message ? err.message : err);
    a = { hasData: false, payloadCount: 0 };
  }
  host.innerHTML = '';
  host.classList.toggle('is-empty', !a.hasData);
  if (!a.hasData) {
    const box = document.createElement('div');
    box.className = 'activity-empty';
    const title = document.createElement('div');
    title.className = 'activity-empty-title';
    title.textContent = 'Waiting for Health Connect sync';
    const hint = document.createElement('div');
    hint.className = 'activity-empty-hint';
    hint.textContent = a.payloadCount ? 'Sync received · enable Steps in HC Webhook' : 'Settings → Copy Health Webhook URL';
    box.append(title, hint);
    host.appendChild(box);
    return a;
  }
  const t = a.today;
  const head = document.createElement('div');
  head.className = 'activity-today';
  const big = document.createElement('div');
  big.className = 'activity-steps';
  const num = document.createElement('span');
  num.className = 'activity-steps-num';
  num.textContent = hcFmtInt(t.steps);
  const unit = document.createElement('span');
  unit.className = 'activity-steps-unit';
  unit.textContent = 'steps today';
  big.append(num, unit);
  const pill = document.createElement('span');
  pill.className = `activity-pill ${t.active ? 'is-active' : 'is-inactive'}`;
  pill.textContent = t.active ? 'Active today' : 'Inactive today';
  head.append(big, pill);

  const bits = [];
  if (t.distM > 0) bits.push(`${(t.distM / 1000).toFixed(t.distM >= 10000 ? 1 : 2).replace(/\.?0+$/, '')} km`);
  if (t.activeMin > 0) bits.push(t.title ? `${hcFmtInt(t.activeMin)} min · ${t.title}` : `${hcFmtInt(t.activeMin)} min walk`);
  if (t.kcal > 0) bits.push(`${hcFmtInt(t.kcal)} kcal`);
  const meta = document.createElement('div');
  meta.className = 'activity-meta';
  const sync = hcAgoLabel(a.latestSync);
  meta.textContent = [bits.join(' · ') || `Goal ${hcFmtInt(HC_ACTIVE_STEPS)} steps`, sync].filter(Boolean).join(' · ');

  const strip = document.createElement('div');
  strip.className = 'activity-strip';
  strip.setAttribute('role', 'img');
  strip.setAttribute('aria-label', `Last ${HC_DAYS} days: ${a.activeDays} active, ${a.inactiveDays} inactive`);
  const scale = Math.max(HC_ACTIVE_STEPS * 2, ...a.cells.map((c) => c.steps));
  strip.style.setProperty('--thr', String(Math.min(1, HC_ACTIVE_STEPS / scale).toFixed(3)));
  a.cells.forEach((c) => {
    const cell = document.createElement('div');
    const state = !c.tracked ? 'is-untracked' : (c.active ? 'is-active' : 'is-inactive');
    cell.className = `activity-day ${state}${c.isToday ? ' is-today' : ''}`;
    cell.dataset.day = c.key;
    cell.dataset.state = !c.tracked ? 'untracked' : (c.active ? 'active' : 'inactive');
    cell.title = `${c.key}: ${hcFmtInt(c.steps)} steps${c.sessions ? ` · ${c.sessions} session${c.sessions > 1 ? 's' : ''}` : ''}`;
    const wrap = document.createElement('span');
    wrap.className = 'activity-barwrap';
    const bar = document.createElement('span');
    bar.className = 'activity-bar';
    const h = c.tracked ? Math.max(c.active && c.steps < HC_ACTIVE_STEPS ? 28 : 8, Math.min(100, (c.steps / scale) * 100)) : 8;
    bar.style.height = `${h.toFixed(0)}%`;
    const lab = document.createElement('span');
    lab.className = 'activity-dow';
    lab.textContent = 'SMTWTFS'.charAt(c.dow);
    wrap.appendChild(bar);
    cell.append(wrap, lab);
    strip.appendChild(cell);
  });

  const stats = document.createElement('div');
  stats.className = 'activity-stats';
  const tile = (value, label, cls) => {
    const el = document.createElement('div');
    el.className = `activity-stat${cls ? ` ${cls}` : ''}`;
    const v = document.createElement('span');
    v.className = 'activity-stat-value';
    v.textContent = value;
    const l = document.createElement('span');
    l.className = 'activity-stat-label';
    l.textContent = label;
    el.append(v, l);
    return el;
  };
  const span = a.trackedDays;
  stats.appendChild(tile(`${a.activeDays} active · ${a.inactiveDays} inactive`, span >= HC_DAYS ? `Last ${HC_DAYS} days` : `Since first sync · ${span} day${span === 1 ? '' : 's'}`, 'stat-days'));
  if (t.active) {
    stats.appendChild(tile(`${a.streak}d streak`, 'Walk streak', 'stat-streak is-good'));
  } else if (a.lastActiveAgo === 1 && a.streak > 0) {
    stats.appendChild(tile(`${a.streak}d streak`, 'Walk today to keep it', 'stat-streak is-warn'));
  } else {
    const gap = a.lastActiveAgo == null ? span : a.lastActiveAgo;
    const ago = a.lastActiveAgo == null ? `No walk in ${span}d` : (a.lastActiveAgo === 1 ? 'Last walk yesterday' : `Last walk ${a.lastActiveAgo}d ago`);
    stats.appendChild(tile(`${gap}d inactive`, ago, 'stat-streak is-warn'));
  }
  stats.appendChild(tile(hcFmtInt(a.avgSteps7), a.avgKm7 > 0.05 ? `7d avg · ${a.avgKm7.toFixed(1)} km` : '7-day avg', 'stat-avg'));
  host.append(head, meta, strip, stats);
  return a;
}

function scheduleActivityRender() {
  if (hcRenderTimer) return;
  hcRenderTimer = setTimeout(() => {
    hcRenderTimer = null;
    try { renderActivity(); } catch (err) { console.warn('Famhub activity render failed', err && err.message ? err.message : err); }
  }, 120);
}

function setHcRoot(value) {
  hcRoot = value == null ? null : value;
  scheduleActivityRender();
}

// Handles SSE events under /hc (sub is '' for /hc, '/-Oabc' for a push child, deeper for patches).
function applyHcEvent(sub, data, isPatch) {
  try {
    applyHcEventUnsafe(sub, data, isPatch);
  } catch (err) {
    console.warn('Famhub hc event failed', err && err.message ? err.message : err);
  }
}

function applyHcEventUnsafe(sub, data, isPatch) {
  if (!sub || sub === '/') {
    if (isPatch && data && typeof data === 'object' && hcIsObj(hcRoot)) {
      let next = hcRoot;
      Object.keys(data).forEach((k) => { next = assignPath(next, `/${k}`, data[k]); });
      setHcRoot(next);
    } else {
      setHcRoot(data);
    }
    return;
  }
  if (isPatch && data && typeof data === 'object') {
    let next = hcRoot;
    Object.keys(data).forEach((k) => { next = assignPath(next, `${sub}/${k}`, data[k]); });
    setHcRoot(next);
  } else {
    setHcRoot(assignPath(hcRoot, sub, data));
  }
}

async function refreshHcSnapshot() {
  if (isRemoteView() || !getSyncKey()) return null;
  try {
    const res = await fetch(`${roomUrl('hc')}?ts=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const value = await res.json();
    setHcRoot(value);
    return value;
  } catch (err) {
    return null;
  }
}

function startHcRefresh() {
  stopHcRefresh();
  if (isRemoteView() || !getSyncKey()) return;
  refreshHcSnapshot();
  hcRefreshTimer = setInterval(() => { refreshHcSnapshot(); }, HC_REFRESH_MS);
}

function stopHcRefresh() {
  if (hcRefreshTimer) {
    clearInterval(hcRefreshTimer);
    hcRefreshTimer = null;
  }
}

function healthWebhookUrl() {
  const key = getSyncKey();
  return key ? roomUrl('hc') : '';
}

async function copyHealthWebhook(btn) {
  const url = healthWebhookUrl();
  if (!url) return false;
  const ok = await copyTextToClipboard(url);
  if (btn) {
    const label = btn.dataset.label || btn.textContent;
    btn.dataset.label = label;
    btn.textContent = ok ? 'Copied ✓' : 'Copy failed';
    clearTimeout(btn._hcTimer);
    btn._hcTimer = setTimeout(() => { btn.textContent = label; }, 1600);
  }
  return ok;
}

// --- INSIGHT PANE ---
function slideCount() {
  return document.querySelectorAll('.insight-slide').length;
}

function restartChalkAnim() {
  const el = document.getElementById('menu-text');
  if (!el) return;
  el.style.animation = 'none';
  void el.offsetWidth;
  el.style.animation = '';
}

function renderSlideDots() {
  const host = document.getElementById('slide-dots');
  if (!host) return;
  const labels = {
    quote: 'Show quote',
    outlook: 'Show outlook',
    repos: 'Show projects',
    overview: 'Show overview',
    activity: 'Show activity'
  };
  host.innerHTML = '';
  document.querySelectorAll('.insight-slide').forEach((slide, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'slide-dot' + (i === slideIdx ? ' is-active' : '');
    btn.dataset.slide = String(i);
    btn.setAttribute('aria-label', labels[slide.dataset.slide] || `Show slide ${i + 1}`);
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      jumpSlide(i);
    });
    host.appendChild(btn);
  });
}

function showSlide(index) {
  const n = slideCount();
  if (!n) return;
  slideIdx = ((index % n) + n) % n;
  document.querySelectorAll('.insight-slide').forEach((slide, i) => {
    slide.classList.toggle('is-active', i === slideIdx);
  });
  document.querySelectorAll('.slide-dot').forEach((dot, i) => {
    dot.classList.toggle('is-active', i === slideIdx);
  });
  document.querySelectorAll('.insight-slide')[slideIdx];
}

function startSlideCycle() {
  if (slideHoldTimer) {
    clearTimeout(slideHoldTimer);
    slideHoldTimer = null;
  }
  if (slideTimer) clearInterval(slideTimer);
  slideTimer = setInterval(() => showSlide(slideIdx + 1), SLIDE_MS);
}

function stopSlideCycle() {
  if (slideTimer) {
    clearInterval(slideTimer);
    slideTimer = null;
  }
}

function holdSlideCycle(ms) {
  const hold = Math.max(1000, Number(ms) || 20000);
  stopSlideCycle();
  if (slideHoldTimer) clearTimeout(slideHoldTimer);
  slideHoldTimer = setTimeout(() => {
    slideHoldTimer = null;
    startSlideCycle();
  }, hold);
}

function jumpSlide(index) {
  showSlide(index);
  startSlideCycle();
}

function jumpToSlideName(name) {
  const slides = [...document.querySelectorAll('.insight-slide')];
  const index = slides.findIndex((slide) => slide.dataset.slide === name);
  if (index >= 0) jumpSlide(index);
}

function initInsightPane() {
  const pane = document.getElementById('insight-pane');
  if (!pane) return;
  renderSlideDots();
  pane.addEventListener('click', (e) => {
    if (e.target.closest('.slide-dot, button, input, textarea, a, label')) return;
    jumpSlide(slideIdx + 1);
  });
  pane.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      jumpSlide(slideIdx + 1);
    }
  });
  showSlide(0);
  startSlideCycle();
}

// --- REMOTE DATA (high-level only) ---
function mergeTasks(remote, local) {
  const localItems = local || [];
  const localById = new Map(localItems.map(t => [t.id, t]));
  const remoteIds = new Set(remote.map(t => t.id));
  const merged = remote.map(rt => {
    const existing = localById.get(rt.id);
    const done = existing && existing.text === rt.text ? Boolean(existing.done) : Boolean(rt.done);
    const item = { id: rt.id, text: rt.text, done };
    const color = sanitizeHex(rt.color) || (existing && existing.text === rt.text ? sanitizeHex(existing.color) : '');
    if (color) item.color = color;
    return item;
  });
  const localOnly = localItems.filter(t => !remoteIds.has(t.id) && !PLACEHOLDER_TASKS.has(t.text));
  return merged.concat(localOnly);
}

function mergeEvents(remote, local) {
  const localItems = local || [];
  const remoteIds = new Set(remote.map(ev => ev.id));
  const synced = remote.map(ev => {
    const item = {
      id: ev.id,
      date: ev.date,
      time: ev.time,
      title: ev.title
    };
    const color = sanitizeHex(ev.color);
    if (color) item.color = color;
    return item;
  });
  const localOnly = localItems.filter(ev => !remoteIds.has(ev.id) && !PLACEHOLDER_EVENTS.has(ev.title));
  return synced.concat(localOnly);
}

function mergeRepos(remote) {
  return (remote || []).map(repo => {
    const item = {
      name: String(repo.name || '').trim(),
      lastPush: repo.lastPush || '',
      daysIdle: Number.isFinite(Number(repo.daysIdle)) ? Math.max(0, Math.floor(Number(repo.daysIdle))) : 0
    };
    const color = sanitizeHex(repo.color);
    if (color) item.color = color;
    return item;
  }).filter(repo => repo.name);
}

function mergeWeatherConfig(raw) {
  const current = weatherConfig || DEFAULT_WEATHER;
  if (!raw || typeof raw !== 'object') return current;
  const lat = Number(raw.lat);
  const lon = Number(raw.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return current;
  const unit = String(raw.unit || current.unit || 'celsius').toLowerCase() === 'fahrenheit'
    ? 'fahrenheit'
    : 'celsius';
  const label = String(raw.label || current.label || '').trim() || current.label;
  return { label, lat, lon, unit };
}

function mergeCountdowns(remote) {
  return (remote || []).map((item) => {
    if (!item) return null;
    const id = String(item.id || '').trim();
    const title = String(item.title || '').trim();
    const date = String(item.date || '').trim();
    if (!id || !title || !date) return null;
    const out = { id, title, date };
    const color = sanitizeHex(item.color);
    if (color) out.color = color;
    return out;
  }).filter(Boolean);
}

function mergePhotos(remote) {
  if (!Array.isArray(remote)) return [];
  return remote.map((item) => {
    if (!item) return null;
    if (typeof item === 'string') {
      const url = item.trim();
      return url ? { url, caption: '' } : null;
    }
    const url = String(item.url || item.src || '').trim();
    if (!url) return null;
    return { url, caption: String(item.caption || item.label || '').trim() };
  }).filter(Boolean);
}


const LOCAL_PHOTO_DB = 'famhub_local_photos';
const LOCAL_PHOTO_STORE = 'photos';

function revokeLocalPhotoUrls() {
  (localPhotos || []).forEach((item) => {
    const url = item && (item.url || item.src);
    if (url && String(url).startsWith('blob:')) {
      try { URL.revokeObjectURL(url); } catch (err) { /* ignore */ }
    }
  });
}

function openLocalPhotoDb() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(LOCAL_PHOTO_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(LOCAL_PHOTO_STORE)) {
        db.createObjectStore(LOCAL_PHOTO_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

function waitForIdbTx(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
  });
}

function idbRequest(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function loadLocalPhotos() {
  revokeLocalPhotoUrls();
  localPhotos = [];
  try {
    const db = await openLocalPhotoDb();
    const tx = db.transaction(LOCAL_PHOTO_STORE, 'readonly');
    const rows = await idbRequest(tx.objectStore(LOCAL_PHOTO_STORE).getAll());
    db.close();
    const records = (rows || []).slice().sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0));
    localPhotos = records.map((row) => {
      if (!row || !row.blob) return null;
      const url = URL.createObjectURL(row.blob);
      const name = String(row.name || 'Personal').trim() || 'Personal';
      return { id: row.id, url, src: url, caption: name, label: name, local: true };
    }).filter(Boolean);
  } catch (err) {
    localPhotos = [];
  }
  return localPhotos;
}

function onLocalPhotosChanged() {
  if (localPhotosReady && artTheme === 'personal' && !hasPersonalPhotos()) {
    artTheme = 'all';
    localStorage.setItem(ART_THEME_KEY, artTheme);
  }
  if (photoList().length) setPhoto(artTheme === 'personal' ? 0 : photoIdx);
  renderArtMenu();
}

async function addLocalPhotos(files) {
  const list = [...(files || [])].filter((file) => file && typeof file.type === 'string' && file.type.startsWith('image/') && file.size > 0);
  if (!list.length) return 0;
  const db = await openLocalPhotoDb();
  const tx = db.transaction(LOCAL_PHOTO_STORE, 'readwrite');
  const store = tx.objectStore(LOCAL_PHOTO_STORE);
  const now = Date.now();
  list.forEach((file, i) => {
    store.put({
      id: `local-${now}-${i}-${Math.random().toString(36).slice(2, 8)}`,
      blob: file,
      name: file.name || 'Photo',
      type: file.type,
      addedAt: now + i
    });
  });
  await waitForIdbTx(tx);
  db.close();
  await loadLocalPhotos();
  if (hasPersonalPhotos()) {
    artTheme = 'personal';
    localStorage.setItem(ART_THEME_KEY, artTheme);
  }
  onLocalPhotosChanged();
  return list.length;
}

async function clearLocalPhotos() {
  try {
    const db = await openLocalPhotoDb();
    const tx = db.transaction(LOCAL_PHOTO_STORE, 'readwrite');
    tx.objectStore(LOCAL_PHOTO_STORE).clear();
    await waitForIdbTx(tx);
    db.close();
  } catch (err) {
    // Still drop in-memory URLs if the database is unavailable.
  }
  revokeLocalPhotoUrls();
  localPhotos = [];
  onLocalPhotosChanged();
}

function openLocalPhotoPicker() {
  const input = document.getElementById('local-photo-input');
  if (!input) return;
  input.value = '';
  input.click();
}

function initLocalPhotoPicker() {
  const input = document.getElementById('local-photo-input');
  if (!input || input.dataset.bound === '1') return;
  input.dataset.bound = '1';
  input.addEventListener('change', async () => {
    const files = input.files;
    if (!files || !files.length) return;
    try {
      await addLocalPhotos(files);
    } catch (err) {
      // Local add can fail if IndexedDB is blocked; leave the menu usable.
    }
    input.value = '';
  });
}

async function initLocalPhotos() {
  try {
    initLocalPhotoPicker();
    await loadLocalPhotos();
    const stored = localStorage.getItem(ART_THEME_KEY);
    if (stored && isValidArtTheme(stored)) artTheme = stored;
  } catch (err) {
    // IndexedDB can be blocked; keep the dashboard running without local album.
  } finally {
    localPhotosReady = true;
    if (typeof localPhotosReadyResolve === 'function') localPhotosReadyResolve();
  }
  onLocalPhotosChanged();
}

function emptyMealSlots() {
  return { breakfast: [], lunch: [], snack: [], dinner: [] };
}

function flattenMealDishes(meals) {
  const lines = [];
  MEAL_SLOTS.forEach((slot) => {
    (meals && meals[slot] ? meals[slot] : []).forEach((line) => {
      const text = String(line || '').trim();
      if (text) lines.push(text);
    });
  });
  return lines;
}

function normalizeMealSlot(value) {
  const s = String(value || '').trim().toLowerCase().replace(/[_-]+/g, ' ');
  if (!s) return null;
  if (/^(breakfast|colazione)\b/.test(s) || s === 'breakfast') return 'breakfast';
  if (/^(lunch|pranzo|almoco|almoço)\b/.test(s) || s === 'lunch') return 'lunch';
  if (/^(snack|merenda|afternoon|afternoon snack|lanche)\b/.test(s) || /merenda|afternoon/.test(s)) return 'snack';
  if (/^(dinner|cena|jantar)\b/.test(s) || s === 'dinner') return 'dinner';
  if (s === 'breakfast') return 'breakfast';
  return null;
}

function mealHeadingSlot(line) {
  const text = String(line || '').trim();
  if (!text) return null;
  if (text.length > 28 && /\s/.test(text) && !/:$/.test(text)) return null;
  const cleaned = text.replace(/[:.]+$/, '');
  return normalizeMealSlot(cleaned);
}

function parseLegacyMenuItems(items) {
  const meals = emptyMealSlots();
  let current = 'lunch';
  (items || []).forEach((line) => {
    const text = String(line || '').trim();
    if (!text) return;
    const heading = mealHeadingSlot(text);
    if (heading && text.length <= 28) {
      current = heading;
      return;
    }
    meals[current].push(text);
  });
  return meals;
}

function normalizeMenuRecord(raw, date) {
  const ymd = date || todayYmd();
  if (!raw || typeof raw !== 'object' || String(raw.date || '') !== ymd) {
    return { date: ymd, meals: emptyMealSlots(), mealUpdatedAt: {}, items: [] };
  }
  const meals = emptyMealSlots();
  if (raw.meals && typeof raw.meals === 'object') {
    MEAL_SLOTS.forEach((slot) => {
      meals[slot] = Array.isArray(raw.meals[slot])
        ? raw.meals[slot].map((line) => String(line || '').trim()).filter(Boolean)
        : [];
    });
  } else {
    Object.assign(meals, parseLegacyMenuItems(raw.items || []));
  }
  const mealUpdatedAt = {};
  if (raw.mealUpdatedAt && typeof raw.mealUpdatedAt === 'object') {
    MEAL_SLOTS.forEach((slot) => {
      const n = Number(raw.mealUpdatedAt[slot]);
      if (Number.isFinite(n) && n > 0) mealUpdatedAt[slot] = n;
    });
  }
  return { date: ymd, meals, mealUpdatedAt, items: flattenMealDishes(meals) };
}

function readStoredMenu(date) {
  return normalizeMenuRecord(readJsonKey(MENU_KEY, null), date || todayYmd());
}

function writeStoredMenu(record) {
  const next = normalizeMenuRecord({ ...(record || {}), date: (record && record.date) || todayYmd() }, (record && record.date) || todayYmd());
  localStorage.setItem(MENU_KEY, JSON.stringify(next));
  return next;
}

function getTodaysMeals(date) {
  const ymd = date || todayYmd();
  const local = readStoredMenu(ymd);
  if (flattenMealDishes(local.meals).length) return local.meals;
  if (remoteMenu && remoteMenu.date === ymd) {
    const remote = normalizeMenuRecord(remoteMenu, ymd);
    if (flattenMealDishes(remote.meals).length) return remote.meals;
  }
  return emptyMealSlots();
}

function mealHasDishes(slot, date) {
  const meals = getTodaysMeals(date);
  return Boolean(meals[slot] && meals[slot].length);
}

function mergeMenu(remote) {
  if (!remote || typeof remote !== 'object') return { date: '', items: [], meals: emptyMealSlots(), mealUpdatedAt: {} };
  const date = String(remote.date || '').trim();
  if (remote.meals && typeof remote.meals === 'object') return normalizeMenuRecord({ ...remote, date }, date || todayYmd());
  const items = Array.isArray(remote.items)
    ? remote.items.map((line) => String(line || '').trim()).filter(Boolean)
    : [];
  const meals = parseLegacyMenuItems(items);
  return { date, items: flattenMealDishes(meals), meals, mealUpdatedAt: {} };
}

function readJsonKey(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch (err) {
    return fallback;
  }
}

function hiddenRoutineIds() {
  const raw = readJsonKey(ROUTINES_HIDDEN_KEY, []);
  return new Set(Array.isArray(raw) ? raw.map(String) : []);
}

function extraRoutines() {
  const raw = readJsonKey(ROUTINES_EXTRA_KEY, []);
  return Array.isArray(raw) ? raw.filter((item) => item && item.id && item.text) : [];
}

function mergeRoutines(remote) {
  const hidden = hiddenRoutineIds();
  const remoteItems = (remote || []).map((item) => {
    if (!item) return null;
    const id = String(item.id || '').trim();
    const text = String(item.text || '').trim();
    if (!id || !text || hidden.has(id)) return null;
    return { id, text };
  }).filter(Boolean);
  const remoteIds = new Set(remoteItems.map((item) => item.id));
  const localOnly = extraRoutines().filter((item) => {
    const id = String(item.id);
    return id && item.text && !remoteIds.has(id) && !hidden.has(id);
  });
  return remoteItems.concat(localOnly);
}

async function loadRemoteData() {
  if (!localPhotosReady) {
    try { await localPhotosReadyPromise; } catch (err) { /* continue */ }
  }
  try {
    const res = await fetch(`${DATA_URL}?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) {
      lastDataFetchAt = Date.now();
      lastDataFetchOk = false;
      updateSyncStatus();
      return;
    }
    const data = await res.json();
    lastDataFetchAt = Date.now();
    lastDataFetchOk = true;
    if (data.updatedAt) dataUpdatedAt = String(data.updatedAt);
    if (Array.isArray(data.events)) {
      events = mergeEvents(data.events, events);
      saveEvents();
    }
    if (Array.isArray(data.tasks)) {
      tasks = mergeTasks(data.tasks, tasks);
      saveTasks();
    }
    if (Array.isArray(data.repos)) {
      repos = mergeRepos(data.repos);
      saveRepos();
    }
    if (data.weather) {
      const next = mergeWeatherConfig(data.weather);
      const changed = !weatherConfig
        || next.lat !== weatherConfig.lat
        || next.lon !== weatherConfig.lon
        || next.unit !== weatherConfig.unit
        || next.label !== weatherConfig.label;
      weatherConfig = next;
      if (changed) fetchWeather(true);
      else renderWeather();
    }
    if (Array.isArray(data.countdowns)) {
      countdowns = mergeCountdowns(data.countdowns);
      renderCountdowns();
    }
    if (data.menu) {
      remoteMenu = mergeMenu(data.menu);
      renderMenu();
    }
    if (Array.isArray(data.routines)) {
      routines = mergeRoutines(data.routines);
      renderRoutines();
    }
    if (Array.isArray(data.photos)) {
      const nextPhotos = mergePhotos(data.photos);
      const changed = JSON.stringify(nextPhotos) !== JSON.stringify(albumPhotos);
      albumPhotos = nextPhotos;
      if (localPhotosReady && artTheme === 'personal' && !hasPersonalPhotos()) {
        artTheme = 'all';
        localStorage.setItem(ART_THEME_KEY, artTheme);
      }
      if (changed) setPhoto(photoIdx);
      renderArtMenu();
    }
    updateSyncStatus();
    renderOverview();
  } catch (err) {
    lastDataFetchAt = Date.now();
    lastDataFetchOk = false;
    updateSyncStatus();
  }
}


// --- WEATHER ---
function weatherUnitSymbol(unit) {
  return String(unit || weatherConfig.unit || 'celsius').toLowerCase() === 'fahrenheit' ? '°F' : '°C';
}

function weatherIcon(code, isDay = true) {
  const c = Number(code);
  if (!Number.isFinite(c)) return '🌡️';
  if (c === 0) return isDay ? '☀️' : '🌙';
  if (c === 1) return isDay ? '🌤️' : '🌙';
  if (c === 2) return '⛅';
  if (c === 3) return '☁️';
  if (c === 45 || c === 48) return '🌫️';
  if (c >= 51 && c <= 67) return '🌧️';
  if (c >= 71 && c <= 77) return '❄️';
  if (c >= 80 && c <= 82) return '🌦️';
  if (c >= 85 && c <= 86) return '❄️';
  if (c >= 95 && c <= 99) return '⛈️';
  return '🌡️';
}

function formatTemp(value, withUnit = false) {
  if (!Number.isFinite(Number(value))) return '—';
  const rounded = Math.round(Number(value));
  return withUnit ? `${rounded}${weatherUnitSymbol()}` : `${rounded}°`;
}

function weatherCacheFingerprint(cfg) {
  return `${cfg.lat},${cfg.lon},${cfg.unit || 'celsius'}`;
}

function readWeatherCache() {
  const raw = readJsonKey(WEATHER_CACHE_KEY, null);
  if (!raw || !raw.data || !raw.fetchedAt) return null;
  return raw;
}

function renderWeather() {
  const badge = document.getElementById('weather-badge');
  const forecastHost = document.getElementById('forecast-list');
  const current = weatherData && weatherData.current;
  const daily = weatherData && weatherData.daily;
  if (badge) {
    if (current && Number.isFinite(Number(current.temperature_2m))) {
      badge.hidden = false;
      const icon = weatherIcon(current.weather_code, current.is_day !== 0);
      const place = weatherConfig && weatherConfig.label ? weatherConfig.label : '';
      badge.innerHTML = '';
      const iconEl = document.createElement('span');
      iconEl.className = 'weather-icon';
      iconEl.textContent = icon;
      const tempEl = document.createElement('span');
      tempEl.className = 'weather-temp';
      tempEl.textContent = formatTemp(current.temperature_2m);
      badge.append(iconEl, tempEl);
      if (place) {
        const placeEl = document.createElement('span');
        placeEl.className = 'weather-place';
        placeEl.textContent = place;
        badge.appendChild(placeEl);
      }
      const pop = current.precipitation_probability;
      const titleParts = [place, formatTemp(current.temperature_2m, true)];
      if (Number.isFinite(Number(pop))) titleParts.push(`${pop}% chance of rain`);
      badge.title = titleParts.filter(Boolean).join(' · ');
    } else {
      badge.hidden = true;
      badge.replaceChildren();
    }
  }
  if (!forecastHost) return;
  forecastHost.innerHTML = '';
  if (!daily || !Array.isArray(daily.time) || !daily.time.length) {
    const empty = document.createElement('div');
    empty.className = 'forecast-empty';
    empty.style.gridColumn = '1 / -1';
    empty.textContent = 'Weather updates shortly';
    forecastHost.appendChild(empty);
    return;
  }
  const today = todayYmd();
  daily.time.slice(0, 3).forEach((dateStr, i) => {
    const day = document.createElement('div');
    const isToday = dateStr === today;
    day.className = 'forecast-day' + (isToday ? ' is-today' : '');
    const name = document.createElement('div');
    name.className = 'forecast-name';
    if (isToday) name.textContent = 'Today';
    else {
      const [year, month, date] = String(dateStr).split('-').map(Number);
      const dt = new Date(year, month - 1, date);
      name.textContent = dt.toLocaleDateString('en-US', { weekday: 'short' });
    }
    const icon = document.createElement('div');
    icon.className = 'forecast-icon';
    icon.textContent = weatherIcon((daily.weather_code || [])[i], true);
    const temps = document.createElement('div');
    temps.className = 'forecast-temps';
    const hi = formatTemp((daily.temperature_2m_max || [])[i]);
    const lo = formatTemp((daily.temperature_2m_min || [])[i]);
    temps.innerHTML = '';
    temps.appendChild(document.createTextNode(hi + ' '));
    const loEl = document.createElement('span');
    loEl.textContent = lo;
    temps.appendChild(loEl);
    day.append(name, icon, temps);
    const pop = (daily.precipitation_probability_max || [])[i];
    if (Number.isFinite(Number(pop)) && Number(pop) > 0) {
      const popEl = document.createElement('div');
      popEl.className = 'forecast-pop';
      popEl.textContent = `💧 ${pop}%`;
      day.appendChild(popEl);
    }
    forecastHost.appendChild(day);
  });
  renderRainHeadsUp();
  if (openFlyout === 'weather') renderHourlyForecast();
}

async function fetchWeather(force = false) {
  const cfg = weatherConfig || DEFAULT_WEATHER;
  const cache = readWeatherCache();
  const same = cache && cache.key === weatherCacheFingerprint(cfg);
  if (same && !force && Date.now() - cache.fetchedAt < WEATHER_REFRESH_MS) {
    weatherData = cache.data;
    renderWeather();
    return;
  }
  if (same && cache.data) {
    weatherData = cache.data;
    renderWeather();
  }
  const unit = String(cfg.unit || 'celsius').toLowerCase() === 'fahrenheit' ? 'fahrenheit' : 'celsius';
  const params = new URLSearchParams({
    latitude: String(cfg.lat),
    longitude: String(cfg.lon),
    current: 'temperature_2m,apparent_temperature,weather_code,precipitation_probability,is_day,relative_humidity_2m,wind_speed_10m',
    hourly: 'temperature_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,wind_speed_10m,relative_humidity_2m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    timezone: TZ,
    forecast_days: '3',
    temperature_unit: unit,
    wind_speed_unit: unit === 'fahrenheit' ? 'mph' : 'kmh'
  });
  const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error('weather http');
    const data = await res.json();
    weatherData = data;
    localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify({
      key: weatherCacheFingerprint(cfg),
      fetchedAt: Date.now(),
      data
    }));
    renderWeather();
  } catch (err) {
    if (same && cache && cache.data) {
      weatherData = cache.data;
      renderWeather();
    }
  }
}

function initWeather() {
  const cache = readWeatherCache();
  if (cache && cache.data) {
    weatherData = cache.data;
    renderWeather();
  }
  fetchWeather(false);
  if (weatherTimer) clearInterval(weatherTimer);
  weatherTimer = setInterval(() => fetchWeather(false), WEATHER_REFRESH_MS);
}

function formatHourLabel(iso) {
  const hour = Number(String(iso).slice(11, 13));
  if (!Number.isFinite(hour)) return iso;
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 || 12;
  return `${h12} ${suffix}`;
}

function currentHourStamp(date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date || new Date());
  const get = (type) => (parts.find((part) => part.type === type) || {}).value || '';
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:00`;
}

function hourlyWindow(hours = 12) {
  const hourly = (weatherData && weatherData.hourly) || {};
  const times = hourly.time || [];
  const start = currentHourStamp();
  let startIdx = times.findIndex((stamp) => stamp >= start);
  if (startIdx < 0) startIdx = 0;
  const slice = [];
  const endIdx = Math.min(times.length, startIdx + hours);
  for (let i = startIdx; i < endIdx; i += 1) {
    slice.push({
      time: times[i],
      pop: hourly.precipitation_probability && hourly.precipitation_probability[i],
      precip: hourly.precipitation && hourly.precipitation[i]
    });
  }
  return slice;
}

function computeRainAlert() {
  const hours = hourlyWindow(12);
  if (!hours.length) return null;
  const now = hours[0];
  const nowPop = Number(now.pop);
  const nowPrecip = Number(now.precip);
  const rainingNow = (Number.isFinite(nowPrecip) && nowPrecip > 0.1) || (Number.isFinite(nowPop) && nowPop >= 50);
  if (rainingNow) {
    const pct = Number.isFinite(nowPop) ? `${Math.round(nowPop)}%` : '';
    return { kind: 'now', label: pct ? `☂ Rain now · ${pct}` : '☂ Rain now', pop: nowPop, time: now.time };
  }
  for (let i = 1; i < hours.length; i += 1) {
    const hour = hours[i];
    const pop = Number(hour.pop);
    const precip = Number(hour.precip);
    if ((Number.isFinite(pop) && pop >= 45) || (Number.isFinite(precip) && precip >= 0.2)) {
      const when = formatHourLabel(hour.time);
      const pct = Number.isFinite(pop) ? `${Math.round(pop)}%` : '';
      return { kind: 'later', label: pct ? `☂ Rain ~${when} · ${pct}` : `☂ Rain ~${when}`, pop, time: hour.time };
    }
  }
  return null;
}

function renderRainHeadsUp() {
  const pill = document.getElementById('rain-heads-up');
  if (!pill) return;
  rainAlert = computeRainAlert();
  if (!rainAlert) {
    pill.hidden = true;
    pill.textContent = '';
    return;
  }
  pill.hidden = false;
  pill.textContent = rainAlert.label;
}

function formatWind(value, units) {
  if (value == null || value === '') return '';
  const num = Math.round(Number(value));
  if (!Number.isFinite(num)) return '';
  const unit = (units && units.wind_speed_10m) || 'km/h';
  return `${num} ${unit}`;
}

function renderHourlyForecast() {
  const host = document.getElementById('hourly-forecast-body');
  if (!host) return;
  host.innerHTML = '';
  if (!weatherData) {
    host.textContent = 'Loading forecast…';
    return;
  }
  const current = weatherData.current || {};
  const daily = weatherData.daily || {};
  const hourly = weatherData.hourly || {};
  const units = weatherData.current_units || weatherData.hourly_units || {};
  const summary = document.createElement('div');
  summary.className = 'hourly-summary';
  const place = document.createElement('div');
  place.className = 'hourly-summary-place';
  place.textContent = (weatherConfig && weatherConfig.label) || 'Local weather';
  const temp = document.createElement('div');
  temp.className = 'hourly-summary-temp';
  temp.textContent = formatTemp(current.temperature_2m);
  const facts = document.createElement('div');
  facts.className = 'hourly-summary-facts';
  const bits = [];
  if (current.apparent_temperature != null) bits.push(`Feels like ${formatTemp(current.apparent_temperature)}`);
  if (current.relative_humidity_2m != null) bits.push(`${Math.round(current.relative_humidity_2m)}% humidity`);
  const wind = formatWind(current.wind_speed_10m, units);
  if (wind) bits.push(wind);
  const high = daily.temperature_2m_max && daily.temperature_2m_max[0];
  const low = daily.temperature_2m_min && daily.temperature_2m_min[0];
  if (high != null && low != null) bits.push(`H ${formatTemp(high)} / L ${formatTemp(low)}`);
  facts.textContent = bits.join(' · ');
  summary.append(place, temp, facts);
  host.appendChild(summary);

  const times = hourly.time || [];
  const start = currentHourStamp();
  let startIdx = times.findIndex((stamp) => stamp >= start);
  if (startIdx < 0) startIdx = 0;
  const list = document.createElement('div');
  list.className = 'hourly-list';
  const endIdx = Math.min(times.length, startIdx + 24);
  for (let i = startIdx; i < endIdx; i += 1) {
    const row = document.createElement('div');
    row.className = 'hourly-row';
    if (i === startIdx) row.classList.add('is-now');
    const hour = document.createElement('span');
    hour.className = 'hourly-hour';
    hour.textContent = i === startIdx ? 'Now' : formatHourLabel(times[i]);
    const icon = document.createElement('span');
    icon.className = 'hourly-icon';
    icon.textContent = weatherIcon(hourly.weather_code && hourly.weather_code[i], 1);
    const tempEl = document.createElement('span');
    tempEl.className = 'hourly-temp';
    tempEl.textContent = formatTemp(hourly.temperature_2m && hourly.temperature_2m[i]);
    const pop = document.createElement('span');
    pop.className = 'hourly-pop';
    const chance = hourly.precipitation_probability && hourly.precipitation_probability[i];
    pop.textContent = chance == null ? '' : `${Math.round(chance)}%`;
    const windEl = document.createElement('span');
    windEl.className = 'hourly-wind';
    windEl.textContent = formatWind(hourly.wind_speed_10m && hourly.wind_speed_10m[i], weatherData.hourly_units || units);
    row.append(hour, icon, tempEl, pop, windEl);
    list.appendChild(row);
  }
  if (!list.childElementCount) {
    const empty = document.createElement('div');
    empty.className = 'cal-day-empty';
    empty.textContent = 'Hourly forecast is still loading.';
    list.appendChild(empty);
  }
  host.appendChild(list);

  const outlook = document.createElement('div');
  outlook.className = 'hourly-outlook';
  const title = document.createElement('div');
  title.className = 'hub-flyout-title';
  title.textContent = '3-day outlook';
  outlook.appendChild(title);
  const days = daily.time || [];
  days.slice(0, 3).forEach((day, i) => {
    const row = document.createElement('div');
    row.className = 'hourly-row';
    const label = document.createElement('span');
    label.className = 'hourly-hour';
    const [year, month, date] = String(day).split('-').map(Number);
    label.textContent = i === 0 ? 'Today' : new Date(year, month - 1, date).toLocaleDateString('en-US', { weekday: 'short' });
    const icon = document.createElement('span');
    icon.className = 'hourly-icon';
    icon.textContent = weatherIcon(daily.weather_code && daily.weather_code[i], 1);
    const range = document.createElement('span');
    range.className = 'hourly-temp';
    range.textContent = `${formatTemp(daily.temperature_2m_max && daily.temperature_2m_max[i])} / ${formatTemp(daily.temperature_2m_min && daily.temperature_2m_min[i])}`;
    const pop = document.createElement('span');
    pop.className = 'hourly-pop';
    const chance = daily.precipitation_probability_max && daily.precipitation_probability_max[i];
    pop.textContent = chance == null ? '' : `${Math.round(chance)}%`;
    row.append(label, icon, range, pop);
    outlook.appendChild(row);
  });
  host.appendChild(outlook);
}

function worldDayLabel(remoteYmd, localYmd) {
  const diff = (ymdValue(remoteYmd) - ymdValue(localYmd)) / 86400000;
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  const [year, month, day] = String(remoteYmd).split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-US', { weekday: 'short' });
}

function renderWorldClock() {
  const list = document.getElementById('world-clock-list');
  if (!list) return;
  list.innerHTML = '';
  const now = new Date();
  const localYmd = todayYmd();
  WORLD_CLOCKS.forEach((city) => {
    const timeFmt = new Intl.DateTimeFormat('en-US', {
      timeZone: city.tz,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
    const zoneFmt = new Intl.DateTimeFormat('en-US', {
      timeZone: city.tz,
      timeZoneName: 'short'
    });
    const dateFmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: city.tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    const zone = (zoneFmt.formatToParts(now).find((part) => part.type === 'timeZoneName') || {}).value || '';
    const ymd = dateFmt.format(now);
    const hourFmt = new Intl.DateTimeFormat('en-US', {
      timeZone: city.tz,
      hour: '2-digit',
      hourCycle: 'h23'
    });
    const hour = Number((hourFmt.formatToParts(now).find((part) => part.type === 'hour') || {}).value);
    const isDay = Number.isFinite(hour) && hour >= 6 && hour < 18;
    const li = document.createElement('li');
    li.className = 'world-clock-row';
    li.dataset.city = city.city;
    li.dataset.dayNight = isDay ? 'day' : 'night';
    li.dataset.hour = String(hour);
    const name = document.createElement('div');
    name.className = 'world-clock-city';
    const icon = document.createElement('span');
    icon.className = `world-clock-icon ${isDay ? 'is-day' : 'is-night'}`;
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = isDay
      ? '<svg viewBox="0 0 24 24" width="18" height="18" focusable="false"><circle cx="12" cy="12" r="4.2" fill="currentColor"/><g stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"><line x1="12" y1="2.2" x2="12" y2="5.1"/><line x1="12" y1="18.9" x2="12" y2="21.8"/><line x1="2.2" y1="12" x2="5.1" y2="12"/><line x1="18.9" y1="12" x2="21.8" y2="12"/><line x1="5.05" y1="5.05" x2="7.15" y2="7.15"/><line x1="16.85" y1="16.85" x2="18.95" y2="18.95"/><line x1="5.05" y1="18.95" x2="7.15" y2="16.85"/><line x1="16.85" y1="7.15" x2="18.95" y2="5.05"/></g></svg>'
      : '<svg viewBox="0 0 24 24" width="18" height="18" focusable="false"><path fill="currentColor" d="M14.3 3.1a8.7 8.7 0 1 0 6.5 14.3 8.3 8.3 0 0 1-8.2-11.6 7 7 0 0 0 1.7-2.7z"/></svg>';
    const label = document.createElement('span');
    label.textContent = city.city;
    name.append(icon, label);
    const time = document.createElement('div');
    time.className = 'world-clock-time';
    time.textContent = timeFmt.format(now);
    const meta = document.createElement('div');
    meta.className = 'world-clock-meta';
    meta.textContent = `${worldDayLabel(ymd, localYmd)} · ${zone}`;
    li.append(name, time, meta);
    list.appendChild(li);
  });
}

function addDaysYmd(ymd, days) {
  const value = ymdValue(ymd);
  if (Number.isNaN(value)) return ymd;
  return new Date(value + (days * 86400000)).toISOString().slice(0, 10);
}

function addMonthsYmd(ymd, months) {
  const [year, month, day] = String(ymd).split('-').map(Number);
  const cursor = new Date(Date.UTC(year, month - 1 + months, 1));
  const last = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 0)).getUTCDate();
  const nextDay = Math.min(day || 1, last);
  const y = cursor.getUTCFullYear();
  const m = String(cursor.getUTCMonth() + 1).padStart(2, '0');
  const d = String(nextDay).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function startOfWeekSunday(ymd) {
  const value = ymdValue(ymd);
  const dow = new Date(value).getUTCDay();
  return addDaysYmd(ymd, -dow);
}

function eventsOn(ymd) {
  return events.filter((ev) => ev.date === ymd && !isItemDismissed('event', ev.id)).slice().sort((a, b) => eventSortKey(a).localeCompare(eventSortKey(b)));
}

function formatCalendarHeading(ymd, view) {
  if (view === 'weekly') {
    const start = startOfWeekSunday(ymd);
    const end = addDaysYmd(start, 6);
    const [ys, ms, ds] = start.split('-').map(Number);
    const [ye, me, de] = end.split('-').map(Number);
    const left = new Date(ys, ms - 1, ds).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const right = new Date(ye, me - 1, de).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const year = ys === ye ? String(ye) : `${ys}–${ye}`;
    return `${left} – ${right}, ${year}`;
  }
  const [year, month] = String(ymd).split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function renderCalendarDayList(ymd) {
  const host = document.getElementById('calendar-day-events');
  if (!host) return;
  if (calendarView !== 'monthly' || !ymd) {
    host.innerHTML = '';
    host.hidden = calendarView !== 'monthly';
    return;
  }
  host.hidden = false;
  host.innerHTML = '';
  const [year, month, day] = String(ymd).split('-').map(Number);
  const title = document.createElement('h4');
  title.textContent = new Date(year, month - 1, day).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric'
  });
  host.appendChild(title);
  const dayEvents = eventsOn(ymd);
  if (!dayEvents.length) {
    const empty = document.createElement('div');
    empty.className = 'cal-day-empty';
    empty.textContent = 'No events this day.';
    host.appendChild(empty);
    return;
  }
  dayEvents.forEach((ev) => {
    const row = document.createElement('div');
    row.className = 'cal-day-item';
    const time = document.createElement('div');
    time.className = 'cal-day-time';
    time.textContent = formatEventTime(ev.time);
    const name = document.createElement('div');
    name.className = 'cal-day-title';
    name.textContent = ev.title;
    applyItemColor(name, ev.color);
    row.append(time, name);
    host.appendChild(row);
  });
}

function renderMonthlyCalendar(ymd) {
  const host = document.getElementById('calendar-view');
  host.innerHTML = '';
  const grid = document.createElement('div');
  grid.className = 'cal-grid';
  ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].forEach((label) => {
    const dow = document.createElement('div');
    dow.className = 'cal-dow';
    dow.textContent = label;
    grid.appendChild(dow);
  });
  const [year, month] = String(ymd).split('-').map(Number);
  const monthStart = `${year}-${String(month).padStart(2, '0')}-01`;
  const start = startOfWeekSunday(monthStart);
  const today = todayYmd();
  for (let i = 0; i < 42; i += 1) {
    const cellYmd = addDaysYmd(start, i);
    const [, cellMonth, cellDay] = cellYmd.split('-').map(Number);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cal-cell';
    btn.dataset.date = cellYmd;
    if (cellMonth !== month) btn.classList.add('is-outside');
    if (cellYmd === today) btn.classList.add('is-today');
    if (cellYmd === calendarSelectedYmd) btn.classList.add('is-selected');
    const num = document.createElement('span');
    num.className = 'cal-cell-num';
    num.textContent = String(cellDay);
    const dots = document.createElement('div');
    dots.className = 'cal-dots';
    eventsOn(cellYmd).slice(0, 4).forEach((ev) => {
      const dot = document.createElement('span');
      dot.className = 'cal-dot';
      const color = ev.color || '#c8c8c8';
      dot.style.background = color;
      dots.appendChild(dot);
    });
    btn.append(num, dots);
    btn.addEventListener('click', () => {
      calendarSelectedYmd = cellYmd;
      calendarCursorYmd = cellYmd;
      renderCalendarFlyout();
      armFlyoutTimer('calendar');
    });
    grid.appendChild(btn);
  }
  host.appendChild(grid);
}

function renderWeeklyCalendar(ymd) {
  const host = document.getElementById('calendar-view');
  host.innerHTML = '';
  const week = document.createElement('div');
  week.className = 'cal-week';
  const start = startOfWeekSunday(ymd);
  const today = todayYmd();
  for (let i = 0; i < 7; i += 1) {
    const cellYmd = addDaysYmd(start, i);
    const [year, month, day] = cellYmd.split('-').map(Number);
    const col = document.createElement('div');
    col.className = 'cal-week-col';
    col.dataset.date = cellYmd;
    if (cellYmd === today) col.classList.add('is-today');
    if (cellYmd === calendarSelectedYmd) col.classList.add('is-selected');
    const name = document.createElement('div');
    name.className = 'cal-week-name';
    name.textContent = new Date(year, month - 1, day).toLocaleDateString('en-US', { weekday: 'short' });
    const num = document.createElement('div');
    num.className = 'cal-week-num';
    num.textContent = String(day);
    col.append(name, num);
    const dayEvents = eventsOn(cellYmd);
    if (!dayEvents.length) {
      const empty = document.createElement('div');
      empty.className = 'cal-day-empty';
      empty.textContent = '—';
      col.appendChild(empty);
    } else {
      dayEvents.forEach((ev) => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'cal-week-event';
        applyItemColor(item, ev.color);
        const time = document.createElement('span');
        time.className = 'cal-week-time';
        time.textContent = formatEventTime(ev.time);
        const title = document.createElement('span');
        title.className = 'cal-week-title';
        title.textContent = ev.title;
        item.append(time, title);
        col.appendChild(item);
      });
    }
    col.addEventListener('click', () => {
      calendarSelectedYmd = cellYmd;
      calendarCursorYmd = cellYmd;
      renderCalendarFlyout();
      armFlyoutTimer('calendar');
    });
    week.appendChild(col);
  }
  host.appendChild(week);
}

function renderCalendarFlyout() {
  if (!calendarCursorYmd) calendarCursorYmd = todayYmd();
  if (!calendarSelectedYmd) calendarSelectedYmd = todayYmd();
  const heading = document.getElementById('calendar-heading');
  if (heading) heading.textContent = formatCalendarHeading(calendarCursorYmd, calendarView);
  const monthBtn = document.getElementById('btn-cal-month');
  const weekBtn = document.getElementById('btn-cal-week');
  if (monthBtn) monthBtn.setAttribute('aria-pressed', calendarView === 'monthly' ? 'true' : 'false');
  if (weekBtn) weekBtn.setAttribute('aria-pressed', calendarView === 'weekly' ? 'true' : 'false');
  if (calendarView === 'weekly') renderWeeklyCalendar(calendarCursorYmd);
  else renderMonthlyCalendar(calendarCursorYmd);
  renderCalendarDayList(calendarSelectedYmd);
}

function setCalendarView(view) {
  calendarView = view === 'weekly' ? 'weekly' : 'monthly';
  localStorage.setItem(CALENDAR_VIEW_KEY, calendarView);
  renderCalendarFlyout();
  armFlyoutTimer('calendar');
}

function shiftCalendar(step) {
  if (!calendarCursorYmd) calendarCursorYmd = todayYmd();
  calendarCursorYmd = calendarView === 'weekly'
    ? addDaysYmd(calendarCursorYmd, step * 7)
    : addMonthsYmd(calendarCursorYmd, step);
  calendarSelectedYmd = calendarCursorYmd;
  renderCalendarFlyout();
  armFlyoutTimer('calendar');
}

function goCalendarToday() {
  calendarCursorYmd = todayYmd();
  calendarSelectedYmd = calendarCursorYmd;
  renderCalendarFlyout();
  armFlyoutTimer('calendar');
}

function flyoutElement(name) {
  if (name === 'world') return document.getElementById('world-clock');
  if (name === 'weather') return document.getElementById('hourly-forecast');
  if (name === 'calendar') return document.getElementById('hub-calendar');
  if (name === 'radio') return document.getElementById('radio-flyout');
  return null;
}

function flyoutTrigger(name) {
  if (name === 'world') return document.getElementById('btn-clock');
  if (name === 'weather') return document.getElementById('weather-badge') || document.getElementById('rain-heads-up');
  if (name === 'calendar') return document.getElementById('btn-date');
  if (name === 'radio') return document.getElementById('btn-radio');
  return null;
}

function closeFlyout() {
  if (flyoutTimer) {
    clearTimeout(flyoutTimer);
    flyoutTimer = null;
  }
  ['world', 'weather', 'calendar', 'radio'].forEach((name) => {
    const el = flyoutElement(name);
    if (el) el.hidden = true;
    const btn = flyoutTrigger(name);
    if (btn) btn.setAttribute('aria-expanded', 'false');
  });
  const rainBtn = document.getElementById('rain-heads-up');
  if (rainBtn) rainBtn.setAttribute('aria-expanded', 'false');
  const weatherBtn = document.getElementById('weather-badge');
  if (weatherBtn) weatherBtn.setAttribute('aria-expanded', 'false');
  openFlyout = null;
}

function armFlyoutTimer(name) {
  if (flyoutTimer) clearTimeout(flyoutTimer);
  const ms = name === 'calendar' ? CALENDAR_DISMISS_MS : FLYOUT_DISMISS_MS;
  flyoutTimer = setTimeout(() => closeFlyout(), ms);
}

function openNamedFlyout(name) {
  closeHubMenus();
  if (typeof closeSettings === 'function') closeSettings();
  if (openFlyout && openFlyout !== name) closeFlyout();
  const el = flyoutElement(name);
  if (!el) return;
  openFlyout = name;
  el.hidden = false;
  const btn = flyoutTrigger(name);
  if (btn) btn.setAttribute('aria-expanded', 'true');
  if (name === 'world') renderWorldClock();
  if (name === 'weather') {
    renderHourlyForecast();
    if (!weatherData || !weatherData.hourly) fetchWeather(true);
    const rainBtn = document.getElementById('rain-heads-up');
    if (rainBtn) rainBtn.setAttribute('aria-expanded', 'true');
    const weatherBtn = document.getElementById('weather-badge');
    if (weatherBtn) weatherBtn.setAttribute('aria-expanded', 'true');
  }
  if (name === 'calendar') renderCalendarFlyout();
  if (name === 'radio') renderRadioFlyout();
  ['world', 'weather', 'calendar', 'radio'].forEach((other) => {
    if (other === name) return;
    const otherEl = flyoutElement(other);
    if (otherEl) otherEl.hidden = true;
    const otherBtn = flyoutTrigger(other);
    if (otherBtn) otherBtn.setAttribute('aria-expanded', 'false');
  });
  armFlyoutTimer(name);
}

function toggleFlyout(name) {
  if (openFlyout === name) {
    closeFlyout();
    return;
  }
  openNamedFlyout(name);
}

function initClockFlyouts() {
  const clockBtn = document.getElementById('btn-clock');
  if (clockBtn) {
    clockBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleFlyout('world');
    });
  }
  const dateBtn = document.getElementById('btn-date');
  if (dateBtn) {
    dateBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleFlyout('calendar');
    });
  }
  const weatherBtn = document.getElementById('weather-badge');
  if (weatherBtn) {
    weatherBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleFlyout('weather');
    });
  }
  const rainBtn = document.getElementById('rain-heads-up');
  if (rainBtn) {
    rainBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleFlyout('weather');
    });
  }
  const radioBtn = document.getElementById('btn-radio');
  if (radioBtn) {
    radioBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    radioBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleFlyout('radio');
    });
  }
  const closeBtn = document.getElementById('btn-cal-close');
  if (closeBtn) closeBtn.addEventListener('click', (e) => {
    e.preventDefault();
    closeFlyout();
  });
  const monthBtn = document.getElementById('btn-cal-month');
  if (monthBtn) monthBtn.addEventListener('click', () => setCalendarView('monthly'));
  const weekBtn = document.getElementById('btn-cal-week');
  if (weekBtn) weekBtn.addEventListener('click', () => setCalendarView('weekly'));
  const prevBtn = document.getElementById('btn-cal-prev');
  if (prevBtn) prevBtn.addEventListener('click', () => shiftCalendar(-1));
  const nextBtn = document.getElementById('btn-cal-next');
  if (nextBtn) nextBtn.addEventListener('click', () => shiftCalendar(1));
  const todayBtn = document.getElementById('btn-cal-today');
  if (todayBtn) todayBtn.addEventListener('click', () => goCalendarToday());
  document.addEventListener('pointerdown', (e) => {
    if (!openFlyout) return;
    if (e.target && e.target.closest && e.target.closest('#btn-clock, #btn-date, #weather-badge, #rain-heads-up, #btn-radio, .hub-flyout')) return;
    closeFlyout();
  }, true);
  let photoResizeTimer = null;
  window.addEventListener('resize', () => {
    if (photoResizeTimer) clearTimeout(photoResizeTimer);
    photoResizeTimer = setTimeout(() => setPhoto(photoIdx), 150);
  });
}


// --- INSTRUMENTAL RADIO ---
function radioEl() {
  return document.getElementById('hub-radio');
}

function currentRadioStation() {
  return RADIO_STATIONS.find((station) => station.id === radioStationId) || RADIO_STATIONS[0];
}

function persistRadioPrefs() {
  try {
    localStorage.setItem(RADIO_STATION_KEY, radioStationId);
    localStorage.setItem(RADIO_VOLUME_KEY, String(Math.round(radioVolume)));
    localStorage.setItem(RADIO_MUTED_KEY, radioMuted ? 'true' : 'false');
  } catch (err) { /* ignore */ }
}

function clampRadioVolume(value, fallback = RADIO_VOLUME_DEFAULT) {
  const raw = Math.round(Number(value));
  return Number.isFinite(raw) ? Math.min(100, Math.max(0, raw)) : fallback;
}

function radioOutputVolume() {
  if (radioMuted) return 0;
  return Math.min(1, Math.max(0, radioVolume / 100));
}

function applyRadioVolume() {
  const audio = radioEl();
  if (audio && radioPreduck == null) audio.volume = radioOutputVolume();
  const slider = document.getElementById('radio-volume');
  if (slider && slider.value !== String(Math.round(radioVolume))) slider.value = String(Math.round(radioVolume));
  if (slider) slider.classList.toggle('is-muted', radioMuted);
}

// Sets the tablet radio volume (0..100). Raising volume above 0 unmutes unless `muted` is given explicitly.
function setRadioVolume(value, options = {}) {
  radioVolume = clampRadioVolume(value, radioVolume);
  if (typeof options.muted === 'boolean') radioMuted = options.muted;
  else if (radioVolume > 0) radioMuted = false;
  persistRadioPrefs();
  applyRadioVolume();
  if (typeof schedulePublishTabletState === 'function') schedulePublishTabletState();
  return { radioVolume, radioMuted };
}

// Sets or toggles mute (pass a boolean to set, anything else to toggle).
function setRadioMuted(muted) {
  radioMuted = typeof muted === 'boolean' ? muted : !radioMuted;
  persistRadioPrefs();
  applyRadioVolume();
  if (typeof schedulePublishTabletState === 'function') schedulePublishTabletState();
  return { radioVolume, radioMuted };
}

function duckRadio() {
  const audio = radioEl();
  if (!audio || audio.paused) return;
  if (radioPreduck == null) radioPreduck = audio.volume;
  audio.volume = Math.min(audio.volume, 0.16);
}

function unduckRadio() {
  const audio = radioEl();
  if (audio && radioPreduck != null) audio.volume = radioOutputVolume();
  radioPreduck = null;
}

function setRadioStatus(status, detail) {
  radioStatus = status;
  const statusEl = document.getElementById('radio-status');
  const btn = document.getElementById('btn-radio');
  const playBtn = document.getElementById('btn-radio-play');
  const labels = {
    playing: 'Playing',
    buffering: 'Buffering…',
    paused: 'Paused',
    error: detail || 'Stream unavailable'
  };
  if (statusEl) {
    statusEl.textContent = labels[status] || status;
    statusEl.classList.toggle('is-playing', status === 'playing');
    statusEl.classList.toggle('is-buffering', status === 'buffering');
    statusEl.classList.toggle('is-error', status === 'error');
  }
  if (btn) {
    const live = status === 'playing' || status === 'buffering';
    btn.classList.toggle('is-playing', live);
    btn.setAttribute('aria-pressed', live ? 'true' : 'false');
  }
  if (playBtn) playBtn.textContent = (status === 'playing' || status === 'buffering') ? 'Pause' : 'Play';
  schedulePublishTabletState();
}

function clearRadioStall() {
  if (radioStallTimer) {
    clearTimeout(radioStallTimer);
    radioStallTimer = null;
  }
}

function radioFallbackOrError() {
  clearRadioStall();
  if (radioMode === 'bundle') {
    playNextCountryTrack();
    return;
  }
  const station = currentRadioStation();
  if (radioMode === 'stream' && !radioUsingBackup && station.backupUrl) {
    radioUsingBackup = true;
    setRadioStatus('buffering', 'Trying backup…');
    const statusEl = document.getElementById('radio-status');
    if (statusEl) statusEl.textContent = 'Trying backup…';
    startRadioSource(station.backupUrl);
    return;
  }
  setRadioStatus('error');
}

const SILENT_UNLOCK_WAV = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
let radioUnlocked = false;
let radioNeedsTap = false;
let pendingRadioResume = null;
let wallUnlockBound = false;

function shouldPlayLocalMedia() {
  return !isRemoteView() && isWallReceiver();
}

function silenceLocalMedia() {
  const radio = typeof radioEl === 'function' ? radioEl() : document.getElementById('hub-radio');
  if (radio) {
    try { radio.pause(); } catch (err) { /* ignore */ }
  }
  const chef = typeof chefAudioEl === 'function' ? chefAudioEl() : document.getElementById('chef-audio');
  if (chef) {
    try { chef.pause(); } catch (err) { /* ignore */ }
  }
  const video = document.getElementById('daily-video');
  if (video) {
    try { video.pause(); } catch (err) { /* ignore */ }
  }
}

function isAutoplayBlocked(err) {
  const name = err && err.name;
  const msg = String((err && err.message) || err || '');
  return name === 'NotAllowedError' || /NotAllowedError|user didn't interact|user gesture required|play\(\) request was interrupted/i.test(msg) && /NotAllowed|gesture|interact/i.test(msg);
}

function setRadioTapPromptVisible(on) {
  const el = document.getElementById('radio-tap-prompt');
  if (el) el.hidden = !on;
}

function markRadioNeedsTap(resume) {
  radioNeedsTap = true;
  if (resume) pendingRadioResume = resume;
  setRadioTapPromptVisible(true);
  if (typeof schedulePublishTabletState === 'function') schedulePublishTabletState();
  if (typeof publishTabletState === 'function') publishTabletState(true);
}

function clearRadioNeedsTap() {
  const had = radioNeedsTap;
  radioNeedsTap = false;
  pendingRadioResume = null;
  setRadioTapPromptVisible(false);
  if (had && typeof schedulePublishTabletState === 'function') {
    schedulePublishTabletState();
    if (typeof publishTabletState === 'function') publishTabletState(true);
  }
}

function resumePendingRadio() {
  const pending = pendingRadioResume;
  clearRadioNeedsTap();
  if (!shouldPlayLocalMedia()) return;
  if (pending && pending.action === 'stop') {
    stopRadio();
    return;
  }
  if (pending && pending.station) {
    if (pending.station !== radioStationId) selectRadioStation(pending.station);
    else playRadio();
    return;
  }
  playRadio();
}

function watchRadioPlay(playPromise, onOtherError) {
  if (!playPromise || typeof playPromise.then !== 'function') return;
  playPromise.then(() => {
    radioSwitching = false;
    radioUnlocked = true;
    if (radioNeedsTap) clearRadioNeedsTap();
  }).catch((err) => {
    radioSwitching = false;
    if (isAutoplayBlocked(err)) {
      markRadioNeedsTap({ station: radioStationId, mode: radioMode });
      return;
    }
    if (typeof onOtherError === 'function') onOtherError(err);
  });
}

async function unlockRadioAudio() {
  if (!isWallReceiver()) return false;
  const audio = radioEl();
  if (!audio) return false;
  const resumeNeeded = radioNeedsTap;
  if (!audio.paused && (radioStatus === 'playing' || radioStatus === 'buffering')) {
    radioUnlocked = true;
    if (resumeNeeded) resumePendingRadio();
    return true;
  }
  if (!radioUnlocked) {
    const prevMuted = audio.muted;
    const hadRealSrc = Boolean(audio.src) && !String(audio.src).startsWith('data:');
    try {
      if (!hadRealSrc) audio.src = SILENT_UNLOCK_WAV;
      audio.muted = true;
      const play = audio.play();
      if (play && typeof play.then === 'function') await play;
      if (!hadRealSrc || String(audio.src).startsWith('data:')) {
        try { audio.pause(); } catch (err) { /* ignore */ }
        if (!hadRealSrc) {
          try { audio.removeAttribute('src'); audio.load(); } catch (err) { /* ignore */ }
        }
      }
      audio.muted = false;
      radioUnlocked = true;
    } catch (err) {
      try { audio.pause(); } catch (pauseErr) { /* ignore */ }
      audio.muted = prevMuted;
    }
  }
  if (resumeNeeded) resumePendingRadio();
  return radioUnlocked;
}

function bindWallAudioUnlock() {
  if (wallUnlockBound) return;
  wallUnlockBound = true;
  const onGesture = () => {
    if (!isWallReceiver()) return;
    unlockRadioAudio();
  };
  ['pointerdown', 'touchstart', 'click'].forEach((type) => {
    document.addEventListener(type, onGesture, { capture: true, passive: true });
  });
}

function startRadioSource(url) {
  if (!shouldPlayLocalMedia()) return;
  const audio = radioEl();
  if (!audio || !url) return;
  radioSwitching = true;
  clearRadioStall();
  try { audio.pause(); } catch (err) { /* ignore */ }
  audio.src = url;
  audio.volume = radioOutputVolume();
  const play = audio.play();
  setRadioStatus('buffering');
  clearRadioStall();
  radioStallTimer = setTimeout(() => radioFallbackOrError(), 8000);
  if (play && typeof play.then === 'function') {
    watchRadioPlay(play, () => {
      if (radioMode === 'stream') radioFallbackOrError();
      else setRadioStatus('error', 'Unable to play');
    });
  } else {
    radioSwitching = false;
  }
  renderRadioFlyout();
}

function currentCountryTrack() {
  if (!COUNTRY_TRACKS.length) return null;
  if (!countryOrder.length) shuffleCountryTracks();
  const id = countryOrder[countryCursor] || countryOrder[0];
  return COUNTRY_TRACKS.find((track) => track.id === id) || COUNTRY_TRACKS[0];
}

function shuffleCountryTracks(avoidId) {
  const ids = COUNTRY_TRACKS.map((track) => track.id);
  for (let i = ids.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = ids[i];
    ids[i] = ids[j];
    ids[j] = tmp;
  }
  if (avoidId && ids.length > 1 && ids[0] === avoidId) {
    const swap = ids.findIndex((id) => id !== avoidId);
    if (swap > 0) {
      const tmp = ids[0];
      ids[0] = ids[swap];
      ids[swap] = tmp;
    }
  }
  countryOrder = ids;
  countryCursor = 0;
}

function playNextCountryTrack() {
  if (!COUNTRY_TRACKS.length) return;
  const last = currentCountryTrack();
  countryCursor += 1;
  if (countryCursor >= countryOrder.length) shuffleCountryTracks(last && last.id);
  const track = currentCountryTrack();
  if (track) {
    startRadioSource(track.url);
    renderRadioFlyout();
  }
}

function warmCountryCache() {
  COUNTRY_TRACKS.forEach((track) => {
    fetch(track.url, { cache: 'force-cache' }).catch(() => {});
  });
}

function playRadio() {
  if (!shouldPlayLocalMedia()) return;
  const audio = radioEl();
  if (!audio) return;
  if (radioMode === 'bundle') {
    if (!countryOrder.length) shuffleCountryTracks();
    const track = currentCountryTrack();
    if (!track) {
      setRadioStatus('error', 'Country tracks missing');
      return;
    }
    warmCountryCache();
    const src = audio.currentSrc || audio.src || '';
    const url = track.url;
    if (src && !audio.error && (src === url || src.endsWith(url.replace(/^\.\//, '')) || src.includes('assets/audio/country/') && src.includes(url.split('/').pop()))) {
      audio.volume = radioOutputVolume();
      watchRadioPlay(audio.play().then(() => setRadioStatus('playing')), () => setRadioStatus('error', 'Unable to play'));
      return;
    }
    startRadioSource(url);
    renderRadioFlyout();
    return;
  }
  if (radioMode === 'local') {
    if (!localAudioTracks.length) {
      setRadioStatus('error', 'No local tracks');
      return;
    }
    const track = currentLocalAudio();
    if (!track) return;
    if (audio.src === track.url && !audio.error) {
      audio.volume = radioOutputVolume();
      watchRadioPlay(audio.play().then(() => setRadioStatus('playing')), () => setRadioStatus('error', 'Unable to play'));
      return;
    }
    startRadioSource(track.url);
    return;
  }
  const station = currentRadioStation();
  const url = radioUsingBackup ? station.backupUrl : station.url;
  const src = audio.currentSrc || audio.src || '';
  if (src && !audio.error && (src === url || src.endsWith(url) || src.includes(url))) {
    audio.volume = radioOutputVolume();
    watchRadioPlay(audio.play().then(() => setRadioStatus('playing')), () => radioFallbackOrError());
    return;
  }
  startRadioSource(url);
}

function pauseRadio() {
  const audio = radioEl();
  clearRadioStall();
  if (audio) {
    try { audio.pause(); } catch (err) { /* ignore */ }
  }
  setRadioStatus('paused');
}

function stopRadio() {
  unduckRadio();
  pauseRadio();
}

function toggleRadioPlayback() {
  const audio = radioEl();
  if (audio && !audio.paused && radioStatus !== 'paused') pauseRadio();
  else playRadio();
}

function selectRadioStation(id) {
  const station = RADIO_STATIONS.find((item) => item.id === id);
  if (!station) return;
  radioStationId = station.id;
  radioUsingBackup = false;
  radioMode = station.mode === 'bundle' ? 'bundle' : 'stream';
  if (radioMode === 'bundle' && !countryOrder.length) shuffleCountryTracks();
  persistRadioPrefs();
  playRadio();
  renderRadioFlyout();
}

function currentLocalAudio() {
  if (!localAudioTracks.length) return null;
  if (!localAudioOrder.length) shuffleLocalAudio();
  const id = localAudioOrder[localAudioCursor] || localAudioOrder[0];
  return localAudioTracks.find((track) => track.id === id) || localAudioTracks[0];
}

function shuffleLocalAudio(avoidId) {
  const ids = localAudioTracks.map((track) => track.id);
  for (let i = ids.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = ids[i];
    ids[i] = ids[j];
    ids[j] = tmp;
  }
  if (avoidId && ids.length > 1 && ids[0] === avoidId) {
    const swap = ids.findIndex((id) => id !== avoidId);
    if (swap > 0) {
      const tmp = ids[0];
      ids[0] = ids[swap];
      ids[swap] = tmp;
    }
  }
  localAudioOrder = ids;
  localAudioCursor = 0;
}

function playNextLocalAudio() {
  if (!localAudioTracks.length) return;
  const last = currentLocalAudio();
  localAudioCursor += 1;
  if (localAudioCursor >= localAudioOrder.length) shuffleLocalAudio(last && last.id);
  const track = currentLocalAudio();
  if (track) startRadioSource(track.url);
}

function revokeLocalAudioUrls() {
  (localAudioTracks || []).forEach((track) => {
    if (track && track.url && String(track.url).startsWith('blob:')) {
      try { URL.revokeObjectURL(track.url); } catch (err) { /* ignore */ }
    }
  });
}

function openLocalAudioDb() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(LOCAL_AUDIO_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(LOCAL_AUDIO_STORE)) {
        db.createObjectStore(LOCAL_AUDIO_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

async function loadLocalAudio() {
  revokeLocalAudioUrls();
  localAudioTracks = [];
  try {
    const db = await openLocalAudioDb();
    const tx = db.transaction(LOCAL_AUDIO_STORE, 'readonly');
    const rows = await idbRequest(tx.objectStore(LOCAL_AUDIO_STORE).getAll());
    db.close();
    const records = (rows || []).slice().sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0));
    localAudioTracks = records.map((row) => {
      if (!row || !row.blob) return null;
      return {
        id: row.id,
        url: URL.createObjectURL(row.blob),
        name: String(row.name || 'Track').trim() || 'Track'
      };
    }).filter(Boolean);
  } catch (err) {
    localAudioTracks = [];
  }
  return localAudioTracks;
}

async function addLocalAudio(files) {
  const list = [...(files || [])].filter((file) => file && file.size > 0 && (
    (file.type && file.type.startsWith('audio/')) || /\.(mp3|m4a|aac|wav|ogg)$/i.test(file.name || '')
  ));
  if (!list.length) return 0;
  const db = await openLocalAudioDb();
  const tx = db.transaction(LOCAL_AUDIO_STORE, 'readwrite');
  const store = tx.objectStore(LOCAL_AUDIO_STORE);
  const now = Date.now();
  list.forEach((file, i) => {
    store.put({
      id: `audio-${now}-${i}-${Math.random().toString(36).slice(2, 8)}`,
      blob: file,
      name: file.name || 'Track',
      type: file.type || 'audio/mpeg',
      addedAt: now + i
    });
  });
  await waitForIdbTx(tx);
  db.close();
  await loadLocalAudio();
  radioMode = 'local';
  shuffleLocalAudio();
  playRadio();
  renderRadioFlyout();
  return list.length;
}

async function clearLocalAudio() {
  try {
    const db = await openLocalAudioDb();
    const tx = db.transaction(LOCAL_AUDIO_STORE, 'readwrite');
    tx.objectStore(LOCAL_AUDIO_STORE).clear();
    await waitForIdbTx(tx);
    db.close();
  } catch (err) {
    // Keep going so in-memory tracks still drop.
  }
  if (radioMode === 'local') pauseRadio();
  revokeLocalAudioUrls();
  localAudioTracks = [];
  localAudioOrder = [];
  localAudioCursor = 0;
  radioMode = 'stream';
  renderRadioFlyout();
}

function renderRadioFlyout() {
  const nameEl = document.getElementById('radio-station-name');
  const list = document.getElementById('radio-station-list');
  const clearBtn = document.getElementById('btn-radio-clear-local');
  const meta = document.getElementById('radio-local-meta');
  const slider = document.getElementById('radio-volume');
  const station = currentRadioStation();
  if (nameEl) {
    if (radioMode === 'local') {
      const track = currentLocalAudio();
      nameEl.textContent = track ? track.name : 'Local MP3s';
    } else if (radioMode === 'bundle') {
      const track = currentCountryTrack();
      nameEl.textContent = track ? `US Country · ${track.title}` : 'US Country';
    } else {
      nameEl.textContent = radioUsingBackup
        ? `${station.label} · ${station.backupName || 'Backup'}`
        : station.label;
    }
  }
  if (slider && slider.value !== String(Math.round(radioVolume))) slider.value = String(Math.round(radioVolume));
  if (slider) slider.classList.toggle('is-muted', radioMuted);
  if (list && !list.childElementCount) {
    RADIO_STATIONS.forEach((item) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'radio-station-btn';
      btn.dataset.id = item.id;
      const label = document.createElement('span');
      label.className = 'radio-station-label';
      label.textContent = item.label;
      const sub = document.createElement('span');
      sub.className = 'radio-station-meta';
      sub.textContent = item.name;
      btn.append(label, sub);
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        selectRadioStation(item.id);
        armFlyoutTimer('radio');
      });
      li.appendChild(btn);
      list.appendChild(li);
    });
  }
  if (list) {
    list.querySelectorAll('.radio-station-btn').forEach((btn) => {
      btn.classList.toggle('is-active', radioMode !== 'local' && btn.dataset.id === radioStationId);
    });
  }
  if (clearBtn) clearBtn.hidden = !localAudioTracks.length;
  if (meta) {
    meta.textContent = localAudioTracks.length
      ? `${localAudioTracks.length} local track${localAudioTracks.length === 1 ? '' : 's'} · shuffled`
      : '';
  }
  setRadioStatus(radioStatus);
}

function initRadio() {
  const audio = radioEl();
  if (audio) {
    audio.volume = radioOutputVolume();
    audio.addEventListener('playing', () => {
      clearRadioStall();
      radioSwitching = false;
      setRadioStatus('playing');
    });
    audio.addEventListener('waiting', () => {
      if (radioSwitching || audio.paused) return;
      setRadioStatus('buffering');
      clearRadioStall();
      radioStallTimer = setTimeout(() => radioFallbackOrError(), 8000);
    });
    audio.addEventListener('pause', () => {
      if (radioSwitching) return;
      if (audio.ended) return;
      setRadioStatus('paused');
    });
    audio.addEventListener('error', () => {
      if (radioSwitching) return;
      radioFallbackOrError();
    });
    audio.addEventListener('ended', () => {
      if (radioStatus === 'paused') return;
      if (radioMode === 'local') playNextLocalAudio();
      else if (radioMode === 'bundle') playNextCountryTrack();
    });
  }
  const playBtn = document.getElementById('btn-radio-play');
  if (playBtn) {
    playBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleRadioPlayback();
      armFlyoutTimer('radio');
    });
  }
  const slider = document.getElementById('radio-volume');
  if (slider) {
    slider.value = String(Math.round(radioVolume));
    slider.addEventListener('input', (e) => {
      setRadioVolume(e.target.value);
      armFlyoutTimer('radio');
    });
  }
  const addBtn = document.getElementById('btn-radio-add-local');
  if (addBtn) {
    addBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const input = document.getElementById('local-audio-input');
      if (input) {
        input.value = '';
        input.click();
      }
      armFlyoutTimer('radio');
    });
  }
  const clearBtn = document.getElementById('btn-radio-clear-local');
  if (clearBtn) {
    clearBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (confirm('Clear all local radio tracks from this tablet?')) clearLocalAudio();
      armFlyoutTimer('radio');
    });
  }
  const input = document.getElementById('local-audio-input');
  if (input && input.dataset.bound !== '1') {
    input.dataset.bound = '1';
    input.addEventListener('change', async () => {
      const files = input.files;
      if (!files || !files.length) return;
      try { await addLocalAudio(files); } catch (err) { /* ignore */ }
      input.value = '';
    });
  }
  const valid = RADIO_STATIONS.some((station) => station.id === radioStationId);
  if (!valid) radioStationId = 'elevator';
  const selected = currentRadioStation();
  if (selected && selected.mode === 'bundle' && radioMode !== 'local') radioMode = 'bundle';
  renderRadioFlyout();
  loadLocalAudio().then(() => renderRadioFlyout()).catch(() => {});
}

// --- COUNTDOWNS ---
function daysUntil(dateStr) {
  const start = ymdValue(todayYmd());
  const value = ymdValue(dateStr);
  if (Number.isNaN(start) || Number.isNaN(value)) return null;
  return Math.round((value - start) / 86400000);
}

function renderCountdowns() {
  const host = document.getElementById('countdown-list');
  if (!host) return;
  host.innerHTML = '';
  const items = (countdowns || []).slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
  if (!items.length) {
    const empty = document.createElement('div');
    empty.className = 'countdown-empty';
    empty.textContent = 'No milestones yet';
    host.appendChild(empty);
    return;
  }
  items.forEach((item) => {
    const days = daysUntil(item.date);
    const row = document.createElement('div');
    row.className = 'countdown-item';
    applyItemColor(row, item.color);
    const title = document.createElement('div');
    title.className = 'countdown-title';
    title.textContent = item.title;
    const due = document.createElement('div');
    due.className = 'countdown-days';
    if (days === null) {
      due.textContent = item.date;
    } else if (days === 0) {
      due.textContent = 'Today';
    } else if (days === 1) {
      due.innerHTML = '1<span class="countdown-unit">day</span>';
    } else if (days < 0) {
      due.innerHTML = 'Passed<span class="countdown-unit">milestone</span>';
    } else {
      due.innerHTML = `${days}<span class="countdown-unit">days</span>`;
    }
    row.append(title, due);
    host.appendChild(row);
  });
}

// --- TODAY'S MENU ---
function getTodaysMenuItems() {
  return flattenMealDishes(getTodaysMeals());
}

function isMenuPlaceholder(items) {
  if (!items.length) return true;
  return items.length === 1 && items[0].trim().toLowerCase() === MENU_PLACEHOLDER.toLowerCase();
}

function menuDisplayState() {
  const items = getTodaysMenuItems();
  const placeholder = isMenuPlaceholder(items);
  const meals = getTodaysMeals();
  const lines = [];
  if (!placeholder) {
    MEAL_SLOTS.forEach((slot) => {
      const dishes = meals[slot] || [];
      if (!dishes.length) return;
      lines.push({ text: MEAL_LABELS[slot], role: 'heading', slot });
      dishes.forEach((dish) => lines.push({ text: dish, role: 'dish', slot }));
    });
  }
  return {
    items,
    placeholder,
    meals,
    lines: placeholder ? MENU_PLACEHOLDER_LINES.map((text) => ({ text, role: 'placeholder' })) : lines
  };
}

function currentMenuLanguage() {
  const { items, placeholder } = menuDisplayState();
  if (placeholder) return 'en-US';
  return detectMenuLanguage(items.join(' '));
}

function chalkLineText(line) {
  if (line && typeof line === 'object') return String(line.text || '');
  return String(line || '');
}

function fillChalkHost(host, lines, mode) {
  if (!host) return;
  host.classList.remove('is-scribbling');
  host.innerHTML = '';
  if (mode === 'scribble') {
    scribbleChalkLines(host, lines);
    return;
  }
  (lines || []).forEach((line) => {
    const row = document.createElement('span');
    const meta = line && typeof line === 'object' ? line : { text: line };
    row.className = 'chalk-line';
    if (meta.role === 'heading') row.classList.add('is-heading');
    if (meta.slot) row.dataset.slot = meta.slot;
    if (meta.slot && meta.slot === highlightedMeal) row.classList.add('is-highlight');
    row.textContent = chalkLineText(meta);
    host.appendChild(row);
  });
}

function renderBistroMenu(mode = 'fade') {
  const host = document.getElementById('bistro-menu-text');
  const title = document.getElementById('bistro-title');
  if (!host && !title) return;
  const { placeholder, lines } = menuDisplayState();
  const lang = currentMenuLanguage();
  if (title) title.textContent = MENU_LANG_TITLE[lang] || MENU_LANG_TITLE['en-US'];
  if (!host) return;
  host.classList.toggle('is-placeholder', placeholder);
  fillChalkHost(host, lines, mode);
}

function renderMenu(mode = 'fade') {
  const host = document.getElementById('menu-text');
  const { placeholder, lines } = menuDisplayState();
  if (host) {
    host.classList.toggle('is-placeholder', placeholder);
    const count = placeholder ? 1 : lines.length;
    const size = count <= 1 ? '1.2em' : count === 2 ? '1.05em' : count === 3 ? '0.92em' : '0.8em';
    host.style.fontSize = `clamp(0.62rem, 2.1vw, ${size.replace('em', 'rem')})`;
    fillChalkHost(host, lines, mode);
    if (mode !== 'scribble') restartChalkAnim();
  }
  renderBistroMenu(isMenuView ? mode : 'fade');
}

function scribbleChalkLines(host, lines) {
  let delay = 0.08;
  (lines || []).forEach((line) => {
    const meta = line && typeof line === 'object' ? line : { text: line };
    const row = document.createElement('span');
    row.className = 'chalk-line';
    if (meta.role === 'heading') row.classList.add('is-heading');
    if (meta.slot) row.dataset.slot = meta.slot;
    if (meta.slot && meta.slot === highlightedMeal) row.classList.add('is-highlight');
    const chars = Array.from(chalkLineText(meta));
    chars.forEach((ch) => {
      const span = document.createElement('span');
      span.className = 'chalk-char';
      span.textContent = ch;
      span.style.animationDelay = `${delay.toFixed(3)}s`;
      delay += ch === ' ' ? 0.03 : 0.055;
      row.appendChild(span);
    });
    host.appendChild(row);
    delay += 0.22;
  });
  host.classList.add('is-scribbling');
}

const MENU_LANG_INTRO = {
  'pt-BR': 'Cardápio de hoje:',
  'en-US': "Today's menu:",
  'es-ES': 'Menú de hoy:'
};

const MENU_LANG_TITLE = {
  'pt-BR': 'Cardápio de Hoje',
  'en-US': "Today's Menu",
  'es-ES': 'Menú de Hoy'
};

const MENU_LANG_WORDS = {
  'pt-BR': ['hoje', 'cardápio', 'cardapio', 'feijoada', 'farofa', 'feijão', 'feijao', 'frango', 'peixe', 'almoço', 'almoco', 'jantar', 'sobremesa', 'mandioca', 'aipim', 'linguiça', 'linguica', 'churrasco', 'moqueca', 'tutu', 'couve', 'laranja', 'pão', 'pao', 'queijo', 'arroz', 'salada', 'sopa', 'carne', 'feito', 'grelhado', 'grelhada', 'assado', 'cozido', 'legumes', 'banana', 'aipim', 'vai', 'picanha', 'alho', 'tropeiro', 'rúcula', 'rucula', 'mousse', 'maracujá', 'maracuja', 'fresca'],
  'en-US': ['today', 'menu', 'chicken', 'beef', 'pork', 'fish', 'rice', 'beans', 'salad', 'soup', 'dessert', 'bread', 'cheese', 'dinner', 'lunch', 'breakfast', 'grilled', 'roasted', 'steak', 'pasta', 'sauce', 'potato', 'potatoes', 'vegetables', 'tomato', 'tomatoes', 'with'],
  'es-ES': ['hoy', 'menú', 'menu', 'pollo', 'pescado', 'ensalada', 'sopa', 'postre', 'pan', 'queso', 'almuerzo', 'cena', 'empanada', 'paella', 'tortilla', 'arroz', 'carne', 'asado', 'sopa']
};

const MENU_LANG_LIGHT = {
  'pt-BR': ['e', 'de', 'da', 'do', 'com', 'para', 'um', 'uma', 'ao', 'na', 'no', 'os', 'as', 'dos', 'das'],
  'en-US': ['and', 'the', 'of', 'with', 'a', 'an', 'for'],
  'es-ES': ['y', 'de', 'del', 'con', 'para', 'un', 'una', 'el', 'la', 'los', 'las']
};

function detectMenuLanguage(text) {
  const raw = String(text || '');
  const lower = raw.toLowerCase();
  const scores = { 'pt-BR': 0, 'en-US': 0, 'es-ES': 0 };
  const ptChars = (raw.match(/[ãõçÃÕÇ]/g) || []).length;
  const esChars = (raw.match(/[ñ¿¡Ñ]/g) || []).length;
  const sharedAccents = (raw.match(/[áàâéêíóôúüÁÀÂÉÊÍÓÔÚÜ]/g) || []).length;
  scores['pt-BR'] += ptChars * 4;
  scores['es-ES'] += esChars * 4;
  if (ptChars && !esChars) scores['pt-BR'] += 2;
  if (sharedAccents && !esChars) scores['pt-BR'] += Math.min(3, sharedAccents);
  const words = lower.split(/[^\p{L}]+/u).filter(Boolean);
  words.forEach((word) => {
    Object.keys(MENU_LANG_WORDS).forEach((lang) => {
      if (MENU_LANG_WORDS[lang].includes(word)) scores[lang] += 3;
      else if (MENU_LANG_LIGHT[lang].includes(word)) scores[lang] += 0.5;
    });
  });
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  if (ranked[0][1] <= 0) return 'en-US';
  if (ranked[0][1] < 2 && ranked[0][0] !== 'en-US') return 'en-US';
  return ranked[0][0];
}

function menuSpeechText() {
  const items = getTodaysMenuItems();
  if (isMenuPlaceholder(items)) return '';
  return items.join('\n');
}

function pickSpeechVoice(lang) {
  if (!window.speechSynthesis || typeof speechSynthesis.getVoices !== 'function') return null;
  const voices = speechSynthesis.getVoices() || [];
  if (!voices.length) return null;
  const wanted = String(lang || 'en-US').toLowerCase().replace('_', '-');
  const exact = voices.find((v) => (v.lang || '').toLowerCase().replace('_', '-') === wanted);
  if (exact) return exact;
  const prefix = wanted.slice(0, 2);
  const regional = voices.find((v) => (v.lang || '').toLowerCase().replace('_', '-').startsWith(prefix));
  return regional || null;
}

const ITALIAN_MALE_VOICE_HINTS = [
  'it-it-x-itc', 'it-it-x-itd', 'itc-local', 'itd-local',
  'diego', 'luca', 'cosimo', 'giorgio', 'gianni', 'male', 'maschile',
  'giuseppe', 'benigno', 'calimero', 'google italiano'
];
const ITALIAN_FEMALE_VOICE_HINTS = [
  'it-it-x-ita', 'it-it-x-itb', 'alice', 'federica', 'paola', 'elsa', 'female', 'femminile'
];

function isItalianVoice(voice) {
  const lang = String((voice && voice.lang) || '').toLowerCase().replace('_', '-');
  return lang === 'it' || lang === 'it-it' || lang.startsWith('it-');
}

function voiceSearchBlob(voice) {
  return `${(voice && voice.name) || ''} ${(voice && voice.voiceURI) || ''} ${(voice && voice.lang) || ''}`.toLowerCase();
}

function scoreItalianVoice(voice) {
  if (!voice || !isItalianVoice(voice)) return -1000;
  const blob = voiceSearchBlob(voice);
  let score = 10;
  ITALIAN_MALE_VOICE_HINTS.forEach((hint) => { if (blob.includes(hint)) score += 50; });
  ITALIAN_FEMALE_VOICE_HINTS.forEach((hint) => { if (blob.includes(hint)) score -= 80; });
  if (voice.localService) score += 20;
  else score -= 4;
  if (/neural|natural/.test(blob)) score += 8;
  const lang = String(voice.lang || '').toLowerCase().replace('_', '-');
  if (lang === 'it-it') score += 4;
  return score;
}

function listItalianVoices(voices) {
  const source = Array.isArray(voices)
    ? voices
    : ((window.speechSynthesis && typeof speechSynthesis.getVoices === 'function') ? (speechSynthesis.getVoices() || []) : []);
  return source.filter(isItalianVoice).slice().sort((a, b) => scoreItalianVoice(b) - scoreItalianVoice(a));
}

function pickItalianVoice(voices) {
  const ranked = listItalianVoices(voices);
  return ranked[0] || null;
}

function resolveChefVoice(voices) {
  const settings = getChefVoiceSettings();
  const list = Array.isArray(voices)
    ? voices
    : ((window.speechSynthesis && typeof speechSynthesis.getVoices === 'function') ? (speechSynthesis.getVoices() || []) : []);
  if (settings.voiceId && settings.voiceId !== 'auto') {
    const chosen = list.find((voice) => (voice.voiceURI || voice.name) === settings.voiceId);
    if (chosen) return chosen;
  }
  return pickItalianVoice(list) || pickSpeechVoice('it-IT');
}

function nearestChefPreset(value, presets, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  let best = fallback;
  let delta = Infinity;
  presets.forEach((preset) => {
    const d = Math.abs(preset - num);
    if (d < delta) {
      best = preset;
      delta = d;
    }
  });
  return delta <= 0.02 ? best : fallback;
}

function getChefVoiceSettings() {
  let voiceId = 'auto';
  try { voiceId = localStorage.getItem(CHEF_VOICE_KEY) || 'auto'; } catch (err) { voiceId = 'auto'; }
  let pitch = CHEF_PITCH_DEFAULT;
  let rate = CHEF_RATE_DEFAULT;
  try { pitch = nearestChefPreset(localStorage.getItem(CHEF_PITCH_KEY), CHEF_PITCH_PRESETS, CHEF_PITCH_DEFAULT); } catch (err) {}
  try { rate = nearestChefPreset(localStorage.getItem(CHEF_RATE_KEY), CHEF_RATE_PRESETS, CHEF_RATE_DEFAULT); } catch (err) {}
  return { voiceId, pitch, rate };
}

function saveChefVoiceSettings(partial) {
  const next = { ...getChefVoiceSettings(), ...(partial || {}) };
  try {
    localStorage.setItem(CHEF_VOICE_KEY, next.voiceId || 'auto');
    localStorage.setItem(CHEF_PITCH_KEY, String(next.pitch));
    localStorage.setItem(CHEF_RATE_KEY, String(next.rate));
  } catch (err) { /* ignore quota */ }
  renderChefVoiceSettings();
  return getChefVoiceSettings();
}

function cleanMenuSpeechItem(line) {
  return String(line || '')
    .replace(/^[•●▪◦*\-–—]+\s*/g, '')
    .replace(/[()[\]{}]/g, ' ')
    .replace(/[/\\]+/g, ', ')
    .replace(/:/g, ',')
    .replace(/[•●▪*]/g, ' ')
    .replace(/\s+,/g, ',')
    .replace(/,\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^,|,$/g, '')
    .trim();
}

function menuAnnouncementText(items, placeholder) {
  if (placeholder) return 'Ecco qua, il menù di oggi. Ancora non è stato definito. Buon appetito!';
  const dishes = (items || []).map(cleanMenuSpeechItem).filter(Boolean);
  if (!dishes.length) return 'Ecco qua, il menù di oggi. Ancora non è stato definito. Buon appetito!';
  return `Ecco qua, il menù di oggi. ${dishes.join(', ')}. Buon appetito!`;
}

function stopMenuSpeech() {
  try {
    if (window.speechSynthesis) speechSynthesis.cancel();
  } catch (err) {
    // Speech can be unavailable or already cancelled.
  }
  stopChefAudio({ resume: true });
}

function speakChefUtterance(text, options = {}) {
  const settings = getChefVoiceSettings();
  const lang = 'it-IT';
  const pitch = settings.pitch;
  const rate = settings.rate;
  if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
    return { lang, pitch, rate, spoken: false, text, voiceName: null, voiceId: settings.voiceId };
  }
  try {
    stopMenuSpeech();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang;
    utter.pitch = pitch;
    utter.rate = rate;
    const assignVoice = () => {
      const voice = resolveChefVoice() || pickSpeechVoice(options.fallbackLang || 'it-IT');
      if (voice) utter.voice = voice;
    };
    assignVoice();
    const resumeAfter = () => { if (options.hold !== false) holdSlideCycle(5000); };
    const finish = () => { unduckRadio(); resumeAfter(); };
    utter.onend = finish;
    utter.onerror = finish;
    if (options.duck !== false) duckRadio();
    const speak = () => {
      try { speechSynthesis.speak(utter); } catch (err) { unduckRadio(); }
    };
    if (!(speechSynthesis.getVoices() || []).length) {
      const once = () => { speechSynthesis.removeEventListener('voiceschanged', once); assignVoice(); speak(); };
      speechSynthesis.addEventListener('voiceschanged', once);
      setTimeout(speak, 250);
    } else {
      speak();
    }
    const voice = utter.voice || resolveChefVoice();
    return {
      lang: utter.lang,
      pitch: utter.pitch,
      rate: utter.rate,
      spoken: true,
      text,
      voiceName: voice ? (voice.name || '') : null,
      voiceURI: voice ? (voice.voiceURI || '') : null,
      voiceId: settings.voiceId
    };
  } catch (err) {
    return { lang, pitch, rate, spoken: false, text, voiceName: null, voiceId: settings.voiceId };
  }
}

function announceMenuSpeech() {
  if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
    const settings = getChefVoiceSettings();
    return { lang: 'it-IT', pitch: settings.pitch, rate: settings.rate, spoken: false };
  }
  const items = getTodaysMenuItems();
  const placeholder = isMenuPlaceholder(items);
  const detected = placeholder ? 'en-US' : detectMenuLanguage(items.join(' '));
  const text = menuAnnouncementText(items, placeholder);
  return speakChefUtterance(text, { fallbackLang: detected });
}

function testChefVoice() {
  return speakChefUtterance('Ecco qua, il menù di oggi. Risotto ai funghi, insalata mista. Buon appetito!');
}

function showMenuSlideAndHold(ms) {
  const slides = [...document.querySelectorAll('.insight-slide')];
  const index = slides.findIndex((slide) => slide.dataset.slide === 'menu');
  if (index >= 0) showSlide(index);
  holdSlideCycle(ms || 22000);
}

function playChefAnnouncement() {
  if (!shouldPlayLocalMedia()) return null;
  highlightedMeal = null;
  renderMenu('scribble');
  return playChefClip('menu-ready', { toast: 'Il menù di oggi è pronto!' });
}

let chefLoopBound = false;

function startChefLoop() {
  const video = document.getElementById('chef-loop');
  const figure = document.getElementById('menu-chef-figure');
  if (!video || !figure) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const markFallback = () => {
    figure.classList.add('is-fallback');
    figure.classList.remove('has-video');
    try { video.pause(); } catch (err) { /* ignore */ }
  };
  const markVideo = () => {
    figure.classList.add('has-video');
    figure.classList.remove('is-fallback');
  };
  if (!chefLoopBound) {
    chefLoopBound = true;
    video.addEventListener('loadeddata', () => {
      if (video.readyState >= 2 && video.videoWidth > 0) markVideo();
    });
    video.addEventListener('playing', markVideo);
    video.addEventListener('error', markFallback);
  }
  if (reduced) {
    figure.classList.add('is-still');
    markFallback();
    return;
  }
  figure.classList.remove('is-still');
  const tryPlay = () => {
    const play = video.play();
    if (play && typeof play.then === 'function') play.then(markVideo).catch(markFallback);
  };
  if (video.readyState >= 2 && video.videoWidth > 0) {
    markVideo();
    tryPlay();
  } else {
    try { video.load(); } catch (err) { /* ignore */ }
    tryPlay();
    setTimeout(() => {
      if (!figure.classList.contains('has-video')) markFallback();
    }, 900);
  }
}

function stopChefLoop() {
  const video = document.getElementById('chef-loop');
  if (!video) return;
  try { video.pause(); } catch (err) { /* ignore */ }
}

function syncMenuViewChrome() {
  const panel = document.getElementById('bistro-panel');
  const stage = document.getElementById('menu-chef-stage');
  const kitchenBtn = document.getElementById('btn-kitchen');
  document.body.classList.toggle('menu-view-active', isMenuView);
  if (panel) {
    panel.hidden = !isMenuView;
    panel.setAttribute('aria-hidden', isMenuView ? 'false' : 'true');
  }
  if (stage) stage.hidden = !isMenuView;
  if (kitchenBtn) kitchenBtn.setAttribute('aria-pressed', isMenuView ? 'true' : 'false');
}

function openMenuView(options = {}) {
  closeHubMenus();
  if (isArtMode) setArtMode(false);
  isMenuView = true;
  syncMenuViewChrome();
  applyColumnShift();
  applySpotlight();
  startChefLoop();
  if (options.announce === false) renderBistroMenu();
  else playChefAnnouncement();
}

function closeMenuView() {
  if (!isMenuView) return;
  isMenuView = false;
  syncMenuViewChrome();
  stopMenuSpeech();
  stopChefLoop();
  applyColumnShift();
  applySpotlight();
}

function playKitchenView() {
  closeHubMenus();
  openMenuView({ announce: true });
}

function saveMenuMeals(meals, options = {}) {
  const ymd = options.date || todayYmd();
  const current = readStoredMenu(ymd);
  const nextMeals = emptyMealSlots();
  MEAL_SLOTS.forEach((slot) => {
    const source = meals && Object.prototype.hasOwnProperty.call(meals, slot) ? meals[slot] : current.meals[slot];
    nextMeals[slot] = (source || []).map((line) => String(line || '').trim()).filter(Boolean);
  });
  const now = Number(options.updatedAt) || Date.now();
  const mealUpdatedAt = { ...(current.mealUpdatedAt || {}) };
  const touch = options.touchSlots || (options.touchAll ? MEAL_SLOTS : null);
  if (touch && touch.length) {
    touch.forEach((slot) => { mealUpdatedAt[slot] = now; });
  }
  const record = writeStoredMenu({ date: ymd, meals: nextMeals, mealUpdatedAt });
  renderMenu();
  return record;
}

function saveMenuItems(items) {
  saveMenuMeals(parseLegacyMenuItems(items), { touchAll: true });
}

function readMenuSlotInputs() {
  const meals = emptyMealSlots();
  MEAL_SLOTS.forEach((slot) => {
    const input = document.getElementById(`menu-input-${slot}`);
    const text = input ? input.value : '';
    meals[slot] = String(text || '').split(/\n+/).map((line) => line.trim()).filter(Boolean);
  });
  return meals;
}

function writeMenuSlotInputs(meals) {
  MEAL_SLOTS.forEach((slot) => {
    const input = document.getElementById(`menu-input-${slot}`);
    if (input) input.value = (meals && meals[slot] ? meals[slot] : []).join('\n');
  });
}

function openMenuEditor() {
  const modal = document.getElementById('menu-modal');
  const input = document.getElementById('menu-input');
  if (!modal || !input) return;
  const meals = getTodaysMeals();
  writeMenuSlotInputs(meals);
  if (input) {
    const items = getTodaysMenuItems();
    input.value = isMenuPlaceholder(items) ? '' : items.join('\n');
  }
  if (typeof modal.showModal === 'function') modal.showModal();
  else modal.setAttribute('open', '');
  setTimeout(() => input.focus(), 30);
}

function closeMenuEditor() {
  const modal = document.getElementById('menu-modal');
  if (!modal) return;
  if (typeof modal.close === 'function' && modal.open) modal.close();
  else modal.removeAttribute('open');
}

function initBistroPanel() {
  const announce = document.getElementById('btn-bistro-announce');
  const edit = document.getElementById('btn-bistro-edit');
  const closeBtn = document.getElementById('btn-bistro-close');
  if (announce) {
    announce.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      playChefAnnouncement();
    });
  }
  if (edit) {
    edit.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openMenuEditor();
    });
  }
  if (closeBtn) {
    closeBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      closeMenuView();
    });
  }
}

function initMenuEditor() {
  const btn = document.getElementById('btn-menu');
  const modal = document.getElementById('menu-modal');
  const form = document.getElementById('menu-form');
  const input = document.getElementById('menu-input');
  initBistroPanel();
  if (btn) {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openMenuEditor();
    });
    btn.addEventListener('pointerdown', (e) => e.stopPropagation());
  }
  const cancel = document.getElementById('btn-cancel-menu');
  if (cancel) cancel.addEventListener('click', () => closeMenuEditor());
  const clear = document.getElementById('btn-clear-menu');
  if (clear) {
    clear.addEventListener('click', () => {
      writeMenuSlotInputs(emptyMealSlots());
      if (input) input.value = '';
      saveMenuMeals(emptyMealSlots(), { touchAll: true });
      closeMenuEditor();
    });
  }
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      saveMenuMeals(readMenuSlotInputs(), { touchAll: true });
      closeMenuEditor();
    });
  }
  if (modal) {
    modal.addEventListener('click', (e) => e.stopPropagation());
    modal.addEventListener('cancel', () => closeMenuEditor());
  }
  renderMenu();
}

// --- DAILY ROUTINES ---
function readRoutineDone() {
  const raw = readJsonKey(ROUTINES_DONE_KEY, { date: '', ids: [] });
  const date = raw && raw.date === todayYmd() ? raw.date : todayYmd();
  const ids = raw && raw.date === todayYmd() && Array.isArray(raw.ids) ? raw.ids.map(String) : [];
  return { date, ids };
}

function writeRoutineDone(ids) {
  localStorage.setItem(ROUTINES_DONE_KEY, JSON.stringify({ date: todayYmd(), ids: [...new Set(ids.map(String))] }));
}

function isRoutineDone(id) {
  return readRoutineDone().ids.includes(String(id));
}

function toggleRoutineDone(id) {
  const current = readRoutineDone().ids;
  const key = String(id);
  const next = current.includes(key) ? current.filter((item) => item !== key) : current.concat(key);
  writeRoutineDone(next);
  renderRoutines();
}

function persistExtraRoutines(list) {
  localStorage.setItem(ROUTINES_EXTRA_KEY, JSON.stringify(list));
}

function persistHiddenRoutines(ids) {
  localStorage.setItem(ROUTINES_HIDDEN_KEY, JSON.stringify([...ids]));
}

function addRoutine(text) {
  const clean = String(text || '').trim();
  if (!clean) return;
  if (routines.some((row) => row.text.toLowerCase() === clean.toLowerCase())) return;
  const item = { id: `r-local-${Date.now()}`, text: clean };
  persistExtraRoutines(extraRoutines().concat(item));
  routines = dedupeRoutines(routines.concat(item));
  renderRoutines();
}

function dedupeRoutines(list) {
  const seen = new Set();
  return list.filter((item) => {
    if (!item || !item.id || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

function removeRoutine(id) {
  const key = String(id);
  persistExtraRoutines(extraRoutines().filter((item) => item.id !== key));
  const hidden = hiddenRoutineIds();
  hidden.add(key);
  persistHiddenRoutines(hidden);
  routines = routines.filter((item) => item.id !== key);
  writeRoutineDone(readRoutineDone().ids.filter((item) => item !== key));
  renderRoutines();
}

function renderRoutines() {
  const list = document.getElementById('routine-list');
  if (!list) return;
  list.innerHTML = '';
  const items = dedupeRoutines(routines || []);
  if (!items.length) {
    const empty = document.createElement('li');
    empty.className = 'repo-empty';
    empty.textContent = 'No daily routines yet';
    list.appendChild(empty);
    return;
  }
  items.forEach((item) => {
    const done = isRoutineDone(item.id);
    const li = document.createElement('li');
    li.className = `task-item ${done ? 'done' : ''}`;
    const label = document.createElement('span');
    label.textContent = `${done ? '☑' : '☐'} ${item.text}`;
    label.onclick = () => toggleRoutineDone(item.id);
    const btn = document.createElement('button');
    btn.className = 'delete-btn';
    btn.setAttribute('aria-label', 'Remove daily routine');
    btn.textContent = '✕';
    btn.onclick = (e) => {
      e.stopPropagation();
      removeRoutine(item.id);
    };
    li.append(label, btn);
    list.appendChild(li);
  });
}

function initRoutinesForm() {
  const form = document.getElementById('routine-form');
  const input = document.getElementById('routine-input');
  if (!form || !input) return;
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    addRoutine(input.value);
    input.value = '';
  });
}

// --- SYNC FRESHNESS ---
function formatSyncedAt(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: TZ,
    hour: 'numeric',
    minute: '2-digit'
  }).format(date);
}

function updateSyncStatus() {
  const el = document.getElementById('sync-status');
  const label = document.getElementById('sync-label');
  if (!el || !label) return;
  const when = dataUpdatedAt || '';
  const pretty = when ? formatSyncedAt(when) : '';
  const stamp = when ? new Date(when).getTime() : NaN;
  const age = Number.isFinite(stamp) ? Date.now() - stamp : Infinity;
  const offline = !lastDataFetchOk && lastDataFetchAt > 0;
  const stale = !Number.isFinite(age) || age > SYNC_STALE_MS;
  el.classList.remove('is-fresh', 'is-stale', 'is-offline', 'is-pending');
  if (!when && !lastDataFetchAt) {
    el.classList.add('is-pending');
    label.textContent = 'Waiting for sync';
    el.title = 'Waiting for the latest dashboard sync';
    return;
  }
  if (offline) {
    el.classList.add('is-offline');
    label.textContent = pretty ? `Offline · ${pretty}` : 'Offline';
    el.title = 'Could not refresh data.json';
    return;
  }
  if (stale) {
    el.classList.add('is-stale');
    label.textContent = pretty ? `Stale · ${pretty}` : 'Stale';
    el.title = 'Dashboard data is older than 18 hours';
    return;
  }
  el.classList.add('is-fresh');
  label.textContent = pretty ? `Synced ${pretty}` : 'Synced';
  el.title = when ? `Last updated ${when}` : 'Synced';
}

// --- KITCHEN / FOCUS TIMER ---
function formatTimer(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function updateTimerChrome() {
  const btn = document.getElementById('btn-kitchen');
  const display = document.getElementById('timer-display');
  const overlay = document.getElementById('timer-overlay');
  const card = overlay && overlay.querySelector('.timer-card');
  const toggle = document.getElementById('btn-timer-toggle');
  const doneLabel = document.getElementById('timer-done-label');
  const shown = timerDone ? 0 : (timerRunning ? Math.max(0, timerEndsAt - Date.now()) : timerRemainingMs);
  if (display) display.textContent = formatTimer(shown);
  if (toggle) toggle.textContent = timerDone ? 'Dismiss' : (timerRunning ? 'Pause' : 'Start');
  if (doneLabel) doneLabel.hidden = !timerDone;
  if (card) card.classList.toggle('is-done', timerDone);
  if (btn) {
    btn.classList.toggle('is-running', timerRunning && !timerDone);
    btn.classList.toggle('is-done', timerDone);
    btn.setAttribute('aria-pressed', timerRunning || timerDone ? 'true' : 'false');
    if (timerDone) btn.textContent = "Time's up";
    else if (timerRunning || (timerRemainingMs > 0 && timerRemainingMs !== timerDurationMs)) btn.textContent = `Kitchen ${formatTimer(shown)}`;
    else btn.textContent = 'Kitchen';
  }
}

function playTimerChime() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (timerAudioCtx) {
      try { timerAudioCtx.close(); } catch (err) { /* ignore */ }
    }
    const ctx = new Ctx();
    timerAudioCtx = ctx;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = now + i * 0.16;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.9);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 1);
    });
    setTimeout(() => {
      if (timerAudioCtx === ctx) {
        ctx.close().catch(() => {});
        timerAudioCtx = null;
      }
    }, 2000);
  } catch (err) {
    // Audio can fail if the browser blocks it; the pulse is enough.
  }
}

function stopTimerTick() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

function onTimerFinished() {
  timerRunning = false;
  timerDone = true;
  timerRemainingMs = 0;
  stopTimerTick();
  stopRadio();
  playTimerChime();
  openTimerOverlay();
  updateTimerChrome();
}

function tickTimer() {
  if (!timerRunning) return;
  const left = timerEndsAt - Date.now();
  if (left <= 0) {
    onTimerFinished();
    return;
  }
  timerRemainingMs = left;
  updateTimerChrome();
}

function startTimer() {
  if (timerDone) {
    timerDone = false;
    if (timerRemainingMs <= 0) timerRemainingMs = timerDurationMs;
  }
  if (timerRemainingMs <= 0) timerRemainingMs = timerDurationMs || 5 * 60 * 1000;
  timerRunning = true;
  timerDone = false;
  timerEndsAt = Date.now() + timerRemainingMs;
  stopTimerTick();
  timerInterval = setInterval(tickTimer, 200);
  updateTimerChrome();
}

function pauseTimer() {
  if (!timerRunning) return;
  timerRemainingMs = Math.max(0, timerEndsAt - Date.now());
  timerRunning = false;
  stopTimerTick();
  updateTimerChrome();
}

function resetTimer() {
  timerRunning = false;
  timerDone = false;
  timerRemainingMs = timerDurationMs;
  stopTimerTick();
  updateTimerChrome();
}

function setTimerMinutes(mins) {
  const minutes = Math.max(1, Number(mins) || 1);
  const leftover = timerRunning ? Math.max(0, timerEndsAt - Date.now()) : timerRemainingMs;
  timerDurationMs = minutes * 60 * 1000;
  timerDone = false;
  if (timerRunning) {
    timerRemainingMs = timerDurationMs;
    timerEndsAt = Date.now() + timerRemainingMs;
  } else {
    timerRemainingMs = timerDurationMs;
  }
  void leftover;
  updateTimerChrome();
}

function addTimerMinute() {
  const bump = 60 * 1000;
  timerDurationMs += bump;
  if (timerDone) {
    timerDone = false;
    timerRemainingMs = bump;
    startTimer();
    return;
  }
  if (timerRunning) {
    timerEndsAt += bump;
    timerRemainingMs = Math.max(0, timerEndsAt - Date.now());
  } else {
    timerRemainingMs += bump;
  }
  updateTimerChrome();
}

function openTimerOverlay() {
  if (typeof closeSettings === 'function') closeSettings();
  const overlay = document.getElementById('timer-overlay');
  if (!overlay) return;
  overlay.hidden = false;
  updateTimerChrome();
}

function closeTimerOverlay() {
  const overlay = document.getElementById('timer-overlay');
  if (!overlay) return;
  overlay.hidden = true;
  updateTimerChrome();
}

function initTimer() {
  const overlay = document.getElementById('timer-overlay');
  document.querySelectorAll('.timer-preset').forEach((preset) => {
    preset.addEventListener('click', (e) => {
      e.preventDefault();
      setTimerMinutes(Number(preset.dataset.min));
    });
  });
  const plus = document.getElementById('btn-timer-plus');
  if (plus) plus.addEventListener('click', (e) => { e.preventDefault(); addTimerMinute(); });
  const toggle = document.getElementById('btn-timer-toggle');
  if (toggle) {
    toggle.addEventListener('click', (e) => {
      e.preventDefault();
      if (timerDone) {
        resetTimer();
        closeTimerOverlay();
        return;
      }
      if (timerRunning) pauseTimer();
      else startTimer();
    });
  }
  const reset = document.getElementById('btn-timer-reset');
  if (reset) reset.addEventListener('click', (e) => { e.preventDefault(); resetTimer(); });
  const close = document.getElementById('btn-timer-close');
  if (close) close.addEventListener('click', (e) => { e.preventDefault(); closeTimerOverlay(); });
  if (overlay) {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay && !timerDone) closeTimerOverlay();
    });
    overlay.addEventListener('pointerdown', (e) => e.stopPropagation());
  }
  updateTimerChrome();
}


// --- ART + KITCHEN POPOVER MENUS ---
function isHubMenuOpen(name) {
  const el = document.getElementById(name === 'art' ? 'art-popover' : 'kitchen-popover');
  return Boolean(el && !el.hidden);
}

function setHubMenuOpen(name, open) {
  const pop = document.getElementById(name === 'art' ? 'art-popover' : 'kitchen-popover');
  const btn = document.getElementById(name === 'art' ? 'btn-art' : 'btn-kitchen');
  if (pop) pop.hidden = !open;
  if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
}

function closeHubMenus() {
  setHubMenuOpen('art', false);
  setHubMenuOpen('kitchen', false);
}

function toggleHubMenu(name) {
  const willOpen = !isHubMenuOpen(name);
  closeHubMenus();
  if (willOpen) {
    closeFlyout();
    if (name === 'art') renderArtMenu();
    setHubMenuOpen(name, true);
  }
}

function currentPhotoUrl() {
  const list = photoList();
  const current = list[photoIdx] || {};
  return resolvePhotoUrl(current.url || current.src || '');
}

function pickFreshPhotoIndex() {
  const list = photoList();
  if (!list.length) return 0;
  if (list.length === 1) return 0;
  const current = currentPhotoUrl();
  const options = [];
  list.forEach((item, i) => {
    const url = resolvePhotoUrl(item.url || item.src || '');
    if (url !== current) options.push(i);
  });
  const pool = options.length ? options : list.map((_, i) => i);
  return pool[Math.floor(Math.random() * pool.length)];
}

function setArtTheme(theme, options = {}) {
  const enterArt = options.enterArt === true;
  const fresh = options.fresh !== false;
  const next = isValidArtTheme(theme) ? theme : 'all';
  artTheme = next;
  localStorage.setItem(ART_THEME_KEY, next);
  try {
    if (fresh) setPhoto(pickFreshPhotoIndex());
    else if (photoList().length) setPhoto(photoIdx);
  } catch (err) { /* theme still changed */ }
  renderArtMenu();
  if (enterArt) setArtMode(true);
  else schedulePublishTabletState();
}

function renderArtMenu() {
  const host = document.getElementById('art-popover');
  if (!host) return;
  const wasOpen = !host.hidden;
  host.innerHTML = '';

  const nextPhoto = document.createElement('button');
  nextPhoto.type = 'button';
  nextPhoto.className = 'art-next';
  nextPhoto.setAttribute('role', 'menuitem');
  nextPhoto.textContent = 'Next Photo';
  nextPhoto.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    closeHubMenus();
    if (!photoList().length) return;
    setPhoto(photoIdx + 1);
  });
  host.appendChild(nextPhoto);

  const start = document.createElement('button');
  start.type = 'button';
  start.className = 'art-start';
  start.setAttribute('role', 'menuitem');
  start.textContent = isArtMode ? 'Art Mode on' : 'Art Mode';
  if (isArtMode) start.classList.add('is-checked');
  start.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    closeHubMenus();
    if (!photoList().length) return;
    if (!isArtMode) setPhoto(pickFreshPhotoIndex());
    setArtMode(true);
  });
  host.appendChild(start);

  const sep = document.createElement('div');
  sep.className = 'hub-popover-sep';
  host.appendChild(sep);

  THEME_ORDER.forEach(([id, label]) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('role', 'menuitem');
    btn.dataset.theme = id;
    btn.textContent = label;
    if (artTheme === id) btn.classList.add('is-checked');
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      setArtTheme(id, { enterArt: true, fresh: true });
    });
    host.appendChild(btn);
  });

  const personalBtn = document.createElement('button');
  personalBtn.type = 'button';
  personalBtn.className = 'art-personal';
  personalBtn.setAttribute('role', 'menuitem');
  personalBtn.dataset.theme = 'personal';
  personalBtn.textContent = `Personal (${personalPhotoList().length})`;
  if (artTheme === 'personal' && hasPersonalPhotos()) personalBtn.classList.add('is-checked');
  personalBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!hasPersonalPhotos()) {
      openLocalPhotoPicker();
      return;
    }
    setArtTheme('personal', { enterArt: true, fresh: true });
  });
  host.appendChild(personalBtn);

  const addLocal = document.createElement('button');
  addLocal.type = 'button';
  addLocal.className = 'art-add-local';
  addLocal.setAttribute('role', 'menuitem');
  addLocal.textContent = '+ Add Local Photos';
  addLocal.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    openLocalPhotoPicker();
  });
  host.appendChild(addLocal);

  if (hasLocalPhotos()) {
    const clearLocal = document.createElement('button');
    clearLocal.type = 'button';
    clearLocal.className = 'art-clear-local';
    clearLocal.setAttribute('role', 'menuitem');
    clearLocal.textContent = 'Clear Local';
    clearLocal.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const ok = window.confirm('Remove all locally added photos from this tablet? Photos in data.json are not affected.');
      if (ok) clearLocalPhotos();
    });
    host.appendChild(clearLocal);
  }

  host.hidden = !wasOpen;
}

function initHubMenus() {
  const artBtn = document.getElementById('btn-art');
  if (artBtn) {
    artBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    artBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleHubMenu('art');
    });
  }
  const kitchenBtn = document.getElementById('btn-kitchen');
  if (kitchenBtn) {
    kitchenBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    kitchenBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleHubMenu('kitchen');
    });
  }
  const view = document.getElementById('btn-kitchen-view');
  if (view) {
    view.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      playKitchenView();
    });
  }
  const setBtn = document.getElementById('btn-kitchen-set');
  if (setBtn) {
    setBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      closeHubMenus();
      openMenuEditor();
    });
  }
  const timerBtn = document.getElementById('btn-kitchen-timer');
  if (timerBtn) {
    timerBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      closeHubMenus();
      openTimerOverlay();
    });
  }
  document.addEventListener('pointerdown', (e) => {
    if (e.target && e.target.closest && e.target.closest('.hub-menu')) return;
    closeHubMenus();
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (isSettingsOpen()) {
      e.preventDefault();
      closeSettings();
      return;
    }
    if (isHubMenuOpen('art') || isHubMenuOpen('kitchen')) {
      e.preventDefault();
      closeHubMenus();
      return;
    }
    if (openFlyout) {
      e.preventDefault();
      closeFlyout();
      return;
    }
    const menuModal = document.getElementById('menu-modal');
    if (menuModal && menuModal.open) return;
    const eventModal = document.getElementById('event-modal');
    if (eventModal && eventModal.open) return;
    const overlay = document.getElementById('timer-overlay');
    if (overlay && !overlay.hidden && !timerDone) {
      e.preventDefault();
      closeTimerOverlay();
      return;
    }
    if (isMenuView) {
      e.preventDefault();
      closeMenuView();
    }
  });
  if (!isValidArtTheme(artTheme) && !(artTheme === 'personal' && !localPhotosReady)) {
    artTheme = 'all';
    localStorage.setItem(ART_THEME_KEY, artTheme);
  }
  renderArtMenu();
}

// --- BURN-IN CARE, ART MODE, PRESENCE ---
function isNightHours(date) {
  const hour = (date || new Date()).getHours();
  return hour >= NIGHT_START_HOUR || hour < NIGHT_END_HOUR;
}

function updateNightDim() {
  document.body.classList.toggle('night-dim', isNightHours());
}

function panels() {
  if (isMenuView) {
    return [
      document.querySelector('.left-panel'),
      document.querySelector('.bistro-panel')
    ].filter(Boolean);
  }
  return [
    document.querySelector('.left-panel'),
    document.querySelector('.center-panel'),
    document.querySelector('.right-panel')
  ].filter(Boolean);
}

function applySpotlight() {
  const held = document.body.classList.contains('spotlight-clear');
  panels().forEach((panel, i) => {
    panel.classList.toggle('is-spotlight', !held && i === spotlightIdx);
    panel.classList.toggle('is-soft', !held && i !== spotlightIdx);
  });
}

function rotateSpotlight() {
  const list = panels();
  if (!list.length) return;
  spotlightIdx = (spotlightIdx + 1) % list.length;
  applySpotlight();
}

function brieflyClearSpotlight() {
  document.body.classList.add('spotlight-clear');
  applySpotlight();
  if (spotlightClearTimer) clearTimeout(spotlightClearTimer);
  spotlightClearTimer = setTimeout(() => {
    document.body.classList.remove('spotlight-clear');
    applySpotlight();
  }, SPOTLIGHT_CLEAR_MS);
}

function endBreather() {
  if (breatherTimer) {
    clearTimeout(breatherTimer);
    breatherTimer = null;
  }
  isBreathing = false;
  document.body.classList.remove('is-breathing');
}

function startBreather() {
  if (isSleeping || isArtMode || isMenuView) return;
  isBreathing = true;
  document.body.classList.add('is-breathing');
  setPhoto(photoIdx + 1);
  if (breatherTimer) clearTimeout(breatherTimer);
  breatherTimer = setTimeout(endBreather, BREATHER_DURATION_MS);
}

function applyColumnShift() {
  document.body.classList.remove('col-shift-1', 'col-shift-2');
  if (isMenuView) return;
  if (columnShift === 1) document.body.classList.add('col-shift-1');
  if (columnShift === 2) document.body.classList.add('col-shift-2');
}

function swapColumns() {
  if (columnSwapBusy) return Promise.resolve();
  if (isSleeping || isMenuView) return Promise.resolve();
  columnSwapBusy = true;
  document.body.classList.add('is-column-fading');
  return new Promise((resolve) => {
    setTimeout(() => {
      columnShift = (columnShift + 1) % 3;
      applyColumnShift();
      setTimeout(() => {
        document.body.classList.remove('is-column-fading');
        columnSwapBusy = false;
        resolve();
      }, COLUMN_FADE_MS);
    }, COLUMN_FADE_MS);
  });
}

function setArtMode(on) {
  isArtMode = Boolean(on);
  document.body.classList.toggle('art-mode', isArtMode);
  const btn = document.getElementById('btn-art');
  if (btn) {
    btn.setAttribute('aria-pressed', isArtMode ? 'true' : 'false');
    btn.title = isArtMode
      ? 'Art Mode on — tap the screen or cover the camera for about a second to return to the dashboard.'
      : 'Art — next photo, Art Mode, or pick a theme. Cover the camera for about a second, then uncover, to toggle Art Mode.';
  }
  if (isArtMode) {
    if (isMenuView) closeMenuView();
    endBreather();
    closeHubMenus();
  }
  renderArtMenu();
  notePresenceActivity();
  schedulePublishTabletState();
}

function toggleArtMode() {
  setArtMode(!isArtMode);
}

function updateSleepOverlay() {
  const overlay = document.getElementById('sleep-overlay');
  if (!overlay) return;
  overlay.classList.toggle('is-on', isSleeping);
  overlay.setAttribute('aria-hidden', isSleeping ? 'false' : 'true');
  document.body.classList.toggle('is-sleeping', isSleeping);
}

function enterSleep() {
  if (isSleeping) return;
  isSleeping = true;
  endBreather();
  stopPhotoCycle();
  updateSleepOverlay();
  // Keep Wake Lock while Presence is on so Android does not suspend Chrome
  // and kill the camera behind the black sleep overlay.
  if (!presenceEnabled) releaseWakeLock();
  setPresenceStatus(presenceEnabled ? 'sleep' : presenceStatus);
  schedulePublishTabletState();
}

function wakeFromSleep() {
  if (!isSleeping) return;
  isSleeping = false;
  updateSleepOverlay();
  startPhotoCycle();
  lastBreatherAt = Date.now();
  notePresenceActivity();
  if (presenceEnabled) requestWakeLock();
  setPresenceStatus(presenceEnabled ? 'on' : 'off');
  schedulePublishTabletState();
}

function notePresenceActivity() {
  presenceLastMotionAt = Date.now();
}

function displayCareTick() {
  updateNightDim();
  const now = Date.now();
  if (isSleeping) return;
  if (!document.body.classList.contains('spotlight-clear') && now - lastSpotlightAt >= SPOTLIGHT_INTERVAL_MS) {
    rotateSpotlight();
    lastSpotlightAt = now;
  }
  if (!isArtMode && !isMenuView && now - lastBreatherAt >= BREATHER_INTERVAL_MS) {
    startBreather();
    lastBreatherAt = now;
  }
  if (!isArtMode && !isMenuView && !isBreathing && !columnSwapBusy && now - lastColumnSwapAt >= COLUMN_SWAP_MS) {
    lastColumnSwapAt = now;
    swapColumns();
  }
}

function isControlTarget(target) {
  if (!target || !target.closest) return false;
  return Boolean(target.closest('#btn-art, #btn-presence, #btn-kitchen, #btn-radio, #btn-settings, #rain-heads-up, .hub-menu, .hub-popover, #sleep-overlay, #timer-overlay, #menu-modal, #event-modal, #bistro-panel, #menu-chef-stage, #btn-clock, #btn-date, #weather-badge, .hub-flyout, .clock-block, #daily-word-card, #daily-video-overlay, #settings-overlay, #chef-toast'));
}

function onUserActivity(e) {
  if (isSleeping) {
    wakeFromSleep();
    return;
  }
  if (isArtMode && !isControlTarget(e && e.target)) {
    setArtMode(false);
  }
  endBreather();
  brieflyClearSpotlight();
  notePresenceActivity();
}

function initDisplayCare() {
  updateNightDim();
  applySpotlight();
  applyColumnShift();
  const overlay = document.getElementById('sleep-overlay');
  if (overlay) {
    overlay.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      wakeFromSleep();
    });
  }
  document.addEventListener('pointerdown', onUserActivity);
  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    onUserActivity(e);
  });
  if (displayCareTimer) clearInterval(displayCareTimer);
  displayCareTimer = setInterval(displayCareTick, 1000);
}

function createGestureState() {
  return {
    covered: false,
    coverStartedAt: 0,
    lastToggleAt: -1e15,
    ambientMean: 90
  };
}

function isCoveredFrame(mean, contrast) {
  return mean <= COVER_MEAN_MAX && contrast <= COVER_CONTRAST_MAX;
}

function isUncoveredFrame(mean, contrast, ambientMean) {
  const floor = Math.max(42, ambientMean * 0.5);
  return mean >= floor && contrast >= 10;
}

function observeGesture(state, sample, now) {
  const next = state || createGestureState();
  const covered = isCoveredFrame(sample.mean, sample.contrast);
  if (covered) {
    if (!next.covered) {
      next.covered = true;
      next.coverStartedAt = now;
    }
    return { state: next, toggle: false };
  }
  if (next.covered) {
    const dur = now - next.coverStartedAt;
    next.covered = false;
    const cooled = now - next.lastToggleAt >= GESTURE_COOLDOWN_MS;
    const uncovered = isUncoveredFrame(sample.mean, sample.contrast, next.ambientMean);
    next.ambientMean = next.ambientMean * 0.85 + sample.mean * 0.15;
    if (cooled && uncovered && dur >= COVER_MIN_MS && dur <= COVER_MAX_MS) {
      next.lastToggleAt = now;
      return { state: next, toggle: true, duration: dur };
    }
    return { state: next, toggle: false, duration: dur };
  }
  next.ambientMean = next.ambientMean * 0.9 + sample.mean * 0.1;
  return { state: next, toggle: false };
}

function analyzeMotion(prevGray, currGray) {
  const n = currGray.length;
  let sumDiff = 0;
  let changed = 0;
  let sumCurr = 0;
  let sumPrev = 0;
  let sumDelta = 0;
  let sumDeltaSq = 0;
  for (let i = 0; i < n; i++) {
    const delta = currGray[i] - prevGray[i];
    const d = Math.abs(delta);
    sumDiff += d;
    sumDelta += delta;
    sumDeltaSq += delta * delta;
    if (d > NOISE_DIFF) changed += 1;
    sumCurr += currGray[i];
    sumPrev += prevGray[i];
  }
  const meanDiff = sumDiff / n;
  const changedRatio = changed / n;
  const meanCurr = sumCurr / n;
  const meanPrev = sumPrev / n;
  const globalShift = Math.abs(meanCurr - meanPrev);
  const meanDelta = sumDelta / n;
  const deltaStd = Math.sqrt(Math.max(0, sumDeltaSq / n - meanDelta * meanDelta));
  // Flicker is a large *uniform* brightness jump (low variance in per-pixel deltas).
  const isFlicker = globalShift >= FLICKER_GLOBAL && deltaStd < FLICKER_DELTA_STD;
  const regionalMotion = meanDiff >= MOTION_MEAN_DIFF && changedRatio >= MOTION_CHANGED_RATIO;
  // Someone walking up darkens/brightens a large region, but not uniformly.
  const isApproach = deltaStd >= FLICKER_DELTA_STD && globalShift >= APPROACH_SHIFT && changedRatio >= APPROACH_CHANGED_RATIO;
  const motion = !isFlicker && (regionalMotion || isApproach);
  return { motion, meanDiff, changedRatio, globalShift, isFlicker, isApproach, meanCurr, deltaStd };
}

function frameStats(gray) {
  let sum = 0;
  let sumSq = 0;
  const n = gray.length;
  for (let i = 0; i < n; i++) {
    sum += gray[i];
    sumSq += gray[i] * gray[i];
  }
  const mean = sum / n;
  const contrast = Math.sqrt(Math.max(0, sumSq / n - mean * mean));
  return { mean, contrast };
}

function applyPresenceButtonState(btn, status) {
  if (!btn) return;
  btn.classList.remove('is-on', 'is-present', 'is-sleep', 'is-error');
  const on = presenceEnabled && (status === 'on' || status === 'present' || status === 'sleep' || status === 'nowake');
  if (status === 'present') btn.classList.add('is-present');
  else if (status === 'sleep') btn.classList.add('is-sleep');
  else if (status === 'denied' || status === 'nocamera' || status === 'unsupported' || status === 'error') {
    btn.classList.add('is-error');
  } else if (on) {
    btn.classList.add('is-on');
  }
  btn.setAttribute('aria-pressed', presenceEnabled ? 'true' : 'false');
}

function setPresenceStatus(status) {
  presenceStatus = status;
  const btn = document.getElementById('btn-presence');
  applyPresenceButtonState(btn, status);
  if (btn) btn.title = PRESENCE_TITLES[status] || PRESENCE_TITLES.off;
  const settingsBtn = document.getElementById('btn-settings-presence');
  applyPresenceButtonState(settingsBtn, status);
  const label = document.getElementById('settings-presence-status');
  if (label) label.textContent = PRESENCE_STATUS_LABELS[status] || PRESENCE_STATUS_LABELS.off;
}

async function requestWakeLock() {
  if (!presenceEnabled) return;
  if (!('wakeLock' in navigator) || typeof navigator.wakeLock.request !== 'function') {
    if (presenceStatus === 'on') setPresenceStatus('nowake');
    return;
  }
  try {
    if (wakeLockSentinel) return;
    wakeLockSentinel = await navigator.wakeLock.request('screen');
    wakeLockSentinel.addEventListener('release', () => {
      wakeLockSentinel = null;
    });
  } catch (err) {
    wakeLockSentinel = null;
  }
}

async function releaseWakeLock() {
  if (!wakeLockSentinel) return;
  const lock = wakeLockSentinel;
  wakeLockSentinel = null;
  try {
    await lock.release();
  } catch (err) {
    // already released
  }
}

function stopPresenceTracks() {
  if (presenceTimer) {
    clearInterval(presenceTimer);
    presenceTimer = null;
  }
  if (presenceRestartTimer) {
    clearTimeout(presenceRestartTimer);
    presenceRestartTimer = null;
  }
  if (presenceStream) {
    presenceStream.getTracks().forEach((track) => {
      try { track.stop(); } catch (err) { /* ignore */ }
    });
    presenceStream = null;
  }
  if (presenceVideo) {
    try { presenceVideo.pause(); } catch (err) { /* ignore */ }
    try { presenceVideo.srcObject = null; } catch (err) { /* ignore */ }
    if (presenceVideo.parentNode) presenceVideo.parentNode.removeChild(presenceVideo);
    presenceVideo = null;
  }
  presenceCtx = null;
  presenceCanvas = null;
  presencePrevGray = null;
  gestureState = createGestureState();
}

function grabPresenceSample() {
  if (!presenceVideo || !presenceCtx || presenceVideo.readyState < 2) return null;
  presenceCtx.drawImage(presenceVideo, 0, 0, PRESENCE_W, PRESENCE_H);
  const pixels = presenceCtx.getImageData(0, 0, PRESENCE_W, PRESENCE_H).data;
  const gray = new Uint8Array(PRESENCE_W * PRESENCE_H);
  for (let i = 0, j = 0; i < pixels.length; i += 4, j += 1) {
    gray[j] = (pixels[i] * 0.299 + pixels[i + 1] * 0.587 + pixels[i + 2] * 0.114) | 0;
  }
  const stats = frameStats(gray);
  return { gray, mean: stats.mean, contrast: stats.contrast };
}

function handlePresenceSample(sample, now) {
  if (!sample) return;
  if (!isSleeping) {
    const gesture = observeGesture(gestureState, sample, now);
    gestureState = gesture.state;
    if (gesture.toggle) {
      toggleArtMode();
      notePresenceActivity();
    }
  }
  if (presencePrevGray) {
    const result = analyzeMotion(presencePrevGray, sample.gray);
    if (result.motion) {
      notePresenceActivity();
      if (isSleeping) wakeFromSleep();
      else if (presenceEnabled) setPresenceStatus('present');
    } else if (presenceEnabled && !isSleeping && now - presenceLastMotionAt > 4000 && presenceStatus === 'present') {
      setPresenceStatus(('wakeLock' in navigator) ? 'on' : 'nowake');
    }
  }
  presencePrevGray = sample.gray;
  if (presenceEnabled && !isSleeping && now - presenceLastMotionAt >= PRESENCE_IDLE_MS) {
    enterSleep();
  }
}

function pollPresence() {
  try {
    handlePresenceSample(grabPresenceSample(), Date.now());
  } catch (err) {
    // Keep the loop alive if a single frame fails
  }
}

function schedulePresenceRestart() {
  if (!presenceEnabled || presenceStarting) return;
  if (presenceRestartAttempts >= PRESENCE_RESTART_MAX) return;
  presenceRestartAttempts += 1;
  if (presenceRestartTimer) clearTimeout(presenceRestartTimer);
  const delay = PRESENCE_RESTART_BASE_MS * presenceRestartAttempts;
  presenceRestartTimer = setTimeout(() => {
    presenceRestartTimer = null;
    if (!presenceEnabled || presenceStarting) return;
    stopPresenceTracks();
    startPresence();
  }, delay);
}

function bindPresenceTrackWatch(stream) {
  if (!stream) return;
  stream.getTracks().forEach((track) => {
    track.addEventListener('ended', () => {
      if (!presenceEnabled) return;
      schedulePresenceRestart();
    });
  });
}

function presenceTrackEnded(stream) {
  const tracks = stream ? stream.getTracks() : [];
  if (!tracks.length) return true;
  return tracks.some((track) => track.readyState === 'ended');
}

async function ensurePresenceStream() {
  if (!presenceEnabled || presenceStarting) return;
  if (presenceTrackEnded(presenceStream)) {
    stopPresenceTracks();
    await startPresence();
    return;
  }
  if (presenceVideo && presenceVideo.paused) {
    try { await presenceVideo.play(); } catch (err) { /* try again on the next poll */ }
  }
}

async function startPresence() {
  if (presenceStarting || presenceStream) return;
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    presenceEnabled = false;
    localStorage.setItem(PRESENCE_KEY, 'false');
    setPresenceStatus('unsupported');
    return;
  }
  presenceStarting = true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 160 }, height: { ideal: 120 } },
      audio: false
    });
    presenceStream = stream;
    bindPresenceTrackWatch(stream);
    presenceVideo = document.createElement('video');
    presenceVideo.className = 'presence-probe-video';
    presenceVideo.setAttribute('playsinline', '');
    presenceVideo.setAttribute('muted', '');
    presenceVideo.setAttribute('aria-hidden', 'true');
    presenceVideo.muted = true;
    presenceVideo.autoplay = true;
    presenceVideo.playsInline = true;
    presenceVideo.srcObject = stream;
    document.body.appendChild(presenceVideo);
    try {
      await presenceVideo.play();
    } catch (err) {
      // autoplay can fail until a later tick; polling checks readyState
    }
    presenceCanvas = document.createElement('canvas');
    presenceCanvas.width = PRESENCE_W;
    presenceCanvas.height = PRESENCE_H;
    presenceCtx = presenceCanvas.getContext('2d', { willReadFrequently: true });
    presencePrevGray = null;
    gestureState = createGestureState();
    presenceRestartAttempts = 0;
    notePresenceActivity();
    presenceEnabled = true;
    localStorage.setItem(PRESENCE_KEY, 'true');
    setPresenceStatus(('wakeLock' in navigator) ? 'on' : 'nowake');
    await requestWakeLock();
    if (presenceTimer) clearInterval(presenceTimer);
    presenceTimer = setInterval(pollPresence, PRESENCE_POLL_MS);
  } catch (err) {
    presenceEnabled = false;
    localStorage.setItem(PRESENCE_KEY, 'false');
    stopPresenceTracks();
    const name = err && err.name;
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
      setPresenceStatus('denied');
    } else if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'DevicesNotFoundError') {
      setPresenceStatus('nocamera');
    } else {
      setPresenceStatus('error');
    }
  } finally {
    presenceStarting = false;
  }
}

async function stopPresence() {
  presenceEnabled = false;
  presenceRestartAttempts = 0;
  localStorage.setItem(PRESENCE_KEY, 'false');
  stopPresenceTracks();
  await releaseWakeLock();
  if (isSleeping) wakeFromSleep();
  setPresenceStatus('off');
}

async function togglePresence() {
  if (presenceEnabled || presenceStream || presenceStarting) {
    await stopPresence();
    return;
  }
  await startPresence();
}

async function cameraPermissionGranted() {
  if (!navigator.permissions || typeof navigator.permissions.query !== 'function') return false;
  try {
    const status = await navigator.permissions.query({ name: 'camera' });
    return status && status.state === 'granted';
  } catch (err) {
    return false;
  }
}

function initArtAndPresence() {
  const presenceBtn = document.getElementById('btn-presence');
  if (presenceBtn) {
    presenceBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    presenceBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      togglePresence();
    });
  }
  setArtMode(false);
  setPresenceStatus(presenceEnabled ? 'on' : 'off');
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !presenceEnabled) return;
    requestWakeLock();
    ensurePresenceStream();
  });
  if (presenceEnabled) {
    cameraPermissionGranted().then((granted) => {
      if (granted) startPresence();
      else {
        presenceEnabled = false;
        setPresenceStatus('off');
      }
    });
  }
}


// --- Instant Sync + Phone Remote Control (Firebase Realtime Database REST + SSE) ---
function isRemoteView() {
  if (window.FAMHUB_REMOTE_ONLY) return true;
  try {
    const hash = String(location.hash || '');
    return hash === '#remote' || hash.startsWith('#remote&') || hash.startsWith('#remote?') || hash.startsWith('#remote/');
  } catch (err) {
    return false;
  }
}

function wallDisplayWidth() {
  const screenW = (typeof window.screen === 'object' && window.screen && Number(window.screen.width)) || 0;
  return Math.max(Number(window.innerWidth) || 0, screenW);
}

function defaultIsWallReceiver() {
  if (isRemoteView()) return false;
  return wallDisplayWidth() >= 900;
}

function isWallReceiver() {
  if (isRemoteView()) return false;
  try {
    const raw = localStorage.getItem(WALL_RECEIVER_STORAGE);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
  } catch (err) { /* ignore */ }
  return defaultIsWallReceiver();
}

function setWallReceiver(enabled) {
  try { localStorage.setItem(WALL_RECEIVER_STORAGE, enabled ? 'true' : 'false'); } catch (err) { /* ignore */ }
  if (!isWallReceiver()) {
    if (typeof stopStateHeartbeat === 'function') stopStateHeartbeat();
    silenceLocalMedia();
  } else if (typeof getSyncKey === 'function' && getSyncKey() && typeof startStateHeartbeat === 'function') {
    startStateHeartbeat();
  }
  if (typeof bindWallAudioUnlock === 'function') bindWallAudioUnlock();
  if (typeof renderSyncSettings === 'function') renderSyncSettings();
  if (typeof schedulePublishTabletState === 'function') schedulePublishTabletState();
}

function parseHubHash() {
  const raw = String(location.hash || '').replace(/^#/, '');
  const flags = new Set();
  const params = {};
  raw.split('&').forEach((part) => {
    if (!part) return;
    const eq = part.indexOf('=');
    if (eq === -1) {
      flags.add(part);
      return;
    }
    const key = part.slice(0, eq);
    let value = part.slice(eq + 1);
    try { value = decodeURIComponent(value); } catch (err) { /* keep raw */ }
    params[key] = value;
  });
  return {
    isRemote: flags.has('remote') || raw === 'remote' || raw.startsWith('remote&') || raw.startsWith('remote?'),
    key: String(params.key || '').trim()
  };
}

function generateSyncKey() {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const bytes = new Uint8Array(SYNC_KEY_LEN);
  if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => alphabet[b % 64]).join('');
}

function isValidSyncKey(key) {
  return typeof key === 'string' && key.length >= 16 && /^[A-Za-z0-9_-]+$/.test(key);
}

function getSyncKey() {
  return isValidSyncKey(syncKey) ? syncKey : '';
}

function persistSyncKey(next) {
  syncKey = isValidSyncKey(next) ? next : '';
  try {
    if (syncKey) localStorage.setItem(SYNC_KEY_STORAGE, syncKey);
    else localStorage.removeItem(SYNC_KEY_STORAGE);
  } catch (err) { /* ignore */ }
}

function maskSyncKey(key) {
  const value = String(key || '');
  if (value.length < 8) return value ? '••••' : 'No key';
  return `${value.slice(0, 4)}••••${value.slice(-4)}`;
}

function remoteBaseUrl() {
  try {
    if (/^https?:$/.test(location.protocol)) {
      // From /famhub/ or /famhub/index.html -> /famhub/remote/ ; from /famhub/remote/ -> itself.
      if (window.FAMHUB_REMOTE_ONLY) return new URL('./', location.href).href;
      return new URL('remote/', location.href).href;
    }
  } catch (err) { /* fall through */ }
  return `${REMOTE_APP_ORIGIN}/remote/`;
}

function remoteLinkForKey(key) {
  // The room key stays in the URL hash only (never sent to a server, never in a query string).
  return `${remoteBaseUrl()}#key=${encodeURIComponent(key)}`;
}

function consumeHashSyncKey() {
  const parsed = parseHubHash();
  if (isValidSyncKey(parsed.key)) persistSyncKey(parsed.key);
  if (parsed.key) {
    const nextHash = window.FAMHUB_REMOTE_ONLY ? '' : (parsed.isRemote || isRemoteView() ? '#remote' : '');
    try { history.replaceState(null, '', `${location.pathname}${location.search}${nextHash}`); } catch (err) { /* ignore */ }
  }
  return parsed.isRemote || isRemoteView();
}

function dismissKey(kind, id) {
  return `${kind}:${id}`;
}

function isItemDismissed(kind, id) {
  const key = dismissKey(kind, id);
  return Boolean(dismissedMap && dismissedMap[key]);
}

function persistDismissedMap() {
  try { localStorage.setItem(DISMISSED_STORAGE, JSON.stringify(dismissedMap || {})); } catch (err) { /* ignore */ }
}

function dismissedCount() {
  return Object.keys(dismissedMap || {}).filter((key) => dismissedMap[key]).length;
}

function rerenderDismissedViews() {
  if (!window.FAMHUB_REMOTE_ONLY) {
    renderTasks();
    renderEvents();
    renderOverview();
    if (typeof renderCalendarFlyout === 'function') renderCalendarFlyout();
  }
  renderRemoteControls();
  renderSyncSettings();
}

function applyDismissedMap(incoming, merge) {
  if (incoming == null && !merge) {
    dismissedMap = {};
  } else if (incoming && typeof incoming === 'object' && !Array.isArray(incoming)) {
    if (!merge) dismissedMap = {};
    Object.keys(incoming).forEach((key) => {
      const value = incoming[key];
      if (value == null || value === false || value === 0) delete dismissedMap[key];
      else dismissedMap[key] = Number(value) || Date.now();
    });
  }
  persistDismissedMap();
  rerenderDismissedViews();
}

function roomUrl(path) {
  const key = getSyncKey();
  if (!key) return '';
  const suffix = path ? `/${path.replace(/^\//, '')}` : '';
  return `${FIREBASE_DB_URL}/rooms/${encodeURIComponent(key)}${suffix}.json`;
}

async function rtdbWrite(method, path, body) {
  let url = roomUrl(path);
  if (!url) return null;
  const sep = url.includes('?') ? '&' : '?';
  url = `${url}${sep}print=silent`;
  // XHR uses a separate socket path from EventSource/fetch, so a live SSE
  // stream on the same host cannot stall tablet state publishes.
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url, true);
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.timeout = 3000;
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        lastSyncWriteError = null;
        resolve(null);
      } else {
        const err = new Error(`RTDB ${method} failed: ${xhr.status} ${xhr.responseText || ''}`);
        lastSyncWriteError = err.message;
        console.warn('Famhub RTDB write failed', method, path, err);
        reject(err);
      }
    };
    xhr.ontimeout = () => {
      const err = new Error(`RTDB ${method} timed out`);
      lastSyncWriteError = err.message;
      console.warn('Famhub RTDB write failed', method, path, err);
      reject(err);
    };
    xhr.onerror = () => {
      const err = new Error(`RTDB ${method} network error`);
      lastSyncWriteError = err.message;
      console.warn('Famhub RTDB write failed', method, path, err);
      reject(err);
    };
    xhr.send(method === 'DELETE' ? null : JSON.stringify(body));
  });
}

function schedulePublishTabletState() {
  if (!hubSyncReady || isRemoteView() || !getSyncKey() || syncApplyingRemote) return;
  if (schedulePublishTabletState.timer) clearTimeout(schedulePublishTabletState.timer);
  schedulePublishTabletState.timer = setTimeout(() => {
    schedulePublishTabletState.timer = null;
    publishTabletState();
  }, 80);
}

function currentTabletState() {
  const radio = typeof radioEl === 'function' ? radioEl() : document.getElementById('hub-radio');
  const playing = Boolean(radio && !radio.paused && (radioStatus === 'playing' || radioStatus === 'buffering'));
  return {
    artMode: Boolean(isArtMode),
    artTheme,
    radioPlaying: playing,
    radioStation: radioStationId,
    radioVolume: Math.round(radioVolume),
    radioMuted: Boolean(radioMuted),
    isSleeping: Boolean(isSleeping),
    version: APP_VERSION,
    radioNeedsTap: Boolean(radioNeedsTap),
    updatedAt: Date.now()
  };
}

async function publishTabletState(force) {
  if (!isWallReceiver() || !getSyncKey()) {
    lastSyncWriteError = `skipped: wall=${isWallReceiver()} remote=${isRemoteView()} key=${Boolean(getSyncKey())} force=${Boolean(force)}`;
    return null;
  }
  if (schedulePublishTabletState.timer) {
    clearTimeout(schedulePublishTabletState.timer);
    schedulePublishTabletState.timer = null;
  }
  const gen = ++publishGen;
  const job = publishTail.then(
    () => writeLatestTabletState(gen),
    () => writeLatestTabletState(gen)
  );
  publishTail = job.then(() => undefined, () => undefined);
  return job;
}

async function writeLatestTabletState(gen) {
  if (!isWallReceiver() || !getSyncKey()) return null;
  if (gen !== publishGen) return lastPublishState;
  const state = currentTabletState();
  remoteTabletState = state;
  await rtdbWrite('PUT', 'state', state);
  lastPublishAt = Date.now();
  lastPublishState = state;
  lastSyncWriteError = null;
  return state;
}

function startStateHeartbeat() {
  stopStateHeartbeat();
  if (!isWallReceiver() || !getSyncKey()) return;
  publishTabletState();
  syncStateTimer = setInterval(() => { publishTabletState(); }, SYNC_STATE_HEARTBEAT_MS);
}

function stopStateHeartbeat() {
  if (syncStateTimer) {
    clearInterval(syncStateTimer);
    syncStateTimer = null;
  }
}

function setSyncConnectionStatus(next) {
  if (syncStatus === next) {
    renderSyncSettings();
    return;
  }
  syncStatus = next;
  renderSyncSettings();
  renderRemoteControls();
}

function stopSyncConnection(options = {}) {
  if (!options.keepPoll) stopSyncPoll();
  if (syncReconnectTimer) {
    clearTimeout(syncReconnectTimer);
    syncReconnectTimer = null;
  }
  if (syncEventSource) {
    try { syncEventSource.close(); } catch (err) { /* ignore */ }
    syncEventSource = null;
  }
}


function stopSyncPoll() {
  stopHcRefresh();
  if (syncPollTimer) {
    clearInterval(syncPollTimer);
    syncPollTimer = null;
  }
}

async function pollRoomSnapshot() {
  if (!getSyncKey() || pollInFlight) return null;
  pollInFlight = true;
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (err) { /* ignore */ } }, 2500) : null;
  try {
    // Distinguish this one-shot GET from the EventSource URL so the poll
    // cannot hijack or stall behind the long-lived SSE connection.
    const base = roomUrl();
    if (!base) return null;
    // The room also holds /hc (Health Connect webhook history, which grows). Poll only the
    // small control keys by $key range (cmd,dismissed | state) so every 800ms poll stays tiny.
    const slice = (range) => fetch(`${base}?orderBy=%22%24key%22&${range}&ts=${Date.now()}`, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined });
    let room = null;
    try {
      const [resA, resB] = await Promise.all([slice('endAt=%22dismissed%22'), slice('startAt=%22s%22')]);
      if (resA.ok && resB.ok) room = Object.assign({}, await resA.json(), await resB.json());
    } catch (err) { room = null; }
    if (!room) {
      // Fallback if the ranged query is ever rejected: fetch just the three control keys one by one.
      const get = (name) => fetch(`${roomUrl(name)}?ts=${Date.now()}`, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined }).then((r) => (r.ok ? r.json() : null));
      const [cmd, dismissed, state] = await Promise.all([get('cmd'), get('dismissed'), get('state')]);
      room = {};
      if (cmd) room.cmd = cmd;
      if (dismissed) room.dismissed = dismissed;
      if (state) room.state = state;
    }
    lastPollAt = Date.now();
    if (room && typeof room === 'object') {
      if (isRemoteView() && room.state) applyRemoteTabletState(room.state);
      if (room.dismissed && typeof room.dismissed === 'object') applyDismissedMap(room.dismissed, true);
      // Never await command handling here: a publish inside handleRemoteCommand
      // must not deadlock the poll or exhaust the host connection pool.
      if (!isRemoteView() && room.cmd) handleRemoteCommand(room.cmd);
    }
    lastPollError = null;
    return room;
  } catch (err) {
    lastPollError = err && err.message ? err.message : String(err);
    return null;
  } finally {
    if (timer) clearTimeout(timer);
    pollInFlight = false;
  }
}

function startSyncPoll() {
  stopSyncPoll();
  if (!getSyncKey()) return;
  pollRoomSnapshot().catch(() => {});
  startHcRefresh();
  syncPollTimer = setInterval(() => { pollRoomSnapshot().catch(() => {}); }, 800);
}

function startSyncConnection() {
  stopSyncConnection({ keepPoll: true });
  if (!getSyncKey()) {
    setSyncConnectionStatus('off');
    return;
  }
  const url = roomUrl();
  if (!url || typeof EventSource !== 'function') {
    setSyncConnectionStatus('off');
    return;
  }
  setSyncConnectionStatus(syncStatus === 'connected' ? 'connected' : 'reconnecting');
  if (!syncPollTimer) startSyncPoll();
  const source = new EventSource(url);
  syncEventSource = source;
  const onEvent = (isPatch) => (event) => {
    let payload = null;
    try { payload = JSON.parse(event.data); } catch (err) { return; }
    setSyncConnectionStatus('connected');
    handleRoomEvent(payload && payload.path, payload && payload.data, isPatch);
  };
  source.addEventListener('put', onEvent(false));
  source.addEventListener('patch', onEvent(true));
  source.addEventListener('message', onEvent(false));
  source.onerror = () => {
    if (!getSyncKey()) return;
    setSyncConnectionStatus('reconnecting');
    if (source.readyState === EventSource.CLOSED) {
      if (syncReconnectTimer) clearTimeout(syncReconnectTimer);
      syncReconnectTimer = setTimeout(() => {
        syncReconnectTimer = null;
        if (getSyncKey()) startSyncConnection();
      }, 1500);
    }
  };
}

function assignPath(target, path, value) {
  if (!path || path === '/') return value;
  const parts = path.split('/').filter(Boolean);
  const root = (target && typeof target === 'object') ? { ...target } : {};
  let cursor = root;
  parts.forEach((part, index) => {
    if (index === parts.length - 1) {
      if (value == null) delete cursor[part];
      else cursor[part] = value;
    } else {
      const next = (cursor[part] && typeof cursor[part] === 'object') ? { ...cursor[part] } : {};
      cursor[part] = next;
      cursor = next;
    }
  });
  return root;
}

function handleRoomEvent(path, data, isPatch) {
  let p = !path || path === '/' ? '/' : String(path);
  if (p !== '/' && p.charAt(0) !== '/') p = `/${p}`;
  lastRoomEvents.push({ path: p, isPatch: Boolean(isPatch), at: Date.now(), keys: data && typeof data === 'object' ? Object.keys(data) : data, artTheme: data && data.artTheme, cmdType: data && data.type, cmdTheme: data && data.payload && data.payload.theme });
  if (lastRoomEvents.length > 30) lastRoomEvents.shift();
  if (p === '/') {
    if (isPatch && data && typeof data === 'object') {
      if ('dismissed' in data) applyDismissedMap(data.dismissed, true);
      if ('state' in data) applyRemoteTabletState(data.state);
      if ('cmd' in data) handleRemoteCommand(data.cmd);
      if ('hc' in data && !isRemoteView()) setHcRoot(data.hc);
    } else {
      const room = data && typeof data === 'object' ? data : {};
      if (room.dismissed && typeof room.dismissed === 'object' && Object.keys(room.dismissed).length) {
        applyDismissedMap(room.dismissed, false);
      } else if (dismissedCount()) {
        rtdbWrite('PUT', 'dismissed', dismissedMap).catch(() => {});
      } else {
        applyDismissedMap({}, false);
      }
      applyRemoteTabletState(room.state || null);
      handleRemoteCommand(room.cmd || null);
      if (!isRemoteView()) setHcRoot(room.hc || null);
    }
    return;
  }
  if (p === '/hc' || p.startsWith('/hc/')) {
    if (!isRemoteView()) applyHcEvent(p.slice(3), data, isPatch);
    return;
  }
  if (p === '/dismissed') {
    applyDismissedMap(data || {}, false);
    return;
  }
  if (p.startsWith('/dismissed/')) {
    const key = p.slice('/dismissed/'.length);
    if (data == null) {
      delete dismissedMap[key];
      persistDismissedMap();
      rerenderDismissedViews();
    } else {
      applyDismissedMap({ [key]: data }, true);
    }
    return;
  }
  if (p === '/state' || p.startsWith('/state/')) {
    if (p === '/state') applyRemoteTabletState(data);
    else applyRemoteTabletState(assignPath(remoteTabletState, p.slice('/state'.length), data));
    return;
  }
  if (p === '/cmd') {
    handleRemoteCommand(data);
  }
}

function applyRemoteTabletState(state) {
  if (!state || typeof state !== 'object') {
    if (!remoteTabletState) remoteTabletState = null;
    renderRemoteControls();
    return;
  }
  const incoming = Number(state.updatedAt) || 0;
  const current = (remoteTabletState && Number(remoteTabletState.updatedAt)) || 0;
  // Ignore stale snapshots (a poll started before a newer SSE event must not roll back live UI).
  if (remoteTabletState && incoming && current && incoming < current) return;
  remoteTabletState = state;
  renderRemoteControls();
}

async function handleRemoteCommand(cmd) {
  if (isRemoteView() || !isWallReceiver()) return;
  if (!cmd || !cmd.id || !cmd.type) return;
  if (String(cmd.id) === String(lastHandledCmdId)) return;
  const ts = Number(cmd.ts) || 0;
  if (!ts || Date.now() - ts > SYNC_CMD_MAX_AGE_MS) return;
  lastHandledCmdId = String(cmd.id);
  try { localStorage.setItem(LAST_CMD_STORAGE, lastHandledCmdId); } catch (err) { /* ignore */ }
  const payload = cmd.payload || {};
  syncApplyingRemote = true;
  try {
    if (cmd.type === 'art_mode') {
      setArtMode(Boolean(payload.enabled));
    } else if (cmd.type === 'art_theme') {
      setArtTheme(payload.theme, { enterArt: true, fresh: true });
    } else if (cmd.type === 'radio') {
      if (payload.action === 'stop') stopRadio();
      else if (payload.action === 'station' && payload.station) selectRadioStation(payload.station);
      else playRadio();
    } else if (cmd.type === 'radioVolume') {
      const opts = typeof payload.muted === 'boolean' ? { muted: payload.muted } : {};
      setRadioVolume(payload.value, opts);
    } else if (cmd.type === 'radioMute') {
      setRadioMuted(typeof payload.muted === 'boolean' ? payload.muted : undefined);
    } else if (cmd.type === 'daily_word') {
      if (payload.action === 'close') closeDailyWordVideo();
      else await openDailyWordVideo();
    } else if (cmd.type === 'sleep') {
      if (payload.sleeping) enterSleep();
      else wakeFromSleep();
    } else if (cmd.type === 'refresh') {
      if (payload.action === 'update') await refreshAppUpdate({ reload: true });
      else await loadRemoteData();
    }
  } catch (err) {
    console.warn('Famhub remote command failed', cmd.type, err);
  } finally {
    syncApplyingRemote = false;
    const entry = { type: cmd.type, theme: artTheme, artMode: Boolean(isArtMode), at: Date.now() };
    try {
      await publishTabletState(true);
      entry.published = true;
      entry.lastPublishAt = lastPublishAt;
      entry.publishTheme = lastPublishState && lastPublishState.artTheme;
    } catch (err) {
      entry.published = false;
      entry.error = err && err.message ? err.message : String(err);
    }
    lastCommandLog.push(entry);
    if (lastCommandLog.length > 20) lastCommandLog.shift();
  }
}

async function sendRemoteCommand(type, payload) {
  if (!getSyncKey()) throw new Error('No sync key');
  const cmd = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    type,
    payload: payload || {},
    ts: Date.now()
  };
  await rtdbWrite('PUT', 'cmd', cmd);
  return cmd;
}

async function dismissItem(key) {
  if (!key) return dismissedMap;
  dismissedMap[key] = Date.now();
  persistDismissedMap();
  rerenderDismissedViews();
  if (getSyncKey()) {
    try { await rtdbWrite('PUT', `dismissed/${encodeURIComponent(key)}`, dismissedMap[key]); } catch (err) { /* retry on next connect snapshot */ }
  }
  return dismissedMap;
}

async function restoreAllDismissed() {
  dismissedMap = {};
  persistDismissedMap();
  rerenderDismissedViews();
  if (getSyncKey()) {
    try { await rtdbWrite('PUT', 'dismissed', null); } catch (err) { /* ignore */ }
  }
  return dismissedMap;
}

function syncStatusLabel() {
  if (!getSyncKey()) return 'Off';
  if (syncStatus === 'connected') return 'Connected';
  if (syncStatus === 'reconnecting') return 'Reconnecting';
  return 'Off';
}

function drawSyncQr(text) {
  const canvas = document.getElementById('sync-qr-canvas');
  const wrap = document.getElementById('settings-sync-qr-wrap');
  if (!canvas || !wrap) return false;
  if (!text || typeof qrcode !== 'function') {
    wrap.hidden = true;
    return false;
  }
  try {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    const pad = 2;
    const scale = Math.max(3, Math.floor(168 / (n + pad * 2)));
    const size = (n + pad * 2) * scale;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#111111';
    for (let r = 0; r < n; r += 1) {
      for (let c = 0; c < n; c += 1) {
        if (qr.isDark(r, c)) ctx.fillRect((c + pad) * scale, (r + pad) * scale, scale, scale);
      }
    }
    wrap.hidden = false;
    return n > 0;
  } catch (err) {
    wrap.hidden = true;
    return false;
  }
}

function renderSyncSettings() {
  const status = document.getElementById('settings-sync-status');
  const keyEl = document.getElementById('settings-sync-key');
  const enable = document.getElementById('btn-sync-enable');
  const key = getSyncKey();
  if (status) {
    status.textContent = syncStatusLabel();
    status.classList.toggle('is-on', syncStatus === 'connected');
    status.classList.toggle('is-wait', syncStatus === 'reconnecting');
  }
  if (keyEl) keyEl.textContent = key ? maskSyncKey(key) : 'No key';
  if (enable) enable.hidden = Boolean(key);
  const copyHcBtn = document.getElementById('btn-sync-copy-hc');
  if (copyHcBtn) copyHcBtn.hidden = !key;
  const wallToggle = document.getElementById('wall-receiver-toggle');
  if (wallToggle) wallToggle.checked = isWallReceiver();
  if (key) drawSyncQr(remoteLinkForKey(key));
  else {
    const wrap = document.getElementById('settings-sync-qr-wrap');
    if (wrap) wrap.hidden = true;
  }
}

async function enableSyncAndGenerateKey() {
  if (!getSyncKey()) persistSyncKey(generateSyncKey());
  renderSyncSettings();
  startSyncConnection();
  startSyncPoll();
  startStateHeartbeat();
  return getSyncKey();
}

async function useExistingSyncKey(raw) {
  const key = String(raw || '').trim();
  if (!isValidSyncKey(key)) return '';
  persistSyncKey(key);
  renderSyncSettings();
  startSyncConnection();
  startSyncPoll();
  if (!isRemoteView()) startStateHeartbeat();
  renderRemoteControls();
  return key;
}

function resetSyncKey() {
  stopStateHeartbeat();
  stopSyncConnection();
  persistSyncKey('');
  setSyncConnectionStatus('off');
  renderRemoteControls();
  renderSyncSettings();
}

async function copyTextToClipboard(text) {
  if (!text) return false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (err) { /* fall through */ }
  try {
    const input = document.createElement('textarea');
    input.value = text;
    input.setAttribute('readonly', '');
    input.style.position = 'fixed';
    input.style.left = '-9999px';
    document.body.appendChild(input);
    input.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(input);
    return ok;
  } catch (err) {
    return false;
  }
}

function tabletLiveStatus(state) {
  const updatedAt = state && Number(state.updatedAt);
  if (!updatedAt || Date.now() - updatedAt > SYNC_ONLINE_MS) return 'offline';
  if (state.isSleeping) return 'sleeping';
  return 'online';
}

function artThemeList() {
  const list = THEME_ORDER.slice();
  if (!list.some((row) => row[0] === 'personal')) list.push(['personal', 'Personal']);
  return list;
}

function renderRemoteControls() {
  const root = document.getElementById('remote-root');
  if (!root) return;
  const pair = document.getElementById('remote-pair');
  const controls = document.getElementById('remote-controls');
  const status = document.getElementById('remote-status');
  const statusLabel = document.getElementById('remote-status-label');
  const remote = isRemoteView();
  root.hidden = !remote;
  document.documentElement.classList.toggle('is-remote', remote);
  document.body.classList.toggle('is-remote', remote);
  if (!remote) return;
  const key = getSyncKey();
  if (pair) pair.hidden = Boolean(key);
  if (controls) controls.hidden = !key;
  const state = remoteTabletState || {};
  const live = key ? tabletLiveStatus(state) : 'offline';
  if (status) {
    status.classList.remove('is-online', 'is-sleeping', 'is-offline');
    status.classList.add(`is-${live}`);
  }
  if (statusLabel) {
    statusLabel.textContent = live === 'online' ? 'Online' : live === 'sleeping' ? 'Sleeping' : 'Offline';
  }
  const themeGrid = document.getElementById('remote-theme-grid');
  if (themeGrid && !themeGrid.childElementCount) {
    artThemeList().forEach(([id, label]) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'remote-chip';
      btn.dataset.theme = id;
      btn.textContent = label;
      btn.addEventListener('click', () => sendRemoteCommand('art_theme', { theme: id }));
      themeGrid.appendChild(btn);
    });
  }
  if (themeGrid) {
    themeGrid.querySelectorAll('[data-theme]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.theme === state.artTheme);
    });
  }
  const stationGrid = document.getElementById('remote-station-grid');
  if (stationGrid && !stationGrid.childElementCount) {
    RADIO_STATIONS.forEach((station) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'remote-chip';
      btn.dataset.station = station.id;
      btn.textContent = station.label;
      btn.addEventListener('click', () => sendRemoteCommand('radio', { action: 'station', station: station.id }));
      stationGrid.appendChild(btn);
    });
  }
  if (stationGrid) {
    stationGrid.querySelectorAll('[data-station]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.station === state.radioStation);
    });
  }
  const artOn = document.getElementById('btn-remote-art-on');
  const artOff = document.getElementById('btn-remote-art-off');
  if (artOn) artOn.classList.toggle('is-active', state.artMode === true);
  if (artOff) artOff.classList.toggle('is-active', state.artMode === false);
  const play = document.getElementById('btn-remote-radio-play');
  const stop = document.getElementById('btn-remote-radio-stop');
  if (play) play.classList.toggle('is-active', state.radioPlaying === true);
  if (stop) stop.classList.toggle('is-active', state.radioPlaying === false);
  const unlockNote = document.getElementById('remote-radio-unlock');
  if (unlockNote) unlockNote.hidden = !state.radioNeedsTap;
  renderRemoteVolume(state);
  const count = document.getElementById('remote-dismissed-count');
  if (count) {
    const n = dismissedCount();
    count.textContent = n === 1 ? '1 dismissed item' : `${n} dismissed items`;
  }
}

// --- Phone remote volume (throttled sends, no state overwrite while dragging) ---
const REMOTE_VOLUME_THROTTLE_MS = 150;
const REMOTE_VOLUME_COOLDOWN_MS = 400;
const remoteVolumeUi = { dragging: false, holdUntil: 0, value: null, muted: null, lastSentAt: 0, timer: null, pending: null };

function remoteVolumeLocked() {
  return remoteVolumeUi.dragging || Date.now() < remoteVolumeUi.holdUntil;
}

function paintRemoteVolume(value, muted) {
  const slider = document.getElementById('remote-radio-volume');
  const readout = document.getElementById('remote-radio-volume-readout');
  const muteBtn = document.getElementById('btn-remote-radio-mute');
  const v = clampRadioVolume(value, RADIO_VOLUME_DEFAULT);
  if (slider && !remoteVolumeUi.dragging && slider.value !== String(v)) slider.value = String(v);
  if (slider) {
    slider.style.setProperty('--fill', `${v}%`);
    slider.classList.toggle('is-muted', Boolean(muted));
    slider.setAttribute('aria-valuetext', muted ? 'Muted' : `${v}%`);
  }
  if (readout) readout.textContent = muted ? 'Muted' : `${v}%`;
  if (muteBtn) {
    muteBtn.classList.toggle('is-muted', Boolean(muted));
    muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    muteBtn.setAttribute('aria-label', muted ? 'Unmute tablet radio' : 'Mute tablet radio');
  }
}

function renderRemoteVolume(state) {
  if (remoteVolumeLocked()) return;
  const value = state && Number.isFinite(Number(state.radioVolume)) ? Number(state.radioVolume) : (remoteVolumeUi.value ?? RADIO_VOLUME_DEFAULT);
  const muted = state && typeof state.radioMuted === 'boolean' ? state.radioMuted : Boolean(remoteVolumeUi.muted);
  remoteVolumeUi.value = clampRadioVolume(value);
  remoteVolumeUi.muted = muted;
  paintRemoteVolume(remoteVolumeUi.value, muted);
}

function sendRemoteVolumeNow(value) {
  if (remoteVolumeUi.timer) { clearTimeout(remoteVolumeUi.timer); remoteVolumeUi.timer = null; }
  remoteVolumeUi.pending = null;
  remoteVolumeUi.lastSentAt = Date.now();
  const v = clampRadioVolume(value);
  return sendRemoteCommand('radioVolume', { value: v }).catch((err) => { console.warn('Famhub remote volume failed', err); });
}

function queueRemoteVolume(value) {
  remoteVolumeUi.pending = clampRadioVolume(value);
  const wait = REMOTE_VOLUME_THROTTLE_MS - (Date.now() - remoteVolumeUi.lastSentAt);
  if (wait <= 0) { sendRemoteVolumeNow(remoteVolumeUi.pending); return; }
  if (!remoteVolumeUi.timer) {
    remoteVolumeUi.timer = setTimeout(() => {
      remoteVolumeUi.timer = null;
      if (remoteVolumeUi.pending != null) sendRemoteVolumeNow(remoteVolumeUi.pending);
    }, wait);
  }
}

function bindRemoteVolume() {
  const slider = document.getElementById('remote-radio-volume');
  const muteBtn = document.getElementById('btn-remote-radio-mute');
  if (slider) {
    const start = () => { remoteVolumeUi.dragging = true; };
    const end = () => {
      if (!remoteVolumeUi.dragging) return;
      remoteVolumeUi.dragging = false;
      remoteVolumeUi.holdUntil = Date.now() + REMOTE_VOLUME_COOLDOWN_MS;
    };
    slider.addEventListener('pointerdown', start);
    slider.addEventListener('touchstart', start, { passive: true });
    ['pointerup', 'pointercancel', 'touchend', 'touchcancel', 'blur'].forEach((type) => slider.addEventListener(type, end));
    slider.addEventListener('input', () => {
      const v = clampRadioVolume(slider.value);
      remoteVolumeUi.value = v;
      if (v > 0) remoteVolumeUi.muted = false;
      remoteVolumeUi.holdUntil = Date.now() + REMOTE_VOLUME_COOLDOWN_MS;
      paintRemoteVolume(v, remoteVolumeUi.muted);
      queueRemoteVolume(v);
    });
    slider.addEventListener('change', () => {
      const v = clampRadioVolume(slider.value);
      remoteVolumeUi.value = v;
      remoteVolumeUi.holdUntil = Date.now() + REMOTE_VOLUME_COOLDOWN_MS;
      sendRemoteVolumeNow(v);
    });
  }
  if (muteBtn) {
    muteBtn.addEventListener('click', (e) => {
      e.preventDefault();
      const next = !remoteVolumeUi.muted;
      remoteVolumeUi.muted = next;
      remoteVolumeUi.holdUntil = Date.now() + REMOTE_VOLUME_COOLDOWN_MS;
      paintRemoteVolume(remoteVolumeUi.value ?? RADIO_VOLUME_DEFAULT, next);
      sendRemoteCommand('radioMute', { muted: next }).catch((err) => { console.warn('Famhub remote mute failed', err); });
    });
  }
  paintRemoteVolume(remoteVolumeUi.value ?? RADIO_VOLUME_DEFAULT, Boolean(remoteVolumeUi.muted));
}

function bindRemoteControls() {
  bindRemoteVolume();
  const on = (id, fn) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', (e) => { e.preventDefault(); fn(); });
  };
  on('btn-remote-wake', () => sendRemoteCommand('sleep', { sleeping: false }));
  on('btn-remote-sleep', () => sendRemoteCommand('sleep', { sleeping: true }));
  on('btn-remote-art-on', () => sendRemoteCommand('art_mode', { enabled: true }));
  on('btn-remote-art-off', () => sendRemoteCommand('art_mode', { enabled: false }));
  const hcBtn = document.getElementById('btn-remote-copy-hc');
  if (hcBtn) hcBtn.addEventListener('click', (e) => { e.preventDefault(); copyHealthWebhook(hcBtn); });
  on('btn-remote-radio-play', () => sendRemoteCommand('radio', { action: 'play' }));
  on('btn-remote-radio-stop', () => sendRemoteCommand('radio', { action: 'stop' }));
  on('btn-remote-daily-open', () => sendRemoteCommand('daily_word', { action: 'open' }));
  on('btn-remote-daily-close', () => sendRemoteCommand('daily_word', { action: 'close' }));
  on('btn-remote-refresh', () => sendRemoteCommand('refresh', { action: 'data' }));
  on('btn-remote-update', () => sendRemoteCommand('refresh', { action: 'update' }));
  on('btn-remote-restore', () => restoreAllDismissed());
  on('btn-remote-reload', () => { refreshRemoteApp(); });
  const form = document.getElementById('remote-pair-form');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('remote-pair-input');
      useExistingSyncKey(input && input.value);
    });
  }
}

function initSyncSettings() {
  const enable = document.getElementById('btn-sync-enable');
  if (enable) enable.addEventListener('click', (e) => { e.preventDefault(); enableSyncAndGenerateKey(); });
  const reset = document.getElementById('btn-sync-reset');
  if (reset) reset.addEventListener('click', (e) => { e.preventDefault(); resetSyncKey(); });
  const copyKey = document.getElementById('btn-sync-copy-key');
  if (copyKey) copyKey.addEventListener('click', (e) => { e.preventDefault(); copyTextToClipboard(getSyncKey()); });
  const copyHc = document.getElementById('btn-sync-copy-hc');
  if (copyHc) copyHc.addEventListener('click', (e) => { e.preventDefault(); copyHealthWebhook(copyHc); });
  const copyLink = document.getElementById('btn-sync-copy-link');
  if (copyLink) copyLink.addEventListener('click', (e) => {
    e.preventDefault();
    const key = getSyncKey();
    if (key) copyTextToClipboard(remoteLinkForKey(key));
  });
  const form = document.getElementById('sync-key-form');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('sync-key-input');
      useExistingSyncKey(input && input.value);
    });
  }
  const wallToggle = document.getElementById('wall-receiver-toggle');
  if (wallToggle) {
    wallToggle.addEventListener('change', () => {
      setWallReceiver(Boolean(wallToggle.checked));
    });
  }
}

function initHubSync() {
  consumeHashSyncKey();
  hubSyncReady = true;
  bindRemoteControls();
  initSyncSettings();
  renderRemoteControls();
  renderSyncSettings();
  bindWallAudioUnlock();
  if (isRemoteView() || !isWallReceiver()) silenceLocalMedia();
  if (getSyncKey()) {
    startSyncConnection();
    startSyncPoll();
    if (isWallReceiver()) startStateHeartbeat();
  }
  window.addEventListener('hashchange', () => {
    consumeHashSyncKey();
    renderRemoteControls();
    renderSyncSettings();
    if (isRemoteView() || !isWallReceiver()) {
      silenceLocalMedia();
      stopStateHeartbeat();
    } else if (getSyncKey()) {
      startSyncPoll();
      startStateHeartbeat();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (!isWallReceiver() || !getSyncKey()) return;
    publishTabletState(true);
  });
}

function attachTestHook() {
  try {
    if (!new URLSearchParams(window.location.search).has('hubtest')) return;
  } catch (err) {
    return;
  }
  window.__famhubTest = {
    enterSleep,
    wakeFromSleep,
    isRemoteView,
    remoteLinkForKey,
    isWallReceiver,
    setWallReceiver,
    shouldPlayLocalMedia,
    silenceLocalMedia,
    unlockRadioAudio,
    playRadio,
    startRadioSource,
    playChefClip,
    playChefAnnouncement,
    openDailyWordVideo,
    handleRemoteCommand,
    getRadioNeedsTap: () => Boolean(radioNeedsTap),
    getRadioUnlocked: () => Boolean(radioUnlocked),
    markRadioNeedsTap,
    clearRadioNeedsTap,
    getSyncKey,
    enableSyncAndGenerateKey,
    useExistingSyncKey,
    resetSyncKey,
    startSyncConnection,
    stopSyncConnection,
    publishTabletState,
    pollRoomSnapshot,
    sendRemoteCommand,
    dismissItem,
    restoreAllDismissed,
    dismissedCount,
    getDismissedMap: () => ({ ...dismissedMap }),
    getSyncStatus: () => ({ status: syncStatus, label: syncStatusLabel(), key: getSyncKey(), remote: isRemoteView() }),
    getRemoteTabletState: () => remoteTabletState,
    getLastRoomEvents: () => lastRoomEvents.slice(),
    getPublishDebug: () => ({ lastPublishAt, lastSyncWriteError, lastPublishState, lastCommandLog, heartbeatOn: Boolean(syncStateTimer), pollOn: Boolean(syncPollTimer), lastPollAt, lastPollError }),
    FIREBASE_DB_URL,
    startPresence,
    stopPresence,
    requestWakeLock,
    releaseWakeLock,
    schedulePresenceRestart,
    ensurePresenceStream,
    setPresenceEnabledForTest: (on) => { presenceEnabled = Boolean(on); },
    setWakeLockSentinelForTest: (sentinel) => { wakeLockSentinel = sentinel || null; },
    getPresenceProbe: () => ({
      enabled: presenceEnabled,
      status: presenceStatus,
      statusLabel: PRESENCE_STATUS_LABELS[presenceStatus] || PRESENCE_STATUS_LABELS.off,
      sleeping: isSleeping,
      wakeLockHeld: Boolean(wakeLockSentinel),
      videoMounted: Boolean(presenceVideo && presenceVideo.isConnected),
      videoClass: presenceVideo ? presenceVideo.className : '',
      trackState: (presenceStream && presenceStream.getTracks()[0] && presenceStream.getTracks()[0].readyState) || null
    }),
    startBreather,
    endBreather,
    swapColumns,
    setArtMode,
    toggleArtMode,
    analyzeMotion,
    observeGesture,
    createGestureState,
    frameStats,
    isCoveredFrame,
    handlePresenceSample,
    notePresenceActivity,
    jumpSlide,
    jumpToSlideName,
    openTimerOverlay,
    closeTimerOverlay,
    startTimer,
    pauseTimer,
    resetTimer,
    onTimerFinished,
    openMenuEditor,
    playKitchenView,
    openMenuView,
    closeMenuView,
    detectMenuLanguage,
    announceMenuSpeech,
    testChefVoice,
    pickItalianVoice,
    scoreItalianVoice,
    listItalianVoices,
    cleanMenuSpeechItem,
    menuAnnouncementText,
    getChefVoiceSettings,
    saveChefVoiceSettings,
    playChefClip,
    playChefAnnouncement,
    playMealAnnouncement,
    checkMealAnnouncements,
    mealAnnouncementDue,
    chefClipUrl,
    getTodaysMeals,
    saveMenuMeals,
    saveMenuItems,
    getMealTimes,
    setMealTimes,
    isChefAnnounceEnabled,
    setChefAnnounceEnabled,
    isMealAnnounceEnabled,
    setMealAnnounceEnabled,
    getMealAnnounceSlots,
    todayYmd,
    loadDailyWordCatalog,
    prefetchDailyCaptions,
    readChefAnnounced,
    writeChefAnnounced,
    parseGvizResponse,
    extractSheetMenuRows,
    applySheetMenuRows,
    normalizeMealSlot,
    displayPhotoCaption,
    isRawPhotoName,
    openSettings,
    closeSettings,
    isSettingsOpen,
    refreshAppUpdate,
    clearDailyVideoCache,
    renderSettingsStorage,
    APP_VERSION,
    setArtTheme,
    photoList,
    getDailyWordEntry,
    dailyWordIndex,
    openDailyWordVideo,
    closeDailyWordVideo,
    getDailyCaptionMode,
    setDailyCaptionMode,
    cycleDailyCaptionMode,
    applyDailyCaptionMode,
    DAILY_CC_KEY,
    DAILY_CC_MODES,
    DAILY_WORD_VIDEOS,
    renderDailyWord,
    syncDailyVideoCache,
    addLocalPhotos,
    clearLocalPhotos,
    closeHubMenus,
    toggleHubMenu,
    getPhotoMetrics,
    setPhoto,
    toggleFlyout,
    closeFlyout,
    openNamedFlyout,
    setCalendarView,
    shiftCalendar,
    goCalendarToday,
    renderCalendarFlyout,
    renderWorldClock,
    renderHourlyForecast,
    renderRainHeadsUp,
    playRadio,
    pauseRadio,
    stopRadio,
    toggleRadioPlayback,
    selectRadioStation,
    playNextCountryTrack,
    setRadioVolume,
    setRadioMuted,
    computeActivity,
    renderActivity,
    setHcRoot,
    applyHcEvent,
    healthWebhookUrl,
    getHcRoot: () => hcRoot,
    radioOutputVolume,
    currentTabletState,
    applyRemoteTabletState,
    getRemoteVolumeUi: () => ({ ...remoteVolumeUi }),
    addLocalAudio,
    clearLocalAudio,
    setWeatherData: (data) => {
      weatherData = data;
      renderWeather();
      if (openFlyout === 'weather') renderHourlyForecast();
    },
    getState: () => ({
      isArtMode,
      isMenuView,
      radioStationId,
      radioStatus,
      radioMode,
      radioVolume,
      radioMuted,
      radioUsingBackup,
      countryTrack: (currentCountryTrack() || {}).title || '',
      countryTrackUrl: (currentCountryTrack() || {}).url || '',
      countryTrackId: (currentCountryTrack() || {}).id || '',
      radioSrc: (document.getElementById('hub-radio') || {}).currentSrc || (document.getElementById('hub-radio') || {}).src || '',
      localAudioCount: localAudioTracks.length,
      rainAlert,
      openFlyout,
      calendarView,
      calendarCursorYmd,
      calendarSelectedYmd,
      isSleeping,
      isBreathing,
      columnShift,
      spotlightIdx,
      photoIdx,
      artTheme,
      dailyWord: getDailyWordEntry(),
      dailyWordReady,
      dailyVideoCacheState,
      dailyVideoOpen: Boolean(document.getElementById('daily-video-overlay') && !document.getElementById('daily-video-overlay').hidden),
      presenceEnabled,
      presenceStatus,
      isRemote: isRemoteView(),
      isWallReceiver: isWallReceiver(),
      radioNeedsTap: Boolean(radioNeedsTap),
      radioUnlocked: Boolean(radioUnlocked),
      radioPaused: (() => { const a = document.getElementById('hub-radio'); return !a || a.paused; })(),
      syncStatus,
      syncKeyPresent: Boolean(getSyncKey()),
      dismissedCount: dismissedCount(),
      artMode: Boolean(isArtMode),
      radioStatus,
      radioStationId,
      presenceStatusLabel: PRESENCE_STATUS_LABELS[presenceStatus] || PRESENCE_STATUS_LABELS.off,
      presenceVideoMounted: Boolean(presenceVideo && presenceVideo.isConnected),
      wakeLockHeld: Boolean(wakeLockSentinel),
      appVersion: APP_VERSION,
      captionMode: getDailyCaptionMode(),
      settingsOpen: isSettingsOpen(),
      chefVoice: getChefVoiceSettings(),
      slideIdx,
      weatherConfig,
      weatherData,
      countdowns,
      routines,
      menuItems: getTodaysMenuItems(),
      meals: getTodaysMeals(),
      mealTimes: getMealTimes(),
      chefAnnounceEnabled: isChefAnnounceEnabled(),
      mealAnnounceSlots: getMealAnnounceSlots(),
      lastChefClip,
      highlightedMeal,
      menuLanguage: detectMenuLanguage(getTodaysMenuItems().join(' ')),
      timerRunning,
      timerDone,
      timerRemainingMs,
      dataUpdatedAt,
      albumCount: albumPhotos.length,
      localCount: localPhotos.length,
      personalCount: personalPhotoList().length
    })
  };
}

// --- EVENT LISTENERS & INIT ---
const nextPhotoBtn = document.getElementById('btn-next-photo');
if (nextPhotoBtn) nextPhotoBtn.onclick = () => setPhoto(photoIdx + 1);
const nextQuoteBtn = document.getElementById('btn-next-quote');
if (nextQuoteBtn) nextQuoteBtn.onclick = () => setQuote(quoteIdx + 1);

const taskFormEl = document.getElementById('task-form');
if (taskFormEl) taskFormEl.onsubmit = (e) => {
  e.preventDefault();
  const input = document.getElementById('task-input');
  if (!input.value.trim()) return;
  tasks.unshift({ id: Date.now(), text: input.value.trim(), done: false });
  input.value = '';
  saveTasks();
};

const clearDoneBtn = document.getElementById('btn-clear-done');
if (clearDoneBtn) clearDoneBtn.onclick = () => {
  tasks = tasks.filter(t => !t.done);
  saveTasks();
};

const modal = document.getElementById('event-modal');
const addEventBtn = document.getElementById('btn-add-event');
if (addEventBtn) addEventBtn.onclick = () => {
  document.getElementById('event-date').value = new Date().toISOString().split('T')[0];
  modal.showModal();
};
const cancelEventBtn = document.getElementById('btn-cancel-event');
if (cancelEventBtn) cancelEventBtn.onclick = () => modal.close();

const eventFormEl = document.getElementById('event-form');
if (eventFormEl) eventFormEl.onsubmit = (e) => {
  e.preventDefault();
  events.push({
    id: Date.now(),
    date: document.getElementById('event-date').value,
    time: document.getElementById('event-time').value,
    title: document.getElementById('event-title').value.trim()
  });
  e.target.reset();
  modal.close();
  saveEvents();
};


// --- DAILY WORD (Jesus quote + one cached Bible video per day) ---
let dailyWordReady = false;
let dailyVideoCacheState = 'missing';
let dailyVideoObjectUrl = null;
let dailyVideoCacheTask = null;

function dailyWordIndex(ymd) {
  const date = ymd || todayYmd();
  const days = Math.round((ymdValue(date) - ymdValue(DAILY_WORD_ANCHOR)) / 86400000);
  const count = DAILY_WORD_VIDEOS.length || 1;
  return ((days % count) + count) % count;
}

function getDailyWordEntry(ymd) {
  return DAILY_WORD_VIDEOS[dailyWordIndex(ymd)] || DAILY_WORD_VIDEOS[0] || null;
}

function setDailyVideoCacheState(state) {
  dailyVideoCacheState = state === 'ready' || state === 'caching' ? state : 'missing';
  dailyWordReady = dailyVideoCacheState === 'ready';
  const card = document.getElementById('daily-word-card');
  const action = document.getElementById('daily-word-action');
  if (card) card.classList.toggle('is-ready', dailyWordReady);
  if (action) action.textContent = dailyWordReady ? '▶ Watch · Ready' : '▶ Watch';
  renderSettingsStorage();
}

function setDailyWordReady(ready) {
  if (ready) setDailyVideoCacheState('ready');
  else if (dailyVideoCacheState !== 'caching') setDailyVideoCacheState('missing');
}

function renderDailyWord() {
  const entry = getDailyWordEntry();
  const quote = document.getElementById('daily-word-quote');
  const ref = document.getElementById('daily-word-ref');
  const card = document.getElementById('daily-word-card');
  if (!entry) return entry;
  if (quote) quote.textContent = `“${entry.quote}”`;
  if (ref) ref.textContent = entry.reference;
  if (card) {
    card.dataset.reference = entry.reference;
    card.dataset.videoId = entry.id || '';
    card.setAttribute('aria-label', `Daily Word — ${entry.reference}. Watch today's Bible video`);
  }
  return entry;
}

async function purgeLegacyDailyVideoCaches() {
  if (!window.caches || typeof caches.delete !== 'function') return;
  try {
    await Promise.all((DAILY_VIDEO_CACHE_LEGACY || []).map((key) => caches.delete(key)));
  } catch (err) {
    // Legacy buckets can already be gone.
  }
}

async function syncDailyVideoCache() {
  if (!window.caches || typeof caches.open !== 'function') {
    setDailyVideoCacheState('missing');
    return null;
  }
  await purgeLegacyDailyVideoCaches();
  const entry = getDailyWordEntry();
  if (!entry || !entry.url) return null;
  prefetchDailyCaptions(entry);
  try {
    const cache = await caches.open(DAILY_VIDEO_CACHE);
    const keys = await cache.keys();
    await Promise.all(keys.filter((req) => req.url !== entry.url).map((req) => cache.delete(req)));
    const hit = await cache.match(entry.url);
    if (hit) {
      setDailyVideoCacheState('ready');
      return hit;
    }
    if (dailyVideoCacheTask) return dailyVideoCacheTask;
    setDailyVideoCacheState('caching');
    dailyVideoCacheTask = (async () => {
      try {
        const res = await fetch(entry.url, { mode: 'cors' });
        if (!res || !res.ok) throw new Error('Daily video fetch failed');
        await cache.put(entry.url, res.clone());
        setDailyVideoCacheState('ready');
        return res;
      } catch (err) {
        setDailyVideoCacheState('missing');
        return null;
      } finally {
        dailyVideoCacheTask = null;
      }
    })();
    return dailyVideoCacheTask;
  } catch (err) {
    setDailyVideoCacheState('missing');
    return null;
  }
}

function revokeDailyVideoUrl() {
  if (dailyVideoObjectUrl) {
    try { URL.revokeObjectURL(dailyVideoObjectUrl); } catch (err) { /* ignore */ }
    dailyVideoObjectUrl = null;
  }
}

function getDailyCaptionMode() {
  try {
    const raw = localStorage.getItem(DAILY_CC_KEY);
    if (raw === 'en' || raw === 'pt' || raw === 'off') return raw;
    if (raw === 'on' || raw === 'true' || raw === 'showing') return 'en';
    if (raw === 'false' || raw === 'hidden' || raw === 'disabled') return 'off';
  } catch (err) { /* ignore */ }
  return 'en';
}

function setDailyCaptionMode(mode) {
  const next = DAILY_CC_MODES.includes(mode) ? mode : 'en';
  try { localStorage.setItem(DAILY_CC_KEY, next); } catch (err) { /* ignore */ }
  applyDailyCaptionMode();
  renderDailyCaptionButton();
  return next;
}

function cycleDailyCaptionMode() {
  const cur = getDailyCaptionMode();
  const i = Math.max(0, DAILY_CC_MODES.indexOf(cur));
  return setDailyCaptionMode(DAILY_CC_MODES[(i + 1) % DAILY_CC_MODES.length]);
}

function dailyCaptionButtonLabel(mode) {
  if (mode === 'en') return 'CC: EN';
  if (mode === 'pt') return 'CC: PT';
  return 'CC: Off';
}

function renderDailyCaptionButton() {
  const btn = document.getElementById('btn-daily-video-cc');
  if (!btn) return;
  const mode = getDailyCaptionMode();
  btn.textContent = dailyCaptionButtonLabel(mode);
  btn.setAttribute('aria-pressed', mode === 'off' ? 'false' : 'true');
  btn.setAttribute('aria-label', mode === 'en'
    ? 'Closed captions: English'
    : mode === 'pt'
      ? 'Closed captions: Português'
      : 'Closed captions off');
}

function captionLangIs(track, code) {
  const lang = String(track && track.language || '').toLowerCase();
  if (code === 'en') return lang === 'en' || lang.startsWith('en-') || lang === 'eng';
  if (code === 'pt') return lang === 'pt' || lang.startsWith('pt-') || lang === 'por';
  return lang === code;
}

function applyDailyCaptionMode(video) {
  const el = video || document.getElementById('daily-video');
  if (!el || !el.textTracks) return getDailyCaptionMode();
  const mode = getDailyCaptionMode();
  const tracks = el.textTracks;
  for (let i = 0; i < tracks.length; i++) {
    // Load cues first; Android Chrome often ignores the default attribute alone.
    if (tracks[i].mode === 'disabled') tracks[i].mode = 'hidden';
  }
  for (let i = 0; i < tracks.length; i++) {
    const track = tracks[i];
    const show = (mode === 'en' && captionLangIs(track, 'en')) || (mode === 'pt' && captionLangIs(track, 'pt'));
    track.mode = show ? 'showing' : 'hidden';
  }
  renderDailyCaptionButton();
  return mode;
}

function clearDailyCaptionTracks(video) {
  const el = video || document.getElementById('daily-video');
  if (!el) return;
  el.querySelectorAll('track').forEach((tr) => tr.remove());
}

function attachDailyCaptionTracks(video, entry) {
  if (!video || !entry || !entry.id) return;
  clearDailyCaptionTracks(video);
  const makeTrack = (srclang, label, file) => {
    const track = document.createElement('track');
    track.kind = 'subtitles';
    track.srclang = srclang;
    track.label = label;
    track.src = dailyCaptionUrl(entry, file);
    return track;
  };
  video.appendChild(makeTrack('en', 'English', 'en'));
  video.appendChild(makeTrack('pt', 'Português', 'pt'));
  const apply = () => applyDailyCaptionMode(video);
  video.onloadedmetadata = apply;
  video.onplay = apply;
  apply();
  setTimeout(apply, 0);
  setTimeout(apply, 250);
}

async function openDailyWordVideo() {
  if (!shouldPlayLocalMedia()) return;
  const overlay = document.getElementById('daily-video-overlay');
  const video = document.getElementById('daily-video');
  const caption = document.getElementById('daily-video-caption');
  const entry = getDailyWordEntry();
  if (!overlay || !video || !entry) return;
  if (typeof stopRadio === 'function') stopRadio();
  if (typeof closeFlyout === 'function') closeFlyout();
  if (typeof closeHubMenus === 'function') closeHubMenus();
  if (typeof closeSettings === 'function') closeSettings();
  revokeDailyVideoUrl();
  if (caption) caption.textContent = `${entry.title} · ${entry.reference}`;
  overlay.hidden = false;
  document.body.classList.add('daily-video-open');
  let src = entry.url;
  try {
    if (window.caches && typeof caches.open === 'function') {
      const cache = await caches.open(DAILY_VIDEO_CACHE);
      const hit = await cache.match(entry.url);
      if (hit) {
        const blob = await hit.blob();
        dailyVideoObjectUrl = URL.createObjectURL(blob);
        src = dailyVideoObjectUrl;
        setDailyWordReady(true);
      }
    }
  } catch (err) {
    src = entry.url;
  }
  try { video.pause(); } catch (err) { /* ignore */ }
  video.removeAttribute('autoplay');
  clearDailyCaptionTracks(video);
  attachDailyCaptionTracks(video, entry);
  video.src = src;
  video.setAttribute('autoplay', '');
  const play = video.play();
  if (play && typeof play.then === 'function') play.catch(() => {});
}

function closeDailyWordVideo() {
  const overlay = document.getElementById('daily-video-overlay');
  const video = document.getElementById('daily-video');
  if (video) {
    try { video.pause(); } catch (err) { /* ignore */ }
    clearDailyCaptionTracks(video);
    try { video.removeAttribute('src'); video.load(); } catch (err) { /* ignore */ }
  }
  revokeDailyVideoUrl();
  if (overlay) overlay.hidden = true;
  document.body.classList.remove('daily-video-open');
}

async function initDailyWord() {
  try { await loadDailyWordCatalog(); } catch (err) { /* keep the dashboard running */ }
  renderDailyWord();
  syncDailyVideoCache();
  const card = document.getElementById('daily-word-card');
  if (card) {
    card.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openDailyWordVideo();
    });
  }
  renderDailyCaptionButton();
  const ccBtn = document.getElementById('btn-daily-video-cc');
  if (ccBtn) ccBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    cycleDailyCaptionMode();
  });
  const closeBtn = document.getElementById('btn-daily-video-close');
  if (closeBtn) closeBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    closeDailyWordVideo();
  });
  const backdrop = document.getElementById('daily-video-backdrop');
  if (backdrop) backdrop.addEventListener('click', () => closeDailyWordVideo());
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.getElementById('daily-video-overlay') && !document.getElementById('daily-video-overlay').hidden) {
      closeDailyWordVideo();
    }
  });
}

function isSettingsOpen() {
  const overlay = document.getElementById('settings-overlay');
  return Boolean(overlay && !overlay.hidden);
}

function renderAppVersion() {
  const badge = document.getElementById('app-version-badge');
  if (badge) badge.textContent = APP_VERSION;
  const label = document.getElementById('settings-app-version');
  if (label) label.textContent = `Famhub ${APP_VERSION}`;
}

function videoCacheStatusLabel() {
  if (dailyVideoCacheState === 'ready') return 'Ready';
  if (dailyVideoCacheState === 'caching') return 'Caching';
  return 'Not cached';
}

function renderSettingsStorage() {
  const photos = document.getElementById('settings-storage-photos');
  const audio = document.getElementById('settings-storage-audio');
  const video = document.getElementById('settings-storage-video');
  const photoCount = (typeof personalPhotoList === 'function') ? personalPhotoList().length : 0;
  const audioCount = Array.isArray(localAudioTracks) ? localAudioTracks.length : 0;
  if (photos) photos.textContent = `Local Photos: Personal (${photoCount})`;
  if (audio) audio.textContent = `Local MP3s: ${audioCount}`;
  if (video) video.textContent = `Today's Cached Video: ${videoCacheStatusLabel()}`;
}

function renderChefVoiceSettings() {
  const select = document.getElementById('chef-voice-select');
  const settings = getChefVoiceSettings();
  if (select) {
    const voices = listItalianVoices();
    const current = select.value || settings.voiceId || 'auto';
    select.innerHTML = '';
    const auto = document.createElement('option');
    auto.value = 'auto';
    auto.textContent = 'Auto (Best Male Italian)';
    select.appendChild(auto);
    voices.forEach((voice) => {
      const opt = document.createElement('option');
      opt.value = voice.voiceURI || voice.name;
      const local = voice.localService ? ' · Local' : '';
      opt.textContent = `${voice.name || voice.voiceURI}${local}`;
      select.appendChild(opt);
    });
    const valid = [auto.value, ...voices.map((voice) => voice.voiceURI || voice.name)];
    select.value = valid.includes(settings.voiceId) ? settings.voiceId : (valid.includes(current) ? current : 'auto');
  }
  document.querySelectorAll('[data-chef-pitch]').forEach((btn) => {
    btn.classList.toggle('is-active', Number(btn.dataset.chefPitch) === settings.pitch);
  });
  document.querySelectorAll('[data-chef-rate]').forEach((btn) => {
    btn.classList.toggle('is-active', Number(btn.dataset.chefRate) === settings.rate);
  });
}

function closeSettings() {
  const overlay = document.getElementById('settings-overlay');
  const btn = document.getElementById('btn-settings');
  if (overlay) overlay.hidden = true;
  if (btn) btn.setAttribute('aria-expanded', 'false');
  document.body.classList.remove('settings-open');
}

function openSettings() {
  closeHubMenus();
  if (typeof closeFlyout === 'function') closeFlyout();
  if (typeof closeDailyWordVideo === 'function') closeDailyWordVideo();
  if (typeof closeTimerOverlay === 'function') closeTimerOverlay();
  renderAppVersion();
  renderSettingsStorage();
  renderMealSettings();
  renderSyncSettings();
  const overlay = document.getElementById('settings-overlay');
  const btn = document.getElementById('btn-settings');
  if (overlay) overlay.hidden = false;
  if (btn) btn.setAttribute('aria-expanded', 'true');
  document.body.classList.add('settings-open');
}

function toggleSettings() {
  if (isSettingsOpen()) closeSettings();
  else openSettings();
}

async function refreshRemoteApp() {
  // Reloads the phone remote itself (not the wall tablet): drop remote caches, update its SW, reload.
  try {
    if (window.caches && typeof caches.keys === 'function') {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key.startsWith('famhub-remote-')).map((key) => caches.delete(key)));
    }
    if ('serviceWorker' in navigator && navigator.serviceWorker.getRegistrations) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.filter((reg) => /\/remote\/$/.test(String(reg.scope || ''))).map((reg) => {
        try { if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' }); } catch (err) { /* ignore */ }
        return reg.update ? reg.update() : Promise.resolve();
      }));
    }
  } catch (err) { /* still reload */ }
  window.location.reload();
}

async function refreshAppUpdate(options = {}) {
  const reload = options.reload !== false;
  try {
    if (window.caches && typeof caches.keys === 'function') {
      const keys = await caches.keys();
      await Promise.all(keys
        .filter((key) => key !== DAILY_VIDEO_CACHE && key !== STATIC_CACHE_NAME && !key.startsWith('famhub-remote-'))
        .map((key) => caches.delete(key)));
    }
    if ('serviceWorker' in navigator && navigator.serviceWorker.getRegistrations) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((reg) => {
        try { if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' }); } catch (err) {}
        return reg.update ? reg.update() : Promise.resolve();
      }));
    }
  } catch (err) {
    // Still reload so the tablet can pick up the latest GitHub Pages assets.
  }
  if (reload) window.location.reload();
  return { reloaded: reload };
}

async function clearDailyVideoCache() {
  try {
    if (window.caches && typeof caches.delete === 'function') {
      await caches.delete(DAILY_VIDEO_CACHE);
    }
  } catch (err) { /* ignore */ }
  dailyVideoCacheTask = null;
  setDailyVideoCacheState('missing');
  renderSettingsStorage();
  return { cleared: true };
}

function chefClipUrl(clip) {
  if (clip === 'menu-ready') return CHEF_CLIPS['menu-ready'];
  if (MEAL_SLOTS.includes(clip)) return CHEF_CLIPS[clip];
  return CHEF_CLIPS[clip] || '';
}

function chefAudioEl() {
  return document.getElementById('chef-audio');
}

function hideChefToast() {
  const el = document.getElementById('chef-toast');
  if (chefToastTimer) {
    clearTimeout(chefToastTimer);
    chefToastTimer = null;
  }
  if (el) {
    el.hidden = true;
    el.classList.remove('is-visible');
    el.textContent = '';
  }
}

function showChefToast(message) {
  const el = document.getElementById('chef-toast');
  if (!el || !message) return;
  el.textContent = message;
  el.hidden = false;
  el.classList.add('is-visible');
  if (chefToastTimer) clearTimeout(chefToastTimer);
  chefToastTimer = setTimeout(() => hideChefToast(), 8000);
}

function stopChefAudio(options = {}) {
  const audio = chefAudioEl();
  if (audio) {
    try { audio.pause(); } catch (err) { /* ignore */ }
    try { audio.removeAttribute('src'); audio.load(); } catch (err) { /* ignore */ }
  }
  hideChefToast();
  if (options.resume !== false && chefResumeRadio) {
    chefResumeRadio = false;
    try { playRadio(); } catch (err) { /* ignore */ }
  }
}

function playChefClip(clip, options = {}) {
  if (!shouldPlayLocalMedia()) return lastChefClip;
  const url = chefClipUrl(clip);
  lastChefClip = { clip, url, at: Date.now() };
  if (options.highlightSlot) highlightedMeal = options.highlightSlot;
  if (options.openMenu) {
    if (typeof closeSettings === 'function') closeSettings();
    openMenuView({ announce: false });
    renderMenu();
  }
  if (options.toast) showChefToast(options.toast);
  const audio = chefAudioEl();
  if (!audio || !url) return lastChefClip;
  try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (err) { /* ignore */ }
  try { audio.pause(); } catch (err) { /* ignore */ }
  const radio = typeof radioEl === 'function' ? radioEl() : document.getElementById('hub-radio');
  const radioPlaying = Boolean(radio && !radio.paused && radioStatus === 'playing');
  if (radioPlaying) {
    chefResumeRadio = true;
    try { pauseRadio(); } catch (err) { /* ignore */ }
  }
  const finish = () => {
    if (chefResumeRadio) {
      chefResumeRadio = false;
      try { playRadio(); } catch (err) { /* ignore */ }
    }
  };
  audio.onended = finish;
  audio.onerror = finish;
  audio.src = url;
  try { audio.load(); } catch (err) { /* ignore */ }
  const play = audio.play();
  if (play && typeof play.catch === 'function') play.catch(() => finish());
  return lastChefClip;
}

function mealAnnouncementToast(slot) {
  const labels = {
    breakfast: 'Breakfast in 10 minutes',
    lunch: 'Lunch in 10 minutes — tutti a tavola!',
    snack: 'Snack in 10 minutes',
    dinner: 'Dinner in 10 minutes — tutti a tavola!'
  };
  return labels[slot] || 'Tutti a tavola!';
}

function playMealAnnouncement(slot) {
  if (!MEAL_SLOTS.includes(slot)) return null;
  highlightedMeal = slot;
  return playChefClip(slot, {
    highlightSlot: slot,
    openMenu: true,
    toast: mealAnnouncementToast(slot)
  });
}

function isChefAnnounceEnabled() {
  try {
    const raw = localStorage.getItem(CHEF_ANNOUNCE_KEY);
    if (raw == null || raw === '') return true;
    return raw !== 'false';
  } catch (err) {
    return true;
  }
}

function setChefAnnounceEnabled(on) {
  try { localStorage.setItem(CHEF_ANNOUNCE_KEY, on ? 'true' : 'false'); } catch (err) { /* ignore */ }
  renderMealSettings();
  return isChefAnnounceEnabled();
}

function getMealAnnounceSlots() {
  const stored = readJsonKey(MEAL_ANNOUNCE_SLOTS_KEY, null) || {};
  const slots = {};
  MEAL_SLOTS.forEach((slot) => {
    slots[slot] = stored[slot] !== false;
  });
  return slots;
}

function isMealAnnounceEnabled(slot) {
  if (!MEAL_SLOTS.includes(slot)) return false;
  return getMealAnnounceSlots()[slot] !== false;
}

function setMealAnnounceEnabled(slot, on) {
  if (!MEAL_SLOTS.includes(slot)) return getMealAnnounceSlots();
  const next = getMealAnnounceSlots();
  next[slot] = on !== false;
  try { localStorage.setItem(MEAL_ANNOUNCE_SLOTS_KEY, JSON.stringify(next)); } catch (err) { /* ignore */ }
  renderMealSettings();
  return next;
}

function parseTimeInput(value, fallback) {
  const m = String(value || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallback;
  const hh = Math.min(23, Math.max(0, Number(m[1])));
  const mm = Math.min(59, Math.max(0, Number(m[2])));
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function getMealTimes() {
  const stored = readJsonKey(MEAL_TIMES_KEY, null) || {};
  const times = { ...MEAL_TIME_DEFAULTS };
  MEAL_SLOTS.forEach((slot) => {
    times[slot] = parseTimeInput(stored[slot], MEAL_TIME_DEFAULTS[slot]);
  });
  return times;
}

function setMealTimes(partial) {
  const times = { ...getMealTimes(), ...(partial || {}) };
  MEAL_SLOTS.forEach((slot) => {
    times[slot] = parseTimeInput(times[slot], MEAL_TIME_DEFAULTS[slot]);
  });
  try { localStorage.setItem(MEAL_TIMES_KEY, JSON.stringify(times)); } catch (err) { /* ignore */ }
  renderMealSettings();
  return times;
}

function minutesFromHhmm(value) {
  const parsed = parseTimeInput(value, '00:00');
  const [hh, mm] = parsed.split(':').map(Number);
  return hh * 60 + mm;
}

function localMinutes(date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date ? new Date(date) : new Date());
  const hour = Number((parts.find((p) => p.type === 'hour') || {}).value);
  const minute = Number((parts.find((p) => p.type === 'minute') || {}).value);
  return hour * 60 + minute;
}

function readChefAnnounced(date) {
  const ymd = date || todayYmd();
  const raw = readJsonKey(CHEF_ANNOUNCED_KEY, null);
  if (!raw || raw.date !== ymd || typeof raw !== 'object') {
    return { date: ymd, breakfast: false, lunch: false, snack: false, dinner: false };
  }
  const next = { date: ymd };
  MEAL_SLOTS.forEach((slot) => { next[slot] = raw[slot] === true; });
  return next;
}

function writeChefAnnounced(state) {
  try { localStorage.setItem(CHEF_ANNOUNCED_KEY, JSON.stringify(state)); } catch (err) { /* ignore */ }
  return state;
}

function mealAnnouncementDue(slot, now, announced) {
  if (!MEAL_SLOTS.includes(slot)) return false;
  if (announced && announced[slot]) return false;
  if (!isMealAnnounceEnabled(slot)) return false;
  if (!mealHasDishes(slot, todayYmd(now))) return false;
  const mealMin = minutesFromHhmm(getMealTimes()[slot]);
  const t10 = mealMin - 10;
  const nowMin = localMinutes(now);
  return nowMin >= t10 && nowMin < mealMin;
}

function checkMealAnnouncements(now, options = {}) {
  const date = now ? new Date(now) : new Date();
  const ymd = todayYmd(date);
  const play = options.play !== false;
  if (options.forceEnabled !== true && !isChefAnnounceEnabled()) return [];
  const announced = readChefAnnounced(ymd);
  const fired = [];
  MEAL_SLOTS.forEach((slot) => {
    if (!mealAnnouncementDue(slot, date, announced)) return;
    announced[slot] = true;
    fired.push({ slot, clip: chefClipUrl(slot), url: chefClipUrl(slot) });
    if (play) playMealAnnouncement(slot);
  });
  if (fired.length) writeChefAnnounced(announced);
  return fired;
}

function renderMealSettings() {
  const toggle = document.getElementById('chef-announce-toggle');
  if (toggle) toggle.checked = isChefAnnounceEnabled();
  const times = getMealTimes();
  const slots = getMealAnnounceSlots();
  MEAL_SLOTS.forEach((slot) => {
    const input = document.getElementById(`meal-time-${slot}`);
    if (input) input.value = times[slot];
    const enable = document.getElementById(`meal-announce-${slot}`);
    if (enable) enable.checked = slots[slot] !== false;
    const row = document.querySelector(`.settings-meal-row[data-meal-slot="${slot}"]`);
    if (row) row.classList.toggle('is-disabled', slots[slot] === false);
  });
}

function initMealAnnouncements() {
  renderMealSettings();
  if (mealAnnounceTimer) clearInterval(mealAnnounceTimer);
  mealAnnounceTimer = setInterval(() => {
    try { checkMealAnnouncements(new Date(), { play: true }); } catch (err) { /* keep the dashboard running */ }
  }, 20000);
  try { checkMealAnnouncements(new Date(), { play: true }); } catch (err) { /* ignore */ }
}

function gvizUrl(sheet, handler) {
  const tqx = handler ? `responseHandler:${handler}` : 'out:json';
  return `https://docs.google.com/spreadsheets/d/${SHEET_MENU_ID}/gviz/tq?tqx=${encodeURIComponent(tqx)}&sheet=${encodeURIComponent(sheet)}`;
}

function parseGvizResponse(text) {
  try {
    const raw = String(text || '').trim();
    if (!raw) return null;
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start < 0 || end <= start) return null;
    const data = JSON.parse(raw.slice(start, end + 1));
    if (!data || data.status === 'error' || !data.table) return null;
    return data;
  } catch (err) {
    return null;
  }
}

function gvizCell(row, index) {
  if (index == null || index < 0 || !row || !Array.isArray(row.c)) return '';
  const cell = row.c[index];
  if (!cell) return '';
  if (cell.v != null && cell.v !== '') return cell.v;
  return cell.f != null ? cell.f : '';
}

function parseSheetTimestamp(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.getTime();
  if (typeof value === 'number' && Number.isFinite(value)) {
    if (value > 1e11) return value;
    if (value > 1e9) return value * 1000;
    return Date.UTC(1899, 11, 30) + value * 86400000;
  }
  const s = String(value || '').trim();
  if (!s) return 0;
  const m = s.match(/^Date\((\d+),\s*(\d+),\s*(\d+)(?:,\s*(\d+),\s*(\d+),\s*(\d+))?\)$/);
  if (m) return new Date(Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4] || 0), Number(m[5] || 0), Number(m[6] || 0)).getTime();
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? 0 : d.getTime();
}

function findSheetColumn(labels, aliases) {
  for (let i = 0; i < labels.length; i += 1) {
    if (aliases.some((name) => labels[i] === name || labels[i].includes(name))) return i;
  }
  return -1;
}

function extractSheetMenuRows(data) {
  const table = data && data.table;
  if (!table || !Array.isArray(table.rows)) return [];
  const labels = (table.cols || []).map((col) => String((col && (col.label || col.id)) || '').trim().toLowerCase());
  const tsIdx = findSheetColumn(labels, ['timestamp', 'date', 'data', 'hora', 'time']);
  const mealIdx = findSheetColumn(labels, ['meal', 'refeição', 'refeicao', 'slot', 'type', 'refeicao']);
  const dishIdx = findSheetColumn(labels, ['dish', 'dishes', 'item', 'menu', 'prato', 'food', 'pratos']);
  if (mealIdx < 0 || dishIdx < 0) return [];
  return table.rows.map((row) => {
    const timestamp = parseSheetTimestamp(gvizCell(row, tsIdx));
    const meal = normalizeMealSlot(gvizCell(row, mealIdx));
    const dish = String(gvizCell(row, dishIdx) || '').trim();
    return { timestamp, meal, dish };
  }).filter((row) => row.meal && row.dish);
}

function applySheetMenuRows(rows, now) {
  const date = now ? new Date(now) : new Date();
  const ymd = todayYmd(date);
  const todays = (rows || []).filter((row) => row.timestamp && todayYmd(row.timestamp) === ymd);
  if (!todays.length) return { updated: [], date: ymd };
  const current = readStoredMenu(ymd);
  const nextMeals = { ...current.meals };
  const mealUpdatedAt = { ...(current.mealUpdatedAt || {}) };
  const updated = [];
  MEAL_SLOTS.forEach((slot) => {
    const slotRows = todays.filter((row) => row.meal === slot);
    if (!slotRows.length) return;
    const latest = Math.max(...slotRows.map((row) => row.timestamp));
    const localAt = Number(mealUpdatedAt[slot] || 0);
    if (localAt && latest <= localAt) return;
    nextMeals[slot] = slotRows.map((row) => row.dish);
    mealUpdatedAt[slot] = latest;
    updated.push(slot);
  });
  if (updated.length) writeStoredMenu({ date: ymd, meals: nextMeals, mealUpdatedAt });
  if (updated.length) renderMenu();
  return { updated, date: ymd };
}

async function fetchSheetMenu(sheet) {
  try {
    const res = await fetch(gvizUrl(sheet, 'famhubMenuSync'), { cache: 'no-store', mode: 'cors' });
    if (!res || !res.ok) return null;
    const text = await res.text();
    return parseGvizResponse(text);
  } catch (err) {
    return null;
  }
}

async function pollSheetMenu() {
  try {
    for (const sheet of SHEET_MENU_TABS) {
      const data = await fetchSheetMenu(sheet);
      if (!data) continue;
      const rows = extractSheetMenuRows(data);
      if (!rows.length && !data.table) continue;
      return applySheetMenuRows(rows);
    }
  } catch (err) {
    // Private, blocked, or offline sheets must fail silently.
  }
  return null;
}

function initSheetMenuSync() {
  const hubTest = (() => {
    try { return new URLSearchParams(window.location.search).has('hubtest'); }
    catch (err) { return false; }
  })();
  if (hubTest) return;
  const tick = () => { pollSheetMenu().catch(() => {}); };
  tick();
  if (sheetMenuTimer) clearInterval(sheetMenuTimer);
  sheetMenuTimer = setInterval(tick, SHEET_POLL_MS);
}

function initSettings() {
  renderAppVersion();
  renderSettingsStorage();
  renderMealSettings();
  const openBtn = document.getElementById('btn-settings');
  if (openBtn) {
    openBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    openBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleSettings();
    });
  }
  const closeBtn = document.getElementById('btn-settings-close');
  if (closeBtn) closeBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    closeSettings();
  });
  const backdrop = document.getElementById('settings-backdrop');
  if (backdrop) backdrop.addEventListener('click', () => closeSettings());
  const updateBtn = document.getElementById('btn-app-update');
  if (updateBtn) updateBtn.addEventListener('click', (e) => {
    e.preventDefault();
    refreshAppUpdate({ reload: true });
  });
  const presenceBtn = document.getElementById('btn-settings-presence');
  if (presenceBtn) {
    presenceBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      togglePresence();
    });
  }
  const clearVideo = document.getElementById('btn-clear-video-cache');
  if (clearVideo) clearVideo.addEventListener('click', (e) => {
    e.preventDefault();
    clearDailyVideoCache();
  });
  const announceToggle = document.getElementById('chef-announce-toggle');
  if (announceToggle) {
    announceToggle.addEventListener('change', () => {
      setChefAnnounceEnabled(announceToggle.checked);
    });
  }
  MEAL_SLOTS.forEach((slot) => {
    const input = document.getElementById(`meal-time-${slot}`);
    if (input) {
      input.addEventListener('change', () => {
        setMealTimes({ [slot]: input.value });
      });
    }
    const enable = document.getElementById(`meal-announce-${slot}`);
    if (enable) {
      enable.addEventListener('change', () => {
        setMealAnnounceEnabled(slot, enable.checked);
      });
    }
  });
  document.querySelectorAll('[data-chef-clip]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const clip = btn.dataset.chefClip;
      if (clip === 'menu-ready') playChefClip('menu-ready', { toast: 'Il menù di oggi è pronto!' });
      else playChefClip(clip, { toast: mealAnnouncementToast(clip) });
    });
  });
  setPresenceStatus(presenceStatus);
}

// Boot
if (window.FAMHUB_REMOTE_ONLY) {
  // Phone Remote PWA (/remote/): no dashboard DOM, no photos, no audio, no tablet data.
  document.documentElement.classList.add('is-remote');
  renderAppVersion();
} else {
  updateClock();
  setInterval(updateClock, 1000);
  setPhoto(0);
  startPhotoCycle();
  setQuote(quoteIdx);
  renderEvents();
  renderTasks();
  renderRepos();
  routines = mergeRoutines(routines);
  renderRoutines();
  renderMenu();
  renderCountdowns();
  renderWeather();
  renderOverview();
  try { renderActivity(); } catch (err) { /* never block boot */ }
  setInterval(() => { try { renderActivity(); } catch (err) { /* ignore */ } }, 60 * 1000);
  updateSyncStatus();
  initInsightPane();
  initClockFlyouts();
  initRadio();
  if (!isRemoteView()) {
    initDisplayCare();
    initArtAndPresence();
  }
  initHubMenus();
  initLocalPhotos();
  initMenuEditor();
  initRoutinesForm();
  initTimer();
  initWeather();
  initDailyWord();
  initSettings();
  initMealAnnouncements();
  initSheetMenuSync();
}
initHubSync();
attachTestHook();
if (!isRemoteView()) loadRemoteData();
if (!isRemoteView()) setInterval(loadRemoteData, DATA_REFRESH_MS);

// Register Service Worker for Offline PWA Support (the Remote PWA registers its own ./sw.js from remote/index.html)
if ('serviceWorker' in navigator && !window.FAMHUB_REMOTE_ONLY) {
  const hubTest = (() => {
    try { return new URLSearchParams(window.location.search).has('hubtest'); }
    catch (err) { return false; }
  })();
  if (hubTest) {
    navigator.serviceWorker.getRegistrations().then((regs) => {
      regs.forEach((reg) => reg.unregister());
    }).catch(() => {});
  } else {
    navigator.serviceWorker.register('sw.js').then((reg) => {
      setInterval(() => reg.update(), DATA_REFRESH_MS);
    }).catch(() => {});
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });
  }
}
