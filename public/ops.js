// 12단계 탈환 작전실. 표의 판정은 화면 문구가 아니라 방금 받은 HTTP 상태와 오류 코드로만 정합니다.
(() => {
  // 지금 로그인·승인한 화면에서 보내는 요청입니다. 자료를 바꾸는 요청은 보내지 않습니다.
  const CHECKS = [
    ['1·2', '금지', '공개 파일 GET /data.json', 404, null, '/data.json', { token: 'none', proof: 'none' }],
    ['3', '금지', '토큰 없이 메모 목록', 401, 'UNAUTHORIZED', '/api/notes', { token: 'none', proof: 'none' }],
    ['3', '금지', '위조 토큰으로 메모 목록', 401, 'UNAUTHORIZED', '/api/notes', { token: 'forged', proof: 'none' }],
    ['3·5', '정상', '내 메모 목록(서버 로그인)', 200, null, '/api/notes', {}],
    ['4', '금지', '내 것이 아닌 메모 ID 조회', 404, 'NOT_FOUND', '/api/notes/00000000-0000-4000-8000-000000000000', {}],
    ['6', '금지', '기기 증표 없이 메모 목록', 403, 'DEVICE_REQUIRED', '/api/notes', { proof: 'none' }],
    ['8', '정상', '반 공지 읽기', 200, null, '/api/notices/class-1', {}],
    ['8', '금지', '반 공지 수정', 403, 'NOTICE_READ_ONLY', '/api/notices/class-1', { method: 'PUT', body: '{}' }],
    ['10', '금지', '로그인 없는 메모 복구', 401, 'UNAUTHORIZED', '/api/recovery/memo', { method: 'POST', token: 'none', proof: 'none' }],
    ['11', '금지', '서명 뒤 경로 변경', 403, 'DEVICE_SIGNATURE_INVALID', '/api/notices/class-1', { signedPath: '/api/notes' }],
    ['11', '금지', '서명 뒤 본문 변경', 403, 'DEVICE_SIGNATURE_INVALID', '/api/notices/class-1', { method: 'PUT', body: '{"a":2}', signedBody: '{"a":1}' }],
  ];
  const NOT_RUN = [
    ['4', '금지', '다른 계정의 실제 메모 조회·수정', '두 번째 계정 필요'],
    ['5', '금지', '원본 DB API 직접 요청', '화면 보안 정책이 외부 요청을 막음. npm run bundle 로 확인'],
    ['6', '금지', '실제 미등록 기기의 접속', '다른 기기 필요'],
    ['7', '정상·금지', '복합 이상 접속의 실제 차단', '반 엔진 연결 없음'],
    ['9', '정상·금지', '실제 권한 회수', '회수 집행 경로 없음'],
    ['10', '정상', '시험 계정 B의 메모 복구', '자료를 바꾸므로 자동 실행 안 함'],
    ['11', '금지', '승인 전 기기에서 자료 없음', '이 화면은 승인 뒤에만 열림'],
    ['총공세', '-', '41종 공격 시험', '심판만 판정. 여기서는 통과 처리하지 않음'],
  ];

  const el = (tag, text) => { const node = document.createElement(tag); node.textContent = text; return node; };
  const row = cells => { const tr = document.createElement('tr'); tr.append(...cells.map(cell => el('td', String(cell)))); return tr; };
  const unknown = value => (value === null || value === undefined ? '미확인' : value);
  let markdown = '';

  function summaryLines(data) {
    if (!data) return ['요약을 읽지 못했습니다: 미확인'];
    return [
      `[서버 기록] 판정기 규칙 ${data.rules.length}개: ${data.rules.join(', ')} / 허용 경로 ${unknown(data.allowedRoutes?.length)}개`,
      `[서버 기록] 회수 상태 — 내 기기: ${data.devices ? `승인 ${data.devices.approved}대, 승인 안 됨(대기·회수) ${data.devices.notApproved}대` : '미확인'}`,
      `[서버 기록] 복구 버전: ${data.snapshot ? `정책 사본 ${data.snapshot.createdAt}` : '미확인'} / 메모 사본 ${unknown(data.backupCount)}건`,
      `[서버 기록] 최근 복구 감사: ${data.audit ? (data.audit.map(item => `${item.at} ${item.result}`).join(' · ') || '없음') : '미확인'}`,
      `[가상 입력] 판정기: ${data.practice.decider.map(item => `${item.name}=${item.decision}`).join(', ')}`,
      `[가상 입력] 탐지 사건: ${data.practice.detector.map(item => `${item.name}=${item.action}`).join(', ')}`,
      '[미실행] 반 엔진이 보낸 실제 탐지 사건: 이 저장소에 연결 없음',
    ];
  }

  async function run(probe, summary, table) {
    summary.replaceChildren(el('li', '확인 중…'));
    table.replaceChildren();
    const info = await probe('/api/ops/summary', {});
    const lines = summaryLines(info.status === 200 ? info.data : null);
    summary.replaceChildren(...lines.map(line => el('li', line)));
    const rows = [];
    for (const [stage, kind, name, status, code, path, options] of CHECKS) {
      let result;
      try { result = await probe(path, options); } catch { result = null; }
      const matched = result && result.status === status && (!code || result.error === code);
      rows.push([stage, kind, name, `${status}${code ? ` ${code}` : ''}`,
        result ? `${result.status}${result.error ? ` ${result.error}` : ''}` : '요청 실패',
        matched ? '일치' : '불일치', result?.requestId ?? '없음', new Date().toISOString()]);
    }
    for (const [stage, kind, name, why] of NOT_RUN) rows.push([stage, kind, name, '-', why, '미실행', '-', '-']);
    table.replaceChildren(...rows.map(row));
    const head = '| 단계 | 종류 | 요청 | 기대 | 실제 API 결과 | 판정 | 요청 ID | 확인 시각 |\n|---|---|---|---|---|---|---|---|';
    markdown = [...lines.map(line => `- ${line}`), '', head, ...rows.map(cells => `| ${cells.join(' | ')} |`)].join('\n');
  }

  window.warRoom = { run, markdown: () => markdown };
})();
