// ============================================================
// KARINE S. MATTHEWS — THE DRIVE TO GILSTON
// The ONE place a drive time is written down. Every page, the homepage note and the
// structured data read it from here; build_check.mjs fails if one is typed anywhere else.
//
// Google Maps, suburb centre to suburb centre (⚠️ never her address), 29 December 2026.
// `measured` is what Google said. `from`/`to` are the minutes we say, rounded up on purpose:
// the roads were quiet that week. `via` is Google's usual way in, `far` a distance worth saying.
// ============================================================
export const DRIVES = [
  { suburb: 'Highland Park',      group: 'near',  from: 5,  to: 5,  via: 'Alexander Drive, then Gilston Road', measured: '5 min, 4.4 km' },
  { suburb: 'Nerang',             group: 'near',  to: 10, under: true, via: 'Gilston Road', measured: '7 min, 5.3 km' },
  { suburb: 'Advancetown',        group: 'near',  to: 10, under: true, far: 'just over 5 km', measured: '6 min, 5.4 km' },
  { suburb: 'Tallai',             group: 'near',  from: 10, to: 10, via: 'State Route 42', measured: '8 min, 6.9 km' },
  { suburb: 'Carrara',            group: 'near',  from: 10, to: 10, via: 'Alexander Drive, then Gilston Road', measured: '10 min, 7.6 km' },
  { suburb: 'Worongary',          group: 'near',  from: 10, to: 15, via: 'Alexander Drive, then Gilston Road', measured: '11 min, 8.3 km' },
  { suburb: 'Merrimac',           group: 'south', from: 15, to: 15, via: 'State Route 42', far: 'around 10 km', measured: '12 min, 10.3 km' },
  { suburb: 'Mudgeeraba',         group: 'south', from: 15, to: 15, via: 'State Route 42', far: 'around 12 km', measured: '14 min, 12.3 km' },
  { suburb: 'Robina',             group: 'south', from: 20, to: 20, via: 'State Route 42, from the town centre', measured: '19 min, 14.2 km' },
  { suburb: 'Burleigh Heads',     group: 'south', from: 20, to: 20, via: 'State Route 42', measured: '19 min, 17.7 km' },
  { suburb: 'Varsity Lakes',      group: 'south', from: 20, to: 25, via: 'State Route 42', measured: '21 min, 18.0 km' },
  { suburb: 'Broadbeach',         group: 'coast', from: 25, to: 25, via: 'Nielsens Road', measured: '24 min, 16.6 km' },
  { suburb: 'Surfers Paradise',   group: 'coast', from: 25, to: 25, via: 'State Route 20', far: 'about 15 km', measured: '25 min, 15.3 km' },
  { suburb: 'Southport',          group: 'coast', from: 25, to: 25, via: 'State Route 20', measured: '21 min, 14.0 km (Google placed it in Labrador, next door)' },
  { suburb: 'Helensvale',         group: 'coast', from: 25, to: 25, via: 'the M1', measured: '24 min, 22.7 km' },
  { suburb: 'Coomera',            group: 'coast', from: 30, to: 30, via: 'the M1', measured: '26 min, 25.1 km' },
  { suburb: 'Tamborine Mountain', group: 'far',   from: 35, to: 35, via: 'Henri Robert Drive', measured: '33 min, 28.9 km' },
  { suburb: 'Brisbane city',      group: 'far',   from: 60, to: 60, via: 'the M1', far: 'around 76 km each way', measured: '57 min, 75.8 km' }
];

// 'about 10 to 15 minutes', 'under 10 minutes', 'about an hour'
export function driveTime(d) {
  if (d.under) return `under ${d.to} minutes`;
  if (d.to === 60 && d.from === 60) return 'about an hour';
  return `about ${d.from === d.to ? d.to : `${d.from} to ${d.to}`} minutes`;
}

// A comma list of suburbs or group names, in the order given.
export function drivesFor(names) {
  return names.split(',').map(n => n.trim()).flatMap(n => {
    const found = DRIVES.filter(d => d.suburb === n || d.group === n);
    if (!found.length) throw new Error(`No drive time for "${n}" in render/drives.js`);
    return found;
  });
}

// "It is under 10 minutes by car from Nerang, about 10 to 15 from Worongary and about 20 from Robina."
export function driveLine(names) {
  const parts = drivesFor(names).map((d, i) => i === 0
    ? `${driveTime(d)} by car from ${d.suburb}` : `${driveTime(d).replace(/ minutes$/, '')} from ${d.suburb}`);
  return `It is ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0]}.`;
}
// The longest of a set ("20 minutes"), and its spread ("15 to 25 minutes").
export const driveMost = (names) => `${Math.max(...drivesFor(names).map(d => d.to))} minutes`;
export function driveRange(names) {
  const list = drivesFor(names);
  return `${Math.min(...list.map(d => d.from || d.to))} to ${Math.max(...list.map(d => d.to))} minutes`;
}

export const WHERE_I_AM = 'Nerang, Worongary, Mudgeeraba, Robina';   // the four named on the homepage and the Reiki page
