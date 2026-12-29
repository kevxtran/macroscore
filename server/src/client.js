/* Who is asking: an IPv4 address, or the /64 network of an IPv6 address, because one connection owns all addresses in it. */
export function client(ip) {
  if (!ip?.includes(':')) return ip || 'local'; const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip); if (v4) return v4[1];
  const [a, b] = ip.toLowerCase().split('::'), l = a ? a.split(':') : [], r = b ? b.split(':') : []; return [...l, ...(b === undefined ? [] : Array(Math.max(0, 8 - l.length - r.length)).fill('0')), ...r].slice(0, 4).map(x => x.replace(/^0+(?=.)/, '')).join(':');
}
