import { estimateNights, travelMinutes } from '@trip/optimizer';
import type { LatLng } from '@trip/shared';
import type { Stop } from '@/store/plan';

export type City = { name: string; location: LatLng; region?: string };

// Named entrances/schools can share a name in different towns. A changed
// coordinate must not keep the old destination's places attached to it.
export function sameRoutePoint(a: City, b: City) {
  return a.name.trim().toLowerCase() === b.name.trim().toLowerCase() &&
    Math.abs(a.location.lat - b.location.lat) < 0.00001 &&
    Math.abs(a.location.lng - b.location.lng) < 0.00001;
}
const coordinates: Record<string, [number, number]> = {
  Delhi: [28.6139, 77.209],
  Jaipur: [26.9124, 75.7873],
  Udaipur: [24.5854, 73.7125],
  Bengaluru: [12.9716, 77.5946],
  Mysuru: [12.3052, 76.6552],
  Coorg: [12.4244, 75.7382],
  Kochi: [9.9312, 76.2673],
  Munnar: [10.0889, 77.0595],
  Alleppey: [9.4981, 76.3388],
  Kozhikode: [11.2588, 75.7804],
  Thrissur: [10.5276, 76.2144],
  Thekkady: [9.6031, 77.1615],
  Kovalam: [8.4004, 76.9787],
  Kannur: [11.8745, 75.3704],
  Goa: [15.4909, 73.8278],
  Mumbai: [19.076, 72.8777],
  Pune: [18.5204, 73.8567],
  Chennai: [13.0827, 80.2707],
  Hyderabad: [17.385, 78.4867],
  Kolkata: [22.5726, 88.3639],
  Ahmedabad: [23.0225, 72.5714],
  Surat: [21.1702, 72.8311],
  Vadodara: [22.3072, 73.1812],
  Rajkot: [22.3039, 70.8022],
  Agra: [27.1767, 78.0081],
  Jodhpur: [26.2389, 73.0243],
  Jaisalmer: [26.9157, 70.9083],
  Pushkar: [26.49, 74.55],
  Ajmer: [26.4499, 74.6399],
  Manali: [32.2396, 77.1887],
  Shimla: [31.1048, 77.1734],
  Leh: [34.1526, 77.5771],
  Rishikesh: [30.0869, 78.2676],
  Varanasi: [25.3176, 82.9739],
  Amritsar: [31.634, 74.8723],
  Ooty: [11.41, 76.695],
  Pondicherry: [11.942, 79.808],
  Hampi: [15.335, 76.46],
  Wayanad: [11.61, 76.083],
  Thiruvananthapuram: [8.5241, 76.9366],
  Varkala: [8.7379, 76.7163],
  Chandigarh: [30.7333, 76.7794],
  Lucknow: [26.8467, 80.9462],
  Srinagar: [34.084, 74.797],
  Darjeeling: [27.041, 88.266],
  Gangtok: [27.3389, 88.6065],
  Indore: [22.7196, 75.8577],
  Paris: [48.8566, 2.3522],
  London: [51.5074, -0.1278],
  Tokyo: [35.6762, 139.6503],
  Dubai: [25.2048, 55.2708],
  Singapore: [1.3521, 103.8198],
  Bangkok: [13.7563, 100.5018],
  Bali: [-8.5069, 115.2625],
  Rome: [41.9028, 12.4964],
  Barcelona: [41.3874, 2.1686],
  'New York': [40.7128, -74.006],
  Sydney: [-33.8688, 151.2093],
  Amsterdam: [52.3676, 4.9041],
  'Kuala Lumpur': [3.139, 101.6869],
  Kathmandu: [27.7172, 85.324],
  Istanbul: [41.0082, 28.9784],
};
const aliases: Record<string, string> = {
  bangalore: 'Bengaluru',
  mysore: 'Mysuru',
  'new delhi': 'Delhi',
  kodagu: 'Coorg',
  madikeri: 'Coorg',
  cochin: 'Kochi',
  alappuzha: 'Alleppey',
  puducherry: 'Pondicherry',
  bombay: 'Mumbai',
  panaji: 'Goa',
  calicut: 'Kozhikode',
  trivandrum: 'Thiruvananthapuram',
};
export const cities = Object.entries(coordinates).map(([name, [lat, lng]]) => ({
  name,
  location: { lat, lng },
}));
export function findCity(value: string) {
  const key = value.toLowerCase().trim();
  return cities.find((c) => c.name === aliases[key] || c.name.toLowerCase() === key);
}

// A state is not a search point. Let the traveler pick a city within it.
const regions: Record<string, string[]> = {
  Kerala: [
    'Kochi',
    'Munnar',
    'Alleppey',
    'Wayanad',
    'Thiruvananthapuram',
    'Varkala',
    'Kozhikode',
    'Thrissur',
    'Thekkady',
    'Kovalam',
    'Kannur',
  ],
  Rajasthan: ['Jaipur', 'Udaipur', 'Jodhpur', 'Jaisalmer', 'Pushkar', 'Ajmer'],
  Karnataka: ['Bengaluru', 'Mysuru', 'Coorg', 'Hampi'],
  Gujarat: ['Ahmedabad', 'Surat', 'Vadodara', 'Rajkot'],
  Maharashtra: ['Mumbai', 'Pune'],
  'Tamil Nadu': ['Chennai', 'Ooty'],
  'Himachal Pradesh': ['Manali', 'Shimla'],
};

export function matchCities(value: string) {
  const key = value.trim().toLowerCase();
  if (!key) return cities;
  const region = Object.keys(regions).find(
    (r) => key.length >= 3 && r.toLowerCase().startsWith(key)
  );
  const exact = findCity(key);
  return cities.filter(
    (city) =>
      city === exact ||
      city.name.toLowerCase().includes(key) ||
      (region && regions[region].includes(city.name))
  );
}

// Editorial offline guide. Coordinates are approximate, durations are planning
// suggestions. No invented reviews, live availability or provider attribution.
type Entry = [string, number, number, number, 'Heritage' | 'Food' | 'Nature', string?, string?];
const guide: Record<string, Entry[]> = {
  // Real sights listed by Himachal Tourism:
  // https://himachaltourism.gov.in/destination/shimla/
  // Coordinates from mapped OSM/Geoapify search; times are visit estimates.
  Shimla: [
    ['The Ridge', 31.1048049, 77.1740262, 60, 'Nature'],
    ['Christ Church', 31.1043094, 77.1760156, 40, 'Heritage'],
    ['Jakhoo Temple', 31.1011207, 77.1839799, 90, 'Heritage'],
    ['The Army Heritage Museum', 31.109506, 77.1591381, 90, 'Heritage'],
    ['Himachal Pradesh State Museum', 31.1031447, 77.1508283, 90, 'Heritage'],
    ['Kufri', 31.1006627, 77.2633837, 180, 'Nature'],
  ],
  Jaipur: [
    ['Amber Fort', 26.9855, 75.8513, 120, 'Heritage'],
    ['Hawa Mahal', 26.9239, 75.8267, 60, 'Heritage'],
    // Standard daytime tour, excluding holiday closures. https://citypalace.org/visit
    ['City Palace', 26.9258, 75.8237, 120, 'Heritage', '09:30', '18:30'],
    ['Jal Mahal viewpoint', 26.9519, 75.8407, 30, 'Nature'],
    ['Masala Chowk', 26.9092, 75.8191, 60, 'Food'],
    ['Jantar Mantar', 26.9248, 75.8246, 60, 'Heritage'],
    ['Nahargarh Fort', 26.9373, 75.8155, 90, 'Heritage'],
  ],
  Udaipur: [
    ['City Palace Museum', 24.5764, 73.6835, 120, 'Heritage'],
    ['Lake Pichola', 24.5722, 73.679, 75, 'Nature'],
    ['Saheliyon Ki Bari', 24.6018, 73.6855, 60, 'Nature'],
    ['Sukhadia Circle', 24.6012, 73.6912, 45, 'Food'],
  ],
  Mysuru: [
    // https://mysore.nic.in/en/tourist-place/mysuru-palace/
    ['Mysuru Palace', 12.3052, 76.6552, 120, 'Heritage', '10:00', '17:30'],
    ['Devaraja Market', 12.3132, 76.6516, 60, 'Food'],
    ['Brindavan Gardens', 12.4216, 76.5725, 90, 'Nature'],
  ],
  Coorg: [
    ['Abbey Falls', 12.4577, 75.7192, 60, 'Nature'],
    ['Raja’s Seat', 12.4143, 75.7364, 45, 'Nature'],
    ['Madikeri Fort', 12.4206, 75.7394, 60, 'Heritage'],
  ],
  Munnar: [
    ['Mattupetty Dam', 10.106, 77.124, 60, 'Nature'],
    ['Tea Museum', 10.095, 77.05, 75, 'Heritage'],
    ['Echo Point', 10.121, 77.152, 45, 'Nature'],
  ],
  Alleppey: [
    ['Alappuzha Beach', 9.4928, 76.3177, 75, 'Nature'],
    ['Alappuzha Lighthouse', 9.4931, 76.3195, 45, 'Heritage'],
  ],
  Kochi: [
    ['Chinese Fishing Nets', 9.9684, 76.2427, 45, 'Heritage'],
    ['Mattancherry Palace', 9.9583, 76.2594, 75, 'Heritage'],
  ],
  Delhi: [
    ['Humayun’s Tomb', 28.5933, 77.2507, 90, 'Heritage'],
    ['India Gate', 28.6129, 77.2295, 45, 'Heritage'],
    ['Lodhi Garden', 28.5931, 77.2197, 60, 'Nature'],
    ['Chandni Chowk', 28.65, 77.23, 90, 'Food'],
  ],
  Agra: [
    ['Taj Mahal', 27.1751, 78.0421, 150, 'Heritage'],
    ['Agra Fort', 27.1795, 78.0211, 90, 'Heritage'],
  ],
  Mumbai: [
    ['Gateway of India', 18.922, 72.8347, 60, 'Heritage'],
    ['Marine Drive', 18.943, 72.823, 60, 'Nature'],
    ['Crawford Market', 18.9477, 72.8341, 60, 'Food'],
  ],
  Bengaluru: [
    ['Lalbagh Botanical Garden', 12.9507, 77.5848, 90, 'Nature'],
    ['Bangalore Palace', 12.9987, 77.592, 90, 'Heritage'],
    ['VV Puram Food Street', 12.9515, 77.5775, 60, 'Food'],
  ],
  Goa: [
    ['Fontainhas', 15.495, 73.831, 75, 'Heritage'],
    ['Calangute Beach', 15.544, 73.755, 120, 'Nature'],
  ],
  Ahmedabad: [
    ['Sabarmati Ashram', 23.0608, 72.5809, 90, 'Heritage'],
    ['Manek Chowk', 23.0234, 72.5891, 60, 'Food'],
  ],
  Paris: [
    ['Eiffel Tower', 48.8584, 2.2945, 120, 'Heritage'],
    ['Louvre Museum', 48.8606, 2.3376, 180, 'Heritage'],
  ],
  London: [
    ['Tower Bridge', 51.5055, -0.0754, 60, 'Heritage'],
    ['Borough Market', 51.5055, -0.091, 60, 'Food'],
  ],
};
export function localGuide(city: string): Stop[] {
  const name = findCity(city)?.name ?? city;
  return (Object.hasOwn(guide, name) ? guide[name] : []).map(
    ([title, lat, lng, durationMin, category, open, close]) => ({
      id: 'guide:' + name + ':' + title,
      name: title,
      location: { lat, lng },
      durationMin,
      category,
      openingHours:
        open && close ? Array.from({ length: 7 }, (_, day) => ({ day, open, close })) : null,
      source: 'guide',
      photoRef: null,
      rating: null,
      ratingCount: null,
    })
  );
}

export function splitNights(origin: City | undefined, stops: City[], total: number) {
  return estimateNights(
    total,
    stops.map((city, i) => {
      const from = stops[i - 1] ?? origin;
      return {
        attractions: localGuide(city.name).length,
        transitHours: from ? travelMinutes(from.location, city.location, 55) / 60 : 0,
      };
    })
  );
}

function route(id: string, title: string, names: string[], nights: number) {
  const [origin, ...stops] = names.map((name) => findCity(name)!);
  return { id, title, origin, stops, nights, split: splitNights(origin, stops, nights) };
}
export const routes = [
  route('pink-city', 'Palaces of Rajasthan', ['Delhi', 'Jaipur', 'Udaipur'], 4),
  route('coffee', 'The coffee country', ['Bengaluru', 'Mysuru', 'Coorg'], 3),
  route('backwaters', 'Hills to backwaters', ['Kochi', 'Munnar', 'Alleppey'], 4),
];
