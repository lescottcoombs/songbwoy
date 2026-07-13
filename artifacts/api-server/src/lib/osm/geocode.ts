import svgPlacesData from "../../data/territories/svg/places.json";
import barbadosPlacesData from "../../data/territories/barbados/places.json";

interface RawPlace {
  name: string;
  lat: number;
  lng: number;
  type: string;
}

export interface Place extends RawPlace {
  territory: string;
}

const PLACES_BY_TERRITORY: Record<string, RawPlace[]> = {
  svg: svgPlacesData as RawPlace[],
  barbados: barbadosPlacesData as RawPlace[],
};

const places: Place[] = Object.entries(PLACES_BY_TERRITORY).flatMap(([territory, territoryPlaces]) =>
  territoryPlaces.map((p) => ({ ...p, territory })),
);

/**
 * Offline place-name search over named OSM points (towns, landmarks, shops,
 * amenities, named roads) fetched once per covered territory, searched
 * together. This is a substring/prefix matcher, not a full geocoder -- it
 * won't parse a structured street address like "12 Main St, Kingstown".
 * Good enough for "type a place name, get coordinates" lookups.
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
