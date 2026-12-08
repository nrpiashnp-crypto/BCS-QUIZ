/* লিয়ানা বুকস ইউটিউব চ্যানেলের নতুন ভিডিওর তালিকা, /video/ পাতার জন্য।
   GET /api/videos → {ok, videos:[{id, url, title, desc, date}, …]} (নতুনটা আগে, ইউটিউবের ফ্রি RSS-এ শেষ ১৫টা)
   চ্যানেলে প্রকাশ হলেই এখানে আসে; হাতে কিছু যোগ করা লাগে না, বিল্ডও লাগে না।
   ইউটিউবকে প্রতিবার ডাকা নয়: প্রান্তে ৩০ মিনিট ক্যাশ। কোনো চাবি বা টাকার API নেই।
   পুরোনো রিল আর হাতে লেখা বাংলা শিরোনাম/লাইন থাকে video/reels.json-এ; পাতা দুটো মিলিয়ে দেখায়। */
export const CHANNEL = 'UCAi7w0JjQmSR9109i5kwo_A'; // https://www.youtube.com/@bookslyanna
const FEED = 'https://www.youtube.com/feeds/videos.xml?channel_id=' + CHANNEL;
const TTL = 1800;

const ENT = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'"};
const dec = s => String(s || '').replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos);/gi, (m, e) =>
  e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e.toLowerCase()]);
const tag = (x, t) => { const m = x.match(new RegExp('<' + t + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + t + '>')); return m ? dec(m[1]).trim() : ''; };

export function parse(xml) {
  const out = [];
  for (const m of String(xml).matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const e = m[1], id = tag(e, 'yt:videoId');
    if (!/^[\w-]{11}$/.test(id)) continue;
    const href = (e.match(/<link rel="alternate" href="([^"]+)"/) || [])[1] || '';
    out.push({id, url: /^https:\/\/www\.youtube\.com\//.test(href) ? dec(href) : 'https://www.youtube.com/watch?v=' + id,
      title: tag(e, 'title'), desc: tag(e, 'media:description').slice(0, 600), date: tag(e, 'published')});
  }
  return out;
}

const json = (o, status = 200) => new Response(JSON.stringify(o), {status, headers: {
  'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': status === 200 ? 'public, max-age=900' : 'no-store'}});

export async function onRequest({request}) {
  if (request.method !== 'GET') return json({ok: false}, 405);
  const cache = typeof caches !== 'undefined' ? caches.default : null, key = new Request(new URL('/api/videos', request.url).toString());
  if (cache) { const hit = await cache.match(key); if (hit) return hit; }
  try {
    const r = await fetch(FEED, {cf: {cacheTtl: TTL, cacheEverything: true}});
    if (!r.ok) return json({ok: false, videos: []}, 502);
    const res = json({ok: true, videos: parse(await r.text())});
    if (cache) await cache.put(key, res.clone());
    return res;
  } catch (e) { return json({ok: false, videos: []}, 502); }
}
