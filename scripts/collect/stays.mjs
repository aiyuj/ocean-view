// 빈방 최저가 수집기 — 마이리얼트립 공개 MCP searchStays(국내). 키 없음, 호출 간격 4초, 429면 대기.
// 도시 × 날짜마다 1~3페이지를 긁어 가격순으로 정렬해 저장한다. 결과는 "지금 예약 가능한 방"만 온다.
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';

const MCP_URL = 'https://mcp-servers.myrealtrip.com/mcp';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const CITIES = [
  { id: 'busan', name: '부산', kws: ['부산 오션뷰', '부산 호텔', '부산 펜션'] },
  { id: 'gangneung', name: '강릉', kws: ['강릉 오션뷰', '강릉 호텔', '강릉 펜션'] },
  { id: 'sokcho', name: '속초', kws: ['속초 오션뷰', '속초 호텔', '속초 펜션'] },
  { id: 'yangyang', name: '양양', kws: ['양양 오션뷰', '양양 호텔', '양양 펜션'] },
  { id: 'yeosu', name: '여수', kws: ['여수 오션뷰', '여수 호텔', '여수 펜션'] },
  { id: 'jeju', name: '제주', kws: ['제주 오션뷰', '제주 호텔', '제주 펜션'] },
  { id: 'donghae', name: '동해', kws: ['동해 오션뷰', '동해 호텔', '동해 펜션'] },
  { id: 'geoje', name: '거제', kws: ['거제 오션뷰', '거제 호텔', '거제 펜션'] },
];
// 이름에 바다가 보인다는 단서가 있는 숙소만 (검색어만으로는 섞여 들어옴)
export const VIEW_WORDS = /(오션\s?뷰|ocean\s?view|씨\s?뷰|sea\s?view|바다|해변|비치|beach|해안|오션)/i;
export const PAGES = 2;
export const MIN_RATING = 4.0;
export const MIN_REVIEWS = 5; // 오션뷰 펜션은 리뷰가 적어 문턱을 낮춤

let last = 0;
async function callTool(name, args) {
  for (let attempt = 0; ; attempt++) {
    const wait = last + 4000 - Date.now(); if (wait > 0) await sleep(wait); last = Date.now();
    const res = await fetch(MCP_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method: 'tools/call', params: { name, arguments: args } }), signal: AbortSignal.timeout(60000) });
    if (res.status === 429 && attempt < 3) { await sleep(20000 * (attempt + 1)); continue; }
    if (!res.ok) throw new Error(`MCP ${name} HTTP ${res.status}`);
    const json = await res.json();
    const text = json.result?.content?.[0]?.text; if (!text) throw new Error(`MCP ${name}: empty`);
    return JSON.parse(text);
  }
}

// 위젯 트리 → {name, rating, reviews, priceKRW, freeCancel, image, url}
export function parseStays(result) {
  const out = [];
  const items = result?.widget?.children ?? [];
  for (const it of items) {
    const acc = { texts: [], badges: [], image: null, url: null };
    const walk = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) return n.forEach(walk);
      if (n.type === 'Text' && n.value) acc.texts.push(String(n.value));
      if (n.type === 'Badge' && n.label) acc.badges.push(String(n.label));
      if (n.type === 'Image' && n.src && !acc.image) acc.image = n.src;
      if (n.onClickAction?.url && !acc.url) acc.url = n.onClickAction.url;
      for (const v of Object.values(n)) if (v && typeof v === 'object') walk(v);
    };
    walk(it);
    const name = acc.texts[0]; if (!name || !acc.url) continue;
    const star = acc.texts.map((t) => t.match(/⭐\s*([\d.]+)\s*\(([\d,]+)\)/)).find(Boolean);
    const price = acc.texts.map((t) => t.match(/([\d,]+)원\s*\/\s*박/)).find(Boolean);
    if (!price) continue;
    out.push({ name, rating: star ? Number(star[1]) : null, reviews: star ? Number(star[2].replace(/,/g, '')) : 0,
      priceKRW: Number(price[1].replace(/,/g, '')), freeCancel: acc.badges.includes('무료취소'), image: acc.image, url: acc.url.split('?')[0] });
  }
  return out;
}

// ★최저가보장★ 같은 판매 장식은 뗀다
export const cleanName = (n) => n.replace(/[★☆▶◀【】\[\]]+[^★☆▶◀【】\[\]]*[★☆▶◀】\]]+/g, ' ').replace(/\s+/g, ' ').trim();

export function pickRooms(rows, n = 8) {
  const seen = new Set();
  return rows.filter((r) => VIEW_WORDS.test(r.name) && (r.rating ?? 0) >= MIN_RATING && r.reviews >= MIN_REVIEWS && r.priceKRW > 0)
    .sort((a, b) => a.priceKRW - b.priceKRW).filter((r) => (seen.has(r.url) ? false : (seen.add(r.url), true))).slice(0, n).map((r) => ({ ...r, name: cleanName(r.name) }));
}

// 날짜 프리셋: 이번 주말·연말(12/31)·1/1 해돋이·다음 주말. 지난 날짜는 뺀다.
export function datePresets(now = new Date()) {
  const kst = new Date(now.getTime() + 9 * 3600_000); const y = kst.getUTCFullYear();
  const ymd = (d) => d.toISOString().slice(0, 10);
  const today = ymd(kst);
  const sat = new Date(kst); sat.setUTCDate(sat.getUTCDate() + ((6 - sat.getUTCDay() + 7) % 7 || 7));
  const nextSat = new Date(sat); nextSat.setUTCDate(nextSat.getUTCDate() + 7);
  const list = [
    { id: 'weekend', label: `이번 주말 ${sat.getUTCMonth() + 1}/${sat.getUTCDate()}`, checkIn: ymd(sat) },
    { id: 'nye', label: '12/31 연말', checkIn: `${y}-12-31` },
    { id: 'sunrise', label: '1/1 해돋이', checkIn: `${y + 1}-01-01` },
    { id: 'weekend2', label: `다음 주말 ${nextSat.getUTCMonth() + 1}/${nextSat.getUTCDate()}`, checkIn: ymd(nextSat) },
  ].filter((p) => p.checkIn >= today);
  const uniq = new Map(); for (const p of list) if (!uniq.has(p.checkIn)) uniq.set(p.checkIn, p);
  return [...uniq.values()].map((p) => { const o = new Date(p.checkIn + 'T00:00:00Z'); o.setUTCDate(o.getUTCDate() + 1); return { ...p, checkOut: ymd(o) }; });
}

export async function collect({ cities = CITIES, presets = datePresets(), pages = PAGES } = {}) {
  const rooms = {};
  for (const d of presets) for (const c of cities) {
    const rows = [];
    for (const kw of c.kws ?? [c.kw]) for (let page = 1; page <= pages; page++) {
      try {
        const r = await callTool('searchStays', { keyword: kw, checkIn: d.checkIn, checkOut: d.checkOut, adultCount: 2, isDomestic: true, size: 40, page });
        const parsed = parseStays(r); rows.push(...parsed); if (parsed.length === 0) break;
      } catch (e) { console.error(`${c.id} ${d.id} ${kw} p${page}: ${e.message}`); break; }
    }
    rooms[`${d.id}:${c.id}`] = { picked: pickRooms(rows), scanned: rows.length };
    console.error(`${d.id} ${c.id}: scanned ${rows.length}, picked ${rooms[`${d.id}:${c.id}`].picked.length}`);
  }
  return { collectedAt: new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10), presets, cities: cities.map(({ id, name }) => ({ id, name })), rooms };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const smoke = process.argv.includes('--smoke');
  const data = await collect(smoke ? { cities: CITIES.slice(0, 2), presets: datePresets().slice(0, 1), pages: 2 } : {});
  mkdirSync('data', { recursive: true });
  const out = smoke ? 'data/rooms.smoke.json' : 'data/rooms.json';
  writeFileSync(out, JSON.stringify(data, null, 1));
  console.error('wrote', out, Object.keys(data.rooms).length, 'cells');
}
