// These are mapped-place suggestions, not transport timetables. OSM can
// return amenities whose names merely contain "bus stand" or "station".
export function isTransportPoint(name: string, mode: 'train' | 'bus' | 'flight') {
  if (/\b(?:food court|post office|restaurant|cafe|café|hotel|pharmacy|hospital|toilet|parking|shop|store|school|atm)\b/i.test(name)) return false;
  // Bus terminals in OSM typically have one of these tokens; other modes
  // may be identified only by a locality name or station code.
  if (mode === 'bus' && !/bus|isbt|terminal|depot|stand/i.test(name)) return false;
  return true;
}
