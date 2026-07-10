import placesData from "../../data/svg-places.json";

interface Place {
  name: string;
  lat: number;
  lng: number;
  type: string;
}

const places = placesData as Place[];

/**
 * Offline place-name search over ~2,500 named OSM points (towns, landmarks,
 * shops, amenities, named roads) fetched once for this region. This is a
 * substring/prefix matcher, not a full geocoder -- it won't parse a
 * structured street address like "12 Main St, Kingstown". Good enough for
 * "type a place name, get coordinates" lookups.
 */
export function searchPlaces(query: string, limit: number): Place[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const scored: { place: Place; score: number }[] = [];
  for (const place of places) {
    const nameLower = place.name.toLowerCase();
    let score: number;
    if (nameLower === q) score = 0;
    else if (nameLower.startsWith(q)) score = 1;
    else if (nameLower.includes(q)) score = 2;
    else continue;
    scored.push({ place, score });
  }

  scored.sort((a, b) => a.score - b.score || a.place.name.length - b.place.name.length);
  return scored.slice(0, limit).map((s) => s.place);
}
