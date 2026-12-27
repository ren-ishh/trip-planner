import {expect,test} from 'vitest';
import {socialLink,outdoorRisk,outdoorCategory,recap} from '../src/services/smartTrip';
import {ticketFields} from '../src/services/ticketFields';
test('social links are exact HTTPS approved hosts, and titles are never coordinates',()=>{
 expect(socialLink('https://youtu.be/ABCDEFGHIJK?t=1')).toEqual({kind:'youtube',id:'ABCDEFGHIJK'});
 expect(socialLink('https://www.youtube.com/shorts/ABCDEFGHIJK')).toEqual({kind:'youtube',id:'ABCDEFGHIJK'});
 expect(socialLink('https://instagram.com/reel/abcd12/')).toEqual({kind:'instagram',id:'abcd12'});
 for(const url of ['https://youtube.com.evil.test/watch?v=ABCDEFGHIJK','http://youtu.be/ABCDEFGHIJK','https://user@youtu.be/ABCDEFGHIJK','https://instagram.com/stories/abcd12'])expect(socialLink(url)).toBeNull();
});
test('weather risk is conditional on available real forecast and outdoor category',()=>{
 expect(outdoorRisk({code:null,rain:null})).toBe(false);
 expect(outdoorRisk({code:0,rain:90})).toBe(true);
 expect(outdoorRisk({code:61,rain:20})).toBe(true);
 expect(outdoorCategory('waterfall')).toBe(true);
 expect(outdoorCategory('museum')).toBe(false);
});
test('ticket parser accepts only unique labeled candidates and excludes AM/PM ambiguity',()=>{
 expect(ticketFields('PNR: 1234567890\nSEAT: 12A\nDeparture: 08:30\nArrival: 16:45\nCheck-in: 07:00')).toEqual({reference:'1234567890',seat:'12A',departure:'08:30',arrival:'16:45',checkIn:'07:00'});
 expect(ticketFields('PNR: ABCDEF\nPNR: 1234567890\nDeparture: 08:30 PM\nArrival: 25:99\n1234567890').reference).toBeUndefined();
 expect(ticketFields('Departure: 08:30 PM').departure).toBeUndefined();
 expect(ticketFields('Arrival: 25:99').arrival).toBeUndefined();
});
test('recap contains visited names but no private booking or expenses',()=>{
 const r=recap({trip:{destinations:[{name:'Jaipur'}],startDate:'2026-12-27',endDate:'2026-12-28'},items:[{visited:true,place:{name:'Palace'}},{visited:false,place:{name:'Museum'}}],kit:{bookings:{reference:'SECRET'},expenseLedger:{total:12345}}});
 expect(r.text).toContain('Palace');expect(r.text).not.toContain('Museum');expect(r.text).not.toContain('SECRET');expect(r.text).not.toContain('12345');
});
