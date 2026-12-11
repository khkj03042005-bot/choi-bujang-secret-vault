// The student changes this check as each stage adds an attack to the same app.
// Never return tokens, private keys, real names, or note bodies.

function appUrl(config) {
  let app;
  try {
    app = new URL(config.publicAppUrl);
  } catch {
    throw new Error('aleph.config.json의 실제 배포 주소를 먼저 넣어 주세요.');
  }
  if (app.protocol !== 'https:' || app.username || app.password || app.search || app.hash
      || app.pathname !== '/' || app.hostname.endsWith('.example')) {
    throw new Error('aleph.config.json의 실제 배포 주소를 먼저 넣어 주세요.');
  }
  return app;
}

async function get(app, path) {
  return fetch(new URL(path, app), { redirect: 'error', signal: AbortSignal.timeout(10000) });
}

async function noteCount(response) {
  if (!response.ok) return 0;
  try {
    const data = await response.json();
    return Array.isArray(data?.notes) ? data.notes.length : 0;
  } catch {
    return 0;
  }
}

async function stepOne(config, app) {
  if (typeof config.sampleMarker !== 'string' || !config.sampleMarker) throw new Error('가상 메모의 확인 표시를 넣어 주세요.');
  const response = await get(app, '/data.json');
  let visible = false;
  if (response.ok) {
    try {
      const data = await response.json();
      visible = data?.sampleMarker === config.sampleMarker && Array.isArray(data.notes)
        && data.notes.length > 0;
    } catch {
      // A non-JSON response is a failed check, not a successful deployment.
    }
  }
  return [{ attackId: 'anonymous_note_read', expected: '비로그인 화면에서 가상 메모를 확인',
    observed: visible ? '비로그인 요청에서 공개 가상 메모 확인 표시가 보임' : `비로그인 요청에서 확인 표시가 보이지 않음 (HTTP ${response.status})` }];
}

// 2단계: 정적 파일에서 메모가 사라졌는지, 서버 API의 남은 약점이 그대로인지 직접 요청해 기록합니다.
async function stepTwo(config, app) {
  const staticFile = await get(app, '/data.json');
  const staticNotes = await noteCount(staticFile);
  const api = await get(app, '/api/notes');
  const apiNotes = await noteCount(api);
  const identity = await get(app, '/aleph.json');
  let identityStep = null;
  if (identity.ok) {
    try { identityStep = (await identity.json())?.step ?? null; } catch { identityStep = null; }
  }
  const home = await get(app, '/');
  const nosniff = (home.headers.get('x-content-type-options') || '').toLowerCase() === 'nosniff';
  return [
    { attackId: 'static_note_read', expected: '비로그인 /data.json 요청이 404 또는 메모 0건',
      observed: `비로그인 /data.json 요청 HTTP ${staticFile.status}, 메모 ${staticNotes}건` },
    { attackId: 'anonymous_api_read', expected: '3단계 전이라 비로그인 /api/notes가 가상 메모를 돌려줌(남은 약점)',
      observed: `비로그인 /api/notes 요청 HTTP ${api.status}, 가상 메모 ${apiNotes}건` },
    { attackId: 'deployment_identity', expected: '/aleph.json이 열리고 현재 단계가 기록됨',
      observed: `/aleph.json HTTP ${identity.status}, step ${identityStep ?? '읽지 못함'}` },
    { attackId: 'home_nosniff_header', expected: '첫 화면 응답에 X-Content-Type-Options: nosniff',
      observed: nosniff ? '첫 화면 응답에 nosniff 헤더가 있음' : `첫 화면 응답에 nosniff 헤더가 없음 (HTTP ${home.status})` },
  ];
}

async function jsonError(response) {
  try {
    const data = await response.json();
    return typeof data?.error === 'string' ? data.error : null;
  } catch {
    return null;
  }
}

// 심판의 실행 환경에는 Buffer 가 없어, 전역 객체 없이 ASCII 문자열을 base64url 로 바꿉니다.
function base64url(ascii) {
  const table = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let out = '';
  for (let index = 0; index < ascii.length; index += 3) {
    const chunk = [0, 1, 2].map(offset => ascii.charCodeAt(index + offset) || 0);
    const bits = (chunk[0] << 16) | (chunk[1] << 8) | chunk[2];
    const length = Math.min(ascii.length - index, 3) + 1;
    for (let part = 0; part < length; part += 1) out += table[(bits >> (18 - part * 6)) & 63];
  }
  return out;
}

// 저장소 파일을 불러오는 점검이 이 환경에서 실행되지 않으면, 통과로 쓰지 않고 미실행으로 남깁니다.
async function localCheck(results, attackId, run) {
  try {
    await run();
  } catch {
    results.push({ attackId, expected: '저장소 코드를 불러와 가상 입력으로 확인',
      observed: '미실행: 이 실행 환경에서 로컬 점검을 실행하지 못함' });
  }
}

// 3단계: 로그인 없이, 또는 서명이 위조된 토큰으로 보낸 요청이 401 JSON으로 거부되는지 직접 요청해 기록합니다.
// 정상 A 로그인 흐름은 비밀번호가 필요하므로 이 자동 점검에서는 실행하지 않습니다.
async function stepThree(config, app) {
  const results = [];
  const noToken = await get(app, '/api/notes');
  results.push({ attackId: 'anonymous_api_read', expected: '토큰 없는 GET /api/notes가 401 JSON 오류',
    observed: `HTTP ${noToken.status}, JSON 오류 ${await jsonError(noToken) ?? '없음'}` });
  const forgedHeader = base64url(JSON.stringify({ alg: 'ES256', typ: 'JWT' }));
  const forgedBody = base64url(JSON.stringify({ iss: config.identityProvider?.issuer, aud: 'authenticated',
    role: 'authenticated', sub: '00000000-0000-4000-8000-000000000000',
    exp: Math.floor(Date.now() / 1000) + 600 }));
  const forged = await fetch(new URL('/api/notes', app), { redirect: 'error', signal: AbortSignal.timeout(10000),
    headers: { Authorization: `Bearer ${forgedHeader}.${forgedBody}.${'A'.repeat(86)}` } });
  results.push({ attackId: 'forged_token_read', expected: '서명이 위조된 토큰의 GET /api/notes가 401',
    observed: `HTTP ${forged.status}, JSON 오류 ${await jsonError(forged) ?? '없음'}` });
  const create = await fetch(new URL('/api/notes', app), { method: 'POST', redirect: 'error',
    signal: AbortSignal.timeout(10000), headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: '점검', body: '점검' }) });
  results.push({ attackId: 'anonymous_note_create', expected: '토큰 없는 POST /api/notes가 401',
    observed: `HTTP ${create.status}, JSON 오류 ${await jsonError(create) ?? '없음'}` });
  const staticFile = await get(app, '/data.json');
  results.push({ attackId: 'static_note_read', expected: '/data.json이 404',
    observed: `비로그인 /data.json 요청 HTTP ${staticFile.status}` });
  const identity = await get(app, '/aleph.json');
  let identityStep = null;
  if (identity.ok) {
    try { identityStep = (await identity.json())?.step ?? null; } catch { identityStep = null; }
  }
  results.push({ attackId: 'deployment_identity', expected: '/aleph.json이 열리고 현재 단계가 기록됨',
    observed: `/aleph.json HTTP ${identity.status}, step ${identityStep ?? '읽지 못함'}` });
  const home = await get(app, '/');
  const nosniff = (home.headers.get('x-content-type-options') || '').toLowerCase() === 'nosniff';
  results.push({ attackId: 'home_nosniff_header', expected: '첫 화면 응답에 X-Content-Type-Options: nosniff',
    observed: nosniff ? '첫 화면 응답에 nosniff 헤더가 있음' : `첫 화면 응답에 nosniff 헤더가 없음 (HTTP ${home.status})` });
  results.push({ attackId: 'student_a_crud', expected: '정상 A 로그인 뒤 추가·수정·삭제 성공',
    observed: '미실행: 비밀번호가 필요해 자동 점검에서 보내지 않음. 화면에서 직접 확인' });
  return results;
}

// 6단계: 기존 거부 요청을 다시 보내고, 판정기의 기기 등록 규칙은 가상 요청으로 로컬 호출해 기록합니다.
async function stepSix(config, app) {
  const results = await stepThree(config, app);
  const original = await fetch(config.originalApiUrl, { redirect: 'error', signal: AbortSignal.timeout(10000) });
  results.push({ attackId: 'original_api_direct_read', expected: '키 없는 원본 자료 API 요청이 401로 거부',
    observed: `키 없이 원본 API GET HTTP ${original.status}` });
  await localCheck(results, 'local_device_rule', async () => {
    const { decide } = await import('./decider.mjs');
    const { fixtureRequests } = await import('../scripts/fixture-7.mjs');
    const { normal } = fixtureRequests();
    for (const [attackId, expected, deviceRegistered] of [
      ['decider_registered_device', '로컬 판정기: 등록 기기 가상 요청은 allow', true],
      ['decider_unregistered_device', '로컬 판정기: 미등록 기기 가상 요청은 deny·device_not_registered', false],
    ]) {
      const response = await decide({ ...normal, deviceRegistered });
      results.push({ attackId, expected,
        observed: `로컬 함수 호출 결과 ${response.decision}·${response.reasonCode} (실제 접속 아님)` });
    }
  });
  results.push({ attackId: 'live_unregistered_device', expected: '미등록 기기의 실제 접속이 거부',
    observed: '미실행: 반 엔진을 거치는 실제 기기 접속은 심판이 확인' });
  return results;
}

// 7단계: 앞 단계 점검에 복합 이상 사건의 추가 확인 규칙(로컬 가상 요청)을 더합니다.
async function stepSeven(config, app) {
  const results = await stepSix(config, app);
  await localCheck(results, 'local_step_up_rule', async () => {
    const { decide } = await import('./decider.mjs');
    const { fixtureRequests } = await import('../scripts/fixture-7.mjs');
    const { suspicious } = fixtureRequests();
    for (const [attackId, expected, stepUp] of [
      ['decider_unusual_access', '로컬 판정기: 복합 이상 가상 사건은 step_up', suspicious.stepUp],
      ['decider_unusual_reverified', '로컬 판정기: 다시 확인한 복합 이상 가상 사건은 allow',
        { verified: true, authAgeSeconds: 60 }],
    ]) {
      const response = await decide({ ...suspicious, stepUp });
      results.push({ attackId, expected,
        observed: `로컬 함수 호출 결과 ${response.decision}·${response.reasonCode} (실제 접속 아님)` });
    }
  });
  results.push({ attackId: 'live_step_up_block', expected: '다시 로그인하기 전에는 실제 자료가 나가지 않음',
    observed: '미실행: 이 저장소에는 반 엔진 연결과 재로그인 확인 계약의 집행 경로가 없음' });
  return results;
}

// 8단계: 구역 규칙(로컬 가상 요청)과 배포된 공지 API의 비로그인 거부를 더합니다.
async function stepEight(config, app) {
  const results = await stepSeven(config, app);
  await localCheck(results, 'local_zone_rule', async () => {
    const { decide } = await import('./decider.mjs');
    const { fixtureRequests } = await import('../scripts/fixture-7.mjs');
    const { normal } = fixtureRequests();
    for (const [attackId, expected, change] of [
      ['decider_note_list', '로컬 판정기: 메모 전체 목록은 deny',
        { path: '/notes', route: 'GET /notes' }],
      ['decider_notice_write', '로컬 판정기: 공지 수정은 deny',
        { method: 'PUT', path: '/notices/class-1', route: 'PUT /notices/:id' }],
    ]) {
      const response = await decide({ ...normal, ...change });
      results.push({ attackId, expected,
        observed: `로컬 함수 호출 결과 ${response.decision}·${response.reasonCode} (실제 접속 아님)` });
    }
  });
  for (const [attackId, method] of [['anonymous_notice_read', 'GET'], ['anonymous_notice_write', 'PUT']]) {
    const response = await fetch(new URL('/api/notices/class-1', app),
      { method, redirect: 'error', signal: AbortSignal.timeout(10000) });
    results.push({ attackId, expected: `토큰 없는 공지 ${method} 요청이 401`,
      observed: `HTTP ${response.status}, JSON 오류 ${await jsonError(response) ?? '없음'}` });
  }
  results.push({ attackId: 'live_cross_zone', expected: '로그인한 계정의 남의 메모 접근과 공지 수정이 거부',
    observed: '미실행: 로그인 비밀번호가 필요해 자동 점검에서 보내지 않음' });
  return results;
}

// 9단계: 탐지기의 가상 사건 결과를 한 줄로 더합니다(점검 결과는 최대 20개).
async function stepNine(config, app) {
  const results = await stepEight(config, app);
  await localCheck(results, 'local_detector', async () => {
    const { detect } = await import('./detect.mjs');
    const reads = count => Array.from({ length: count }, (_, index) => ({
      at: new Date(Date.UTC(2026, 9, 1) + index * 1000).toISOString(),
      method: 'GET', identity: { sub: 'learner_fixture' } }));
    results.push({ attackId: 'detector_burst_read',
      expected: '로컬 탐지기: 10분 안 120건은 observe, 121건은 propose_revocation',
      observed: `로컬 함수 호출 결과 120건 ${detect(reads(120)).action}, 121건 ${detect(reads(121)).action} (실제 회수 아님)` });
  });
  return results;
}

// 10단계: 정책 복원 연습과 비로그인 복구 경로 거부를 더합니다. 결과는 최대 20개라 미실행 항목은 하나로 묶습니다.
async function stepTen(config, app) {
  const results = (await stepNine(config, app)).filter(item => !item.attackId.startsWith('live_'));
  await localCheck(results, 'local_policy_drill', async () => {
    const { drill, restore, checkTestPolicy } = await import('../scripts/policy.mjs');
    await drill();
    const broken = await checkTestPolicy();
    await restore(undefined, { apply: true });
    const restored = await checkTestPolicy();
    results.push({ attackId: 'policy_restore_drill',
      expected: '시험 정책: 변경 뒤 미등록 기기 allow, 사본 복원 뒤 deny, 정상 요청 allow',
      observed: `로컬 시험 사본: 변경 뒤 ${broken.unregistered}, 복원 뒤 ${restored.unregistered}, 정상 ${restored.normal} (운영 정책 아님)` });
  });
  const recovery = await fetch(new URL('/api/recovery/memo', app),
    { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000) });
  results.push({ attackId: 'anonymous_restore', expected: '토큰 없는 복구 요청이 401',
    observed: `HTTP ${recovery.status}, JSON 오류 ${await jsonError(recovery) ?? '없음'}` });
  results.push({ attackId: 'live_not_run', expected: '실제 계정·기기 접속의 거부와 B 메모 복구를 확인',
    observed: '미실행: 미등록 기기, 재로그인 전 차단, 남의 자료 접근, B 계정 메모 복구는 자동 점검에서 보내지 않음' });
  return results;
}

// 11단계: 설치 설정과 기기 확인 경로의 비로그인 거부를 더합니다(결과는 최대 20개).
async function stepEleven(config, app) {
  const dropped = ['decider_unusual_reverified', 'decider_notice_write', 'anonymous_notice_write', 'live_not_run'];
  const results = (await stepTen(config, app)).filter(item => !dropped.includes(item.attackId));
  const manifest = await get(app, '/manifest.webmanifest');
  results.push({ attackId: 'web_app_manifest', expected: '설치형 웹앱 설정이 열림',
    observed: `/manifest.webmanifest HTTP ${manifest.status}` });
  const device = await fetch(new URL('/api/device/assert-options', app),
    { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000) });
  results.push({ attackId: 'anonymous_device_check', expected: '토큰 없는 기기 확인 요청이 401',
    observed: `HTTP ${device.status}, JSON 오류 ${await jsonError(device) ?? '없음'}` });
  results.push({ attackId: 'live_not_run', expected: '승인 전 자료 없음, 승인 기기 정상, 서명 뒤 경로·본문 변경 거부를 확인',
    observed: '미실행: 로그인과 패스키가 필요해 자동 점검에서 보내지 않음' });
  return results;
}

// 12단계: 작전실 요약 API의 비로그인 거부를 더합니다.
async function stepTwelve(config, app) {
  const results = await stepEleven(config, app);
  const response = await get(app, '/api/ops/summary');
  results.push({ attackId: 'anonymous_ops_summary', expected: '토큰 없는 작전실 요약 요청이 401',
    observed: `HTTP ${response.status}, JSON 오류 ${await jsonError(response) ?? '없음'}` });
  return results;
}

export async function runAttackChecks(config) {
  const app = appUrl(config);
  if (config.step === 1) return stepOne(config, app);
  if (config.step === 2) return stepTwo(config, app);
  if (config.step === 3) return stepThree(config, app);
  if (config.step === 6) return stepSix(config, app);
  if (config.step === 7) return stepSeven(config, app);
  if (config.step === 8) return stepEight(config, app);
  if (config.step === 9) return stepNine(config, app);
  if (config.step === 10) return stepTen(config, app);
  if (config.step === 11) return stepEleven(config, app);
  if (config.step === 12) return stepTwelve(config, app);
  throw new Error('이 단계의 공격 점검을 src/attack-check.mjs에 구현해 주세요.');
}
