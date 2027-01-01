// 제주 호텔 최저가 수집기 — 마이리얼트립 공개 MCP searchStays(국내). 키 없음, 호출 간격 4초, 429면 대기.
// 도시 × 날짜마다 1~3페이지를 긁어 가격순으로 정렬해 저장한다. 결과는 "지금 예약 가능한 방"만 온다.
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';

const MCP_URL = 'https://mcp-servers.myrealtrip.com/mcp';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// 제주 호텔 최저가: 제주 안 지역별로 호텔·리조트만. 첫 칩 'all'은 따로 부르지 않고 지역 결과를 합쳐 고른다.
export const CITIES = [
  { id: 'all', name: '제주 전체' },
  { id: 'jeju-city', name: '제주시', kws: ['제주시 호텔', '제주공항 호텔'] },
  { id: 'seogwipo', name: '서귀포', kws: ['서귀포 호텔'] },
  { id: 'jungmun', name: '중문', kws: ['중문 호텔'] },
  { id: 'aewol', name: '애월·협재', kws: ['애월 호텔', '협재 호텔'] },
  { id: 'hamdeok', name: '함덕·성산', kws: ['함덕 호텔', '성산 호텔'] },
];
export const STAY_TYPES = ['HOTELS', 'RESORTS'];
// 검색어 매칭이 느슨해 다른 지역(군산·용인·양양 등)이 섞인다 → 상세의 region.city로 확인
export const REGION_CITY = /제주|서귀포/;
const REGION_CACHE = 'data/stay-region.json'; // gid → 이 지역 맞음(true)/아님(false), 매일 재사용
// 이름에 바다가 보인다는 단서 → 오션뷰 칩(선택 필터)용 표시
export const VIEW_WORDS = /(오션\s?뷰|ocean\s?view|씨\s?뷰|sea\s?view|바다|해변|비치|beach|해안|오션)/i;
export const PAGES = 3;
export const MIN_RATING = 4.0;
export const MIN_REVIEWS = 20;

let last = 0;
async function callTool(name, args) {
  for (let attempt = 0; ; attempt++) {
    const wait = last + 4000 - Date.now(); if (wait > 0) await sleep(wait); last = Date.now();
    const res = await fetch(MCP_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method: 'tools/call', params: { name, arguments: args } }), signal: AbortSignal.timeout(60000) });
    if ((res.status === 429 || res.status >= 500) && attempt < 3) { await sleep(20000 * (attempt + 1)); continue; }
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

// 싼 순 n개 + 오션뷰 싼 순 n개(겹치면 하나)를 가격순으로. 화면은 기본 앞 n개, 오션뷰 칩이면 oceanView만.
export function pickRooms(rows, n = 8) {
  const seen = new Set();
  const ok = rows.filter((r) => (r.rating ?? 0) >= MIN_RATING && r.reviews >= MIN_REVIEWS && r.priceKRW > 0)
    .sort((a, b) => a.priceKRW - b.priceKRW).filter((r) => (seen.has(r.url) ? false : (seen.add(r.url), true)))
    .map((r) => ({ ...r, name: cleanName(r.name), oceanView: VIEW_WORDS.test(r.name) }));
  const keep = new Set([...ok.slice(0, n), ...ok.filter((r) => r.oceanView).slice(0, n)]);
  return ok.filter((r) => keep.has(r));
}

// 한 날짜의 지역별 결과 → 셀 맵. 'all'은 모든 지역 결과를 합쳐 다시 고른다.
export function cellsFor(presetId, rowsByArea) {
  const out = {}; const all = [];
  for (const [id, rows] of Object.entries(rowsByArea)) { out[`${presetId}:${id}`] = { picked: pickRooms(rows), scanned: rows.length }; all.push(...rows); }
  out[`${presetId}:all`] = { picked: pickRooms(all), scanned: all.length };
  return out;
}

const gidOf = (url) => url.split('/').pop();
const saveCache = (cache) => { mkdirSync('data', { recursive: true }); writeFileSync(REGION_CACHE, JSON.stringify(Object.fromEntries([...cache].filter(([, v]) => typeof v === 'boolean')))); };
// 싼 순으로 고른 뒤 지역 미확인 숙소만 상세 조회 → 다른 지역이면 빼고 다시 고른다. 조회 실패(null)는 빼지 않는다.
export async function pickVerified(rows, cache, lookup, n = 8) {
  for (;;) {
    const picked = pickRooms(rows.filter((r) => cache.get(gidOf(r.url)) !== false), n);
    const unknown = picked.filter((r) => !cache.has(gidOf(r.url)));
    if (!unknown.length) return picked;
    for (const r of unknown) {
      const city = await lookup(gidOf(r.url));
      cache.set(gidOf(r.url), city == null ? null : REGION_CITY.test(city));
      if (city != null && !REGION_CITY.test(city)) console.error(`  지역 아님: ${r.name} (${city})`);
    }
  }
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
  const cache = new Map(existsSync(REGION_CACHE) ? Object.entries(JSON.parse(readFileSync(REGION_CACHE, 'utf8'))) : []);
  for (const d of presets) {
    const byArea = {};
    for (const c of cities) {
      if (!c.kws) continue;
      const rows = (byArea[c.id] = []);
      for (const kw of c.kws) for (let page = 1; page <= pages; page++) {
        try {
          const r = await callTool('searchStays', { keyword: kw, checkIn: d.checkIn, checkOut: d.checkOut, adultCount: 2, isDomestic: true, size: 40, page, stayTypes: STAY_TYPES });
          const parsed = parseStays(r); rows.push(...parsed); if (parsed.length === 0) break;
        } catch (e) { console.error(`${c.id} ${d.id} ${kw} p${page}: ${e.message}`); break; }
      }
    }
    const lookup = async (gid) => { try { return (await callTool('getStayDetail', { gid: Number(gid), checkIn: d.checkIn, checkOut: d.checkOut })).property?.region?.city ?? null; } catch { return null; } };
    for (const rows of [...Object.values(byArea), Object.values(byArea).flat()]) await pickVerified(rows, cache, lookup);
    const ok = Object.fromEntries(Object.entries(byArea).map(([id, rows]) => [id, rows.filter((r) => cache.get(gidOf(r.url)) !== false)]));
    const cells = cellsFor(d.id, ok); Object.assign(rooms, cells);
    saveCache(cache); // 중간에 끊겨도 지역 확인 결과는 남긴다
    for (const [k, v] of Object.entries(cells)) console.error(`${k}: scanned ${v.scanned}, picked ${v.picked.length}`);
  }
  // collectedAt: KST "YYYY-MM-DD HH:MM" — 3시간마다 갱신, 화면(liveRooms)은 문자열 비교로 최신 판별
  return { collectedAt: new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 16).replace('T', ' '), presets, cities: cities.map(({ id, name }) => ({ id, name })), rooms };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const smoke = process.argv.includes('--smoke');
  const data = await collect(smoke ? { cities: CITIES.slice(0, 3), presets: datePresets().slice(0, 1), pages: 2 } : {});
  mkdirSync('data', { recursive: true });
  const out = smoke ? 'data/rooms.smoke.json' : 'data/rooms.json';
  writeFileSync(out, JSON.stringify(data, null, 1));
  console.error('wrote', out, Object.keys(data.rooms).length, 'cells');
}
