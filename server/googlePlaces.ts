export interface GooglePlacesSearchRequest {
  niche: string;
  city: string;
  state: string;
  maxResults?: number;
}

export interface GooglePlaceLead {
  google_place_id: string;
  company_name: string;
  phone: string | null;
  address: string | null;
  website: string | null;
  has_website: boolean;
  google_rating: number | null;
  google_reviews_count: number | null;
  category: string | null;
  google_maps_url: string | null;
  city: string;
  state: string;
  niche: string;
}

interface PlacesApiPlace {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  websiteUri?: string;
  rating?: number;
  userRatingCount?: number;
  primaryTypeDisplayName?: { text?: string };
  types?: string[];
  googleMapsUri?: string;
}

interface PlacesSearchResponse {
  places?: PlacesApiPlace[];
  nextPageToken?: string;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

const FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.nationalPhoneNumber',
  'places.internationalPhoneNumber',
  'places.websiteUri',
  'places.rating',
  'places.userRatingCount',
  'places.primaryTypeDisplayName',
  'places.types',
  'places.googleMapsUri',
  'nextPageToken',
].join(',');

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function mapPlace(place: PlacesApiPlace, niche: string, city: string, state: string): GooglePlaceLead {
  const website = place.websiteUri?.trim() || null;
  return {
    google_place_id: place.id || `${place.displayName?.text || 'place'}-${place.formattedAddress || ''}`,
    company_name: place.displayName?.text?.trim() || 'Empresa sem nome',
    phone: place.nationalPhoneNumber?.trim() || place.internationalPhoneNumber?.trim() || null,
    address: place.formattedAddress?.trim() || null,
    website,
    has_website: Boolean(website),
    google_rating: typeof place.rating === 'number' ? place.rating : null,
    google_reviews_count: typeof place.userRatingCount === 'number' ? place.userRatingCount : null,
    category: place.primaryTypeDisplayName?.text?.trim() || place.types?.[0]?.replace(/_/g, ' ') || niche,
    google_maps_url: place.googleMapsUri?.trim() || null,
    city,
    state,
    niche,
  };
}

async function fetchPlacesTextQuery(
  apiKey: string,
  textQuery: string,
  remainingLimit: number
): Promise<PlacesApiPlace[]> {
  const collected: PlacesApiPlace[] = [];
  let pageToken: string | undefined;
  let pagesFetched = 0;

  while (collected.length < remainingLimit && pagesFetched < 3) {
    const pageSize = Math.min(20, remainingLimit - collected.length);
    const body: Record<string, unknown> = {
      textQuery,
      languageCode: 'pt-BR',
      regionCode: 'BR',
      pageSize,
    };
    if (pageToken) {
      body.pageToken = pageToken;
    }

    const response = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': FIELD_MASK,
      },
      body: JSON.stringify(body),
    });

    const data = (await response.json()) as PlacesSearchResponse;

    if (!response.ok || data.error) {
      const msg = data.error?.message || `Google Places API retornou HTTP ${response.status}`;
      throw new Error(msg);
    }

    if (data.places && data.places.length > 0) {
      collected.push(...data.places);
    }

    pagesFetched += 1;
    pageToken = data.nextPageToken;
    if (!pageToken) break;

    // Respeita intervalo entre páginas da Places API
    await sleep(300);
  }

  return collected;
}

export async function searchGooglePlaces(
  params: GooglePlacesSearchRequest,
  apiKey: string
): Promise<{ results: GooglePlaceLead[]; queriesExecuted: number }> {
  const niche = params.niche.trim();
  const city = params.city.trim();
  const state = params.state.trim().toUpperCase();
  const maxResults = Math.max(1, Math.min(120, Number(params.maxResults) || 20));

  const queryVariants = [
    `${niche} em ${city} ${state}`,
    `${niche} centro ${city} ${state}`,
    `${niche} zona sul ${city} ${state}`,
    `${niche} zona norte ${city} ${state}`,
    `${niche} zona oeste ${city} ${state}`,
    `${niche} zona leste ${city} ${state}`,
  ];

  const byPlaceId = new Map<string, GooglePlaceLead>();
  let queriesExecuted = 0;

  for (const textQuery of queryVariants) {
    if (byPlaceId.size >= maxResults) break;
    const remaining = maxResults - byPlaceId.size;
    const rawPlaces = await fetchPlacesTextQuery(apiKey, textQuery, remaining);
    queriesExecuted += 1;

    for (const place of rawPlaces) {
      const mapped = mapPlace(place, niche, city, state);
      if (!byPlaceId.has(mapped.google_place_id)) {
        byPlaceId.set(mapped.google_place_id, mapped);
      }
      if (byPlaceId.size >= maxResults) break;
    }

    // Se a primeira consulta já devolveu poucos resultados, não gastar cota à toa
    if (queriesExecuted === 1 && rawPlaces.length < 18) {
      break;
    }

    if (byPlaceId.size < maxResults) {
      await sleep(250);
    }
  }

  // Prioriza empresas SEM site e com maior relevância (avaliações)
  const results = Array.from(byPlaceId.values()).sort((a, b) => {
    if (a.has_website !== b.has_website) {
      return a.has_website ? 1 : -1;
    }
    const reviewsA = a.google_reviews_count ?? 0;
    const reviewsB = b.google_reviews_count ?? 0;
    if (reviewsA !== reviewsB) return reviewsB - reviewsA;
    return (b.google_rating ?? 0) - (a.google_rating ?? 0);
  });

  return { results, queriesExecuted };
}
