// Only extract explicitly labeled, unique candidates; OCR is never authoritative.
export type TicketFields={reference?:string;seat?:string;departure?:string;arrival?:string;checkIn?:string};
export function ticketFields(raw:string):TicketFields{
 const text=raw.slice(0,30000).replace(/\r/g,'');
 const unique=(pattern:RegExp)=>{const matches=[...new Set([...text.matchAll(pattern)].map(m=>m[1].toUpperCase()))];return matches.length===1?matches[0]:undefined;};
 return {
 reference:unique(/\b(?:PNR|booking\s+(?:ref(?:erence)?|id))\s*[:;#-]?\s*([A-Z0-9]{6,10})(?![A-Z0-9])/gi),
 seat:unique(/\bseat(?:\s+(?:no\.?|number))?\s*[:;#-]?\s*([A-Z]?\d{1,3}[A-Z]?)(?![A-Z0-9])/gi),
 departure:unique(/\b(?:departure|depart(?:s)?)(?:\s+time)?\s*[:;#-]?\s*((?:[01]\d|2[0-3]):[0-5]\d)(?!\s*[AP]M)/gi),
 arrival:unique(/\b(?:arrival|arrive(?:s)?)(?:\s+time)?\s*[:;#-]?\s*((?:[01]\d|2[0-3]):[0-5]\d)(?!\s*[AP]M)/gi),
 checkIn:unique(/\bcheck[ -]?in(?:\s+time)?\s*[:;#-]?\s*((?:[01]\d|2[0-3]):[0-5]\d)(?!\s*[AP]M)/gi),
 };
}
