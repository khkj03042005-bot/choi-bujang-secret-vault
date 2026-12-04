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

export async function runAttackChecks(config) {
  const app = appUrl(config);
  if (config.step === 1) return stepOne(config, app);
  if (config.step === 2) return stepTwo(config, app);
  throw new Error('이 단계의 공격 점검을 src/attack-check.mjs에 구현해 주세요.');
}
