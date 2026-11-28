export function campusDay(now = new Date(), zone = process.env.CAMPUS_TIME_ZONE || 'Asia/Baghdad') {
  return new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
}

// Return the first anchored date strictly after the cutoff. Never advance from a clamped date.
export function nextDate(anchor,unit,interval,after) {
  if (anchor > after) return anchor;
  if (unit === 'once') return null;
  const a = new Date(anchor+'T00:00:00Z'), b = new Date(after+'T00:00:00Z');
  if (unit === 'day' || unit === 'week') {
    const step = interval*(unit==='week'?7:1)*86400000;
    const next = new Date(+a+(Math.floor((b-a)/step)+1)*step);
    return next.getUTCFullYear()>9999?null:next.toISOString().slice(0,10);
  }
  const step = interval*(unit==='year'?12:1);
  const months = (b.getUTCFullYear()-a.getUTCFullYear())*12+b.getUTCMonth()-a.getUTCMonth();
  function at(n) {
    const end = new Date(Date.UTC(a.getUTCFullYear(),a.getUTCMonth()+n*step+1,0));
    if(end.getUTCFullYear()>9999) return null;
    end.setUTCDate(Math.min(end.getUTCDate(),a.getUTCDate()));
    return end.toISOString().slice(0,10);
  }
  const n = Math.floor(months/step), date = at(n);
  return date>after?date:at(n+1);
}
