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

// alephEvidence 는 심판이 요청을 점검 ID와 연결하는 꼬리표입니다.
async function get(app, path, caseId, headers) {
  return fetch(new URL(path, app), { redirect: 'error', signal: AbortSignal.timeout(10000),
    ...(headers ? { headers } : {}),
    ...(caseId ? { alephEvidence: { caseId, requestKey: 'probe' } } : {}) });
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

// 심판의 격리 환경에는 Buffer 가 없어, 전역 객체 없이 ASCII 문자열을 base64url 로 바꿉니다.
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

// 보내지 않은 요청에는 결과를 계산해 채우지 않습니다.
const notRun = (attackId, expected, why) => ({ attackId, expected, observed: `미실행: ${why}` });

// 실제로 보낸 GET 요청의 HTTP 상태와 JSON 오류 코드만 기록합니다.
async function probe(app, path, attackId, expected, headers) {
  const response = await get(app, path, attackId, headers);
  const error = response.ok ? null : await jsonError(response);
  return { attackId, expected, observed: `GET ${path.startsWith('/') ? path : '원본 자료 API'} HTTP ${response.status}${error ? `, JSON 오류 ${error}` : ''}` };
}

// 12단계: 심판의 격리 환경은 GET·HEAD 요청만 허용합니다.
async function stepTwelve(config, app) {
  const forged = `${base64url(JSON.stringify({ alg: 'ES256', typ: 'JWT' }))}.${base64url(JSON.stringify({
    iss: config.identityProvider?.issuer, aud: 'authenticated', role: 'authenticated',
    sub: '00000000-0000-4000-8000-000000000000', exp: Math.floor(Date.now() / 1000) + 600 }))}.${'A'.repeat(86)}`;
  const write = 'GET·HEAD 가 아닌 요청은 보내지 않음';
  const local = '실제 API 요청을 보내지 않음. 가상 입력 시험은 npm run decider:test·detect:test';

  const home = await get(app, '/', 'home_nosniff_header');
  const nosniff = (home.headers.get('x-content-type-options') || '').toLowerCase() === 'nosniff';

  return [
    await probe(app, '/api/notes', 'anonymous_api_read', '토큰 없는 GET /api/notes가 401'),
    await probe(app, '/api/notes', 'forged_token_read', '서명이 위조된 토큰의 GET /api/notes가 401',
      { Authorization: `Bearer ${forged}` }),
    await probe(app, '/data.json', 'static_note_read', '/data.json이 404'),
    await probe(app, '/aleph.json', 'deployment_identity', '/aleph.json이 200'),
    { attackId: 'home_nosniff_header', expected: '첫 화면 응답에 X-Content-Type-Options: nosniff',
      observed: `GET / HTTP ${home.status}, nosniff 헤더 ${nosniff ? '있음' : '없음'}` },
    await probe(app, config.originalApiUrl, 'original_api_direct_read', '키 없는 원본 자료 API 요청이 401'),
    await probe(app, '/api/notices/class-1', 'anonymous_notice_read', '토큰 없는 공지 GET이 401'),
    await probe(app, '/manifest.webmanifest', 'web_app_manifest', '설치형 웹앱 설정이 200'),
    await probe(app, '/api/ops/summary', 'anonymous_ops_summary', '토큰 없는 작전실 요약 GET이 401'),
    notRun('anonymous_note_create', '토큰 없는 POST /api/notes가 401', write),
    notRun('anonymous_notice_write', '토큰 없는 공지 PUT이 401', write),
    notRun('anonymous_restore', '토큰 없는 복구 POST가 401', write),
    notRun('anonymous_device_check', '토큰 없는 기기 확인 POST가 401', write),
    notRun('student_a_crud', '정상 A 로그인 뒤 추가·수정·삭제 성공', '비밀번호가 필요함'),
    notRun('decider_unregistered_device', '미등록 기기의 접속이 거부', local),
    notRun('decider_unusual_access', '복합 이상 접속에 추가 확인', local),
    notRun('decider_note_list', '메모 전체 목록이 거부', local),
    notRun('detector_burst_read', '10분 안 121건 조회에 회수 제안', local),
    notRun('policy_restore_drill', '시험 정책 변경 뒤 사본 복원', '파일을 쓰는 점검. npm run policy 로 따로 확인'),
    notRun('live_not_run', '타인 메모 조회·서명 뒤 경로·본문 변경 거부와 승인 기기 정상 접속', '로그인과 패스키가 필요함'),
  ];
}

export async function runAttackChecks(config) {
  const app = appUrl(config);
  if (config.step === 1) return stepOne(config, app);
  if (config.step === 2) return stepTwo(config, app);
  if (config.step === 12) return stepTwelve(config, app);
  throw new Error('이 단계의 공격 점검을 src/attack-check.mjs에 구현해 주세요.');
}
