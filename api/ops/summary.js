// 12단계: GET /api/ops/summary — 탈환 작전실이 읽는 요약. 메모 본문·제목·사용자 번호·기기 ID는 담지 않습니다.
// "서버 기록"은 DB와 저장소 파일에서 읽은 값이고, practice 는 서버에서 가상 입력으로 함수를 호출한 결과입니다.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { database, requireUser, sendJson } from '../../lib/server.mjs';
import { RULE_IDS, decide } from '../../src/decider.mjs';
import { detect } from '../../src/detect.mjs';
import { fixtureRequests } from '../../scripts/fixture-7.mjs';

const readJson = path => {
  try { return JSON.parse(readFileSync(join(process.cwd(), path), 'utf8')); } catch { return null; }
};

async function practice() {
  const { normal, suspicious } = fixtureRequests();
  const decider = [];
  for (const [name, input] of [['정상 요청', normal], ['미등록 기기', { ...normal, deviceRegistered: false }],
    ['메모 전체 목록', { ...normal, path: '/notes', route: 'GET /notes' }], ['복합 이상 접속', suspicious]]) {
    const result = await decide(input);
    decider.push({ name, decision: result.decision, reasonCode: result.reasonCode });
  }
  const reads = count => Array.from({ length: count }, (_, index) => ({
    at: new Date(Date.UTC(2026, 9, 1) + index * 1000).toISOString(), method: 'GET', identity: { sub: 'learner_fixture' } }));
  const detector = [120, 121].map(count => ({ name: `10분 안 조회 ${count}건`, action: detect(reads(count)).action }));
  return { decider, detector };
}

// 읽지 못한 항목은 0이 아니라 null(미확인)로 둡니다.
export default async function handler(request, response) {
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    sendJson(response, 405, { error: 'METHOD_NOT_ALLOWED' });
    return;
  }
  const user = await requireUser(request, response);
  if (!user) return;
  const db = database();
  const devices = await db.from('device_credentials').select('approved').eq('owner_id', user.userId);
  const audit = await db.from('notes_audit').select('action, result, at').order('at', { ascending: false }).limit(5);
  const backup = await db.from('notes_backup').select('uid').limit(10);
  const config = readJson('aleph.config.json');
  const manifest = readJson('backup/policy/manifest.json');
  sendJson(response, 200, {
    checkedAt: new Date().toISOString(),
    step: config?.step ?? null,
    rules: RULE_IDS,
    allowedRoutes: config?.allowedRoutes ?? null,
    devices: devices.error ? null : { approved: devices.data.filter(item => item.approved === true).length,
      notApproved: devices.data.filter(item => item.approved !== true).length },
    audit: audit.error ? null : audit.data,
    backupCount: backup.error ? null : backup.data.length,
    snapshot: manifest ? { createdAt: manifest.createdAt,
      files: Object.fromEntries(Object.entries(manifest.sha256).map(([name, hash]) => [name, hash.slice(0, 12)])) } : null,
    practice: await practice(),
  });
}
