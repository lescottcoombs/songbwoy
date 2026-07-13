/**
 * Inter-island ferry legs for the Grenadines chain.
 *
 * The road network has no physical connection between islands, so without
 * this, any trip that has to cross water comes back `no_route`. These are
 * virtual edges added on top of the road graph at build time: each leg
 * snaps to the nearest real road node near its terminal coordinate on each
 * island and connects them with a fixed schedule-based duration (not a
 * speed-based one, since a ferry's speed is irrelevant -- it runs on a
 * timetable).
 *
 * Durations are approximate public-knowledge mailboat/ferry crossing times,
 * not a live schedule feed. Update this file if you get a real timetable
 * (departure times of day, day-of-week service, etc.) to model more
 * precisely -- e.g. by only enabling a leg on days/hours it actually runs.
 */

export interface FerryTerminal {
  name: string;
  lat: number;
  lng: number;
}

export interface FerryLeg {
  from: FerryTerminal;
  to: FerryTerminal;
  durationSeconds: number;
  notes: string;
}

const KINGSTOWN: FerryTerminal = { name: "Kingstown, St Vincent", lat: 13.1587, lng: -61.2248 };
const BEQUIA: FerryTerminal = { name: "Port Elizabeth, Bequia", lat: 13.0038, lng: -61.2368 };
const MUSTIQUE: FerryTerminal = { name: "Britannia Bay, Mustique", lat: 12.8803, lng: -61.1808 };
const CANOUAN: FerryTerminal = { name: "Charlestown, Canouan", lat: 12.7141, lng: -61.3261 };
const MAYREAU: FerryTerminal = { name: "Saline Bay, Mayreau", lat: 12.6396, lng: -61.3923 };
const UNION_ISLAND: FerryTerminal = { name: "Clifton, Union Island", lat: 12.5986, lng: -61.4307 };
const PALM_ISLAND: FerryTerminal = { name: "Palm Island", lat: 12.5217, lng: -61.3861 };
const PETIT_ST_VINCENT: FerryTerminal = { name: "Petit St Vincent", lat: 12.5366, lng: -61.3831 };

export const SVG_FERRY_LEGS: FerryLeg[] = [
  { from: KINGSTOWN, to: BEQUIA, durationSeconds: 3600, notes: "Approx. mailboat/ferry time, ~1h" },
  { from: KINGSTOWN, to: MUSTIQUE, durationSeconds: 9000, notes: "Approx. mailboat time, ~2h30m" },
  { from: KINGSTOWN, to: CANOUAN, durationSeconds: 10800, notes: "Approx. mailboat time, ~3h" },
  { from: KINGSTOWN, to: UNION_ISLAND, durationSeconds: 14400, notes: "Approx. mailboat time, ~4h" },
  { from: BEQUIA, to: MUSTIQUE, durationSeconds: 5400, notes: "Approx., ~1h30m" },
  { from: BEQUIA, to: CANOUAN, durationSeconds: 7200, notes: "Approx., ~2h" },
  { from: CANOUAN, to: MAYREAU, durationSeconds: 1800, notes: "Approx., ~30m" },
  { from: MAYREAU, to: UNION_ISLAND, durationSeconds: 1800, notes: "Approx., ~30m" },
  { from: UNION_ISLAND, to: PALM_ISLAND, durationSeconds: 900, notes: "Water taxi, ~15m" },
  { from: UNION_ISLAND, to: PETIT_ST_VINCENT, durationSeconds: 1800, notes: "Water taxi, ~30m" },
];

// Barbados is a single island with no internal inter-island water crossings,
// so it has no ferry legs of its own. Kept as an explicit empty array (rather
// than omitting the territory from the map) so every territory in
// territories.ts has a uniform shape.
export const BARBADOS_FERRY_LEGS: FerryLeg[] = [];
