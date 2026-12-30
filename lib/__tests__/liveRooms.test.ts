import { describe, it, expect } from 'vitest';
import { pickNewer } from '../liveRooms';
const base = { collectedAt: '2026-12-20', presets: [], cities: [], rooms: {} };
describe('최신 수집본 교체', () => {
  it('날짜가 더 새 것만 받고, 모양이 틀리면 무시', () => {
    expect(pickNewer(base, { ...base, collectedAt: '2026-12-24' })?.collectedAt).toBe('2026-12-24');
    expect(pickNewer(base, { ...base, collectedAt: '2026-12-19' })).toBeNull();
    expect(pickNewer(base, { collectedAt: '2026-12-24' })).toBeNull();
    expect(pickNewer(base, null)).toBeNull();
  });
  it('지역 구성이 다르면(이전 앱 수집본) 무시', () => {
    const b = { ...base, cities: [{ id: 'all', name: '전체' }] };
    expect(pickNewer(b, { ...b, collectedAt: '2026-12-24' })?.collectedAt).toBe('2026-12-24');
    expect(pickNewer(b, { ...b, collectedAt: '2026-12-24', cities: [{ id: 'busan', name: '부산' }] })).toBeNull();
  });
});
