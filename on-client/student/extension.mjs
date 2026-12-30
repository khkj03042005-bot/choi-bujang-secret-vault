// 이 파일은 학생이 같은 프로젝트에서 이어서 구현합니다.
// 제공 UI를 받은 것만으로 단계 완료를 인정하지 않습니다.
export function createStudentView() {
  return {
    renderIdentity({ me, devices, sessions }) {
      // 호출할 때마다 새 DOM 을 만든다. 이전 값을 보관하지 않으므로 오류 때 옛 사용자 값이 남지 않는다.
      const DEVICE = {
        compliant: ['보안 기준 충족', 'ok'],
        noncompliant: ['보안 기준 미충족', 'error'],
        unknown: ['확인 불가', 'empty'],
      };
      const SESSION = {
        active: ['활성', 'ok'],
        expired: ['만료', 'error'],
        revoked: ['철회됨', 'error'],
        unknown: ['확인 불가', 'empty'],
      };
      const MODES = { demo: '예제 자료', disconnected: '연결 없음', unknown: '확인 불가' };

      const line = (text, kind) => {
        const node = document.createElement('p');
        node.textContent = text;
        if (kind) node.className = `state state-${kind}`;
        return node;
      };
      const statusLine = (title, table, status) => {
        const [label, kind] = Object.hasOwn(table, status) ? table[status] : table.unknown;
        return line(`${title}: ${label}`, kind);
      };
      const text = (value) => (typeof value === 'string' && value ? value : '확인 불가');

      const section = (title, resource, renderData) => {
        const box = document.createElement('section');
        const heading = document.createElement('h3');
        heading.textContent = title;
        box.append(heading);
        if (Object.hasOwn(MODES, resource.mode)) box.append(line(`자료 상태: ${MODES[resource.mode]}`, 'empty'));
        if (resource.status === 'loading') box.append(line('불러오는 중', 'loading'));
        else if (resource.status === 'error') box.append(line(`연결 실패: ${text(resource.error?.message)}`, 'error'));
        else if (resource.status === 'ok' && resource.data) box.append(...renderData(resource.data));
        else box.append(line('확인 불가', 'empty'));
        return box;
      };

      const list = (items, emptyText, renderItem) => {
        if (!Array.isArray(items)) return [line('확인 불가', 'empty')];
        if (items.length === 0) return [line(emptyText, 'empty')];
        const ul = document.createElement('ul');
        for (const item of items) {
          const li = document.createElement('li');
          li.append(...renderItem(item));
          ul.append(li);
        }
        return [ul];
      };

      const root = document.createElement('div');
      root.append(
        section('로그인 계정·현재 기기·현재 세션', me, ({ user, device, session }) => [
          line(`사용자: ${text(user?.label)} (ID: ${text(user?.id)})`),
          line(`현재 기기: ${text(device?.label)} (ID: ${text(device?.id)})`),
          statusLine('현재 기기 상태', DEVICE, device?.status),
          line(`현재 세션 ID: ${text(session?.id)}`),
          statusLine('현재 세션 상태', SESSION, session?.status),
        ]),
        section('기기 목록', devices, (items) => list(items, '표시할 기기 없음', (device) => [
          line(`기기: ${text(device?.label)} (ID: ${text(device?.id)})`),
          statusLine('기기 상태', DEVICE, device?.status),
        ])),
        section('로그인 세션 목록', sessions, (items) => list(items, '표시할 세션 없음', (session) => [
          line(`세션 ID: ${text(session?.id)}`),
          statusLine('세션 상태', SESSION, session?.status),
        ])),
      );
      return root;
    },
    renderDecision({ status, data, error, appId }) {
      const DECISIONS = {
        allow: ['접근 허용(allow)', 'ok', '정책상 접근 허용입니다. 실제 앱 접속 성공을 뜻하지 않습니다.'],
        deny: ['접근 거부(deny)', 'error', '이 앱에 대한 접근이 거부되었습니다.'],
        challenge: ['추가 확인 필요(challenge)', 'loading', '추가 인증 또는 확인이 필요합니다. 이 앱은 확인 절차를 대신 수행하지 않습니다.'],
        unknown: ['판정 확인 불가(unknown)', 'empty', '판정을 확인할 수 없습니다. 접근이 허용되지 않은 상태로 다루세요.'],
      };

      const root = document.createElement('div');
      const line = (text, kind) => {
        const node = document.createElement('p');
        node.textContent = text;
        if (kind) node.className = `state state-${kind}`;
        root.append(node);
      };
      const text = (value) => (typeof value === 'string' && value ? value : '확인 불가');
      const time = (value) => {
        const date = new Date(text(value));
        return Number.isNaN(date.getTime()) ? '확인 불가' : date.toLocaleString('ko-KR');
      };

      if (status === 'idle') {
        line('앱을 골라 접속을 요청하세요.', 'empty');
        return root;
      }
      line(`요청한 앱 ID: ${text(appId)}`);
      if (status === 'loading') {
        line('판정 확인 중', 'loading');
      } else if (status === 'error') {
        line(`요청 실패: ${text(error?.message)}`, 'error');
        line('접근 거부(deny) 판정이 아닙니다. 판정을 받지 못했으므로 접근이 허용되지 않은 상태로 다루세요.', 'empty');
      } else if (status === 'ok' && data) {
        const [label, kind, note] = Object.hasOwn(DECISIONS, data.decision) ? DECISIONS[data.decision] : DECISIONS.unknown;
        line(`판정: ${label}`, kind);
        line(note);
        line(`판정 이유: ${text(data.reason)}`);
        line(`판정 시각: ${time(data.checkedAt)}`);
      } else {
        line('판정 확인 불가(unknown)', 'empty');
      }
      return root;
    },
    renderEvents({ status, data, error }) {
      // 호출할 때마다 새 DOM 을 만든다. 다시 불러오면 이전 목록·필터·상세 선택이 모두 초기화된다.
      const KINDS = { access: '접속 기록', xdr: 'XDR 경보' };
      const STATES = {
        access: ['접속 상태', { allowed: '허용됨', denied: '거부됨', unknown: '확인 불가' }],
        session: ['세션 상태', { active: '활성', expired: '만료', revoked: '철회됨', unknown: '확인 불가' }],
        device: ['기기 상태', { compliant: '보안 기준 충족', noncompliant: '보안 기준 미충족', unknown: '확인 불가' }],
      };

      const make = (tag, text, kind) => {
        const node = document.createElement(tag);
        if (text !== undefined) node.textContent = text;
        if (kind) node.className = `state state-${kind}`;
        return node;
      };
      const stateText = (key, value) => {
        const table = STATES[key][1];
        return Object.hasOwn(table, value) ? `${table[value]}(${value})` : '확인 불가(unknown)';
      };
      const kindText = (kind) => (Object.hasOwn(KINDS, kind) ? `${KINDS[kind]}(${kind})` : `종류 확인 불가(${kind})`);
      const appText = (appId) => appId || '앱 확인 불가';
      const timeText = (at) => {
        const date = new Date(at);
        return Number.isNaN(date.getTime()) ? '시각 확인 불가' : `${date.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })} (KST)`;
      };

      const root = make('div');
      if (status === 'loading') {
        root.append(make('p', '기록을 불러오는 중', 'loading'));
        return root;
      }
      if (status !== 'ok' || !Array.isArray(data)) {
        if (error?.code === 'CONTRACT_MISMATCH') root.append(make('p', '확인 불가: 서버 응답 형식을 확인할 수 없습니다.', 'error'));
        root.append(make('p', `기록을 불러오지 못했습니다: ${error?.message || '원인 확인 불가'}`, 'error'));
        return root;
      }
      if (data.length === 0) {
        root.append(make('p', '표시할 기록이 없습니다', 'empty'));
        return root;
      }

      // 원본 배열은 그대로 두고 복사본을 최신순으로 정렬한다.
      const events = [...data].sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
      const count = make('p');
      count.setAttribute('role', 'status');
      const listBox = make('div');

      const filter = (name, values, optionText) => {
        const label = make('label', `${name} `);
        const select = make('select');
        select.setAttribute('aria-label', name);
        for (const value of ['all', ...new Set(values)]) {
          const option = make('option', value === 'all' ? '전체' : optionText(value));
          option.value = value;
          select.append(option);
        }
        select.addEventListener('change', () => renderList());
        label.append(select);
        return [label, select];
      };
      const [kindLabel, kindSelect] = filter('기록 종류', events.map((e) => e.kind), kindText);
      const [appLabel, appSelect] = filter('업무 앱', events.map((e) => e.appId).filter(Boolean), (v) => v);
      const [accessLabel, accessSelect] = filter('접속 상태', events.map((e) => e.state?.access).filter(Boolean), (v) => stateText('access', v));
      const filters = make('p');
      filters.append(kindLabel, ' ', appLabel, ' ', accessLabel);

      const detailOf = (event) => {
        const box = make('div');
        box.setAttribute('data-student-event-detail', event.id);
        box.append(make('p', `사건 ID: ${event.id}`), make('p', `업무 앱 ID: ${appText(event.appId)}`));
        for (const [title, rows] of [['근거(evidence)', event.evidence], ['규칙(rules)', event.rules]]) {
          box.append(make('h4', title));
          if (!Array.isArray(rows) || rows.length === 0) {
            box.append(make('p', '표시할 항목 없음'));
            continue;
          }
          const ul = make('ul');
          for (const row of rows) ul.append(make('li', `${row.id}: ${row.text}`));
          box.append(ul);
        }
        box.append(make('h4', '상태'));
        for (const key of ['access', 'session', 'device']) {
          box.append(make('p', `${STATES[key][0]}: ${stateText(key, event.state?.[key])}`));
        }
        // 연결되지 않은 조치: 비활성 버튼과 안내만 둔다. 클릭 처리와 요청은 없다. 목록이 비어 있으면 아무것도 만들지 않는다.
        for (const action of event.supportedActions ?? []) {
          const unsupported = make('button', `${action} 미지원`);
          unsupported.type = 'button';
          unsupported.disabled = true;
          unsupported.className = 'btn';
          box.append(unsupported, make('p', '아직 지원하지 않는 조치입니다. 조치 실행 연결은 준비 중입니다.'));
        }
        return box;
      };

      let opened = null; // 지금 열린 상세 { box, button }
      const closeDetail = () => {
        if (!opened) return;
        opened.box.remove();
        opened.button.setAttribute('aria-expanded', 'false');
        opened = null;
      };

      function renderList() {
        closeDetail();
        const shown = events.filter((e) =>
          (kindSelect.value === 'all' || e.kind === kindSelect.value)
          && (appSelect.value === 'all' || e.appId === appSelect.value)
          && (accessSelect.value === 'all' || e.state?.access === accessSelect.value));
        count.textContent = `표시 ${shown.length}건 / 전체 ${events.length}건`;
        if (shown.length === 0) {
          listBox.replaceChildren(make('p', '필터 조건에 맞는 기록이 없습니다', 'empty'));
          return;
        }
        const ul = make('ul');
        for (const event of shown) {
          const li = make('li');
          li.setAttribute('data-student-event-id', event.id);
          li.append(
            make('p', `사건 ID: ${event.id}`),
            make('p', `시각: ${timeText(event.at)}`),
            make('p', `종류: ${kindText(event.kind)}`),
            make('p', `업무 앱: ${appText(event.appId)}`),
            make('p', `요약: ${event.summary}`),
          );
          const button = make('button', `${event.id} 상세`);
          button.type = 'button';
          button.className = 'btn';
          button.setAttribute('aria-expanded', 'false');
          button.addEventListener('click', () => {
            const wasOpen = opened?.button === button;
            closeDetail();
            if (wasOpen) return;
            opened = { box: detailOf(event), button };
            button.setAttribute('aria-expanded', 'true');
            li.append(opened.box);
          });
          li.append(button);
          ul.append(li);
        }
        listBox.replaceChildren(ul);
      }

      root.append(filters, count, listBox);
      renderList();
      return root;
    },
    renderStatus({ devices, sessions, notifications, diagnostics, mode }) {
      // 호출할 때마다 새 DOM 을 만든다. 다시 불러와 성공하면 이전 실패 안내는 남지 않는다. 스스로 다시 요청하지 않는다.
      const DEVICE = { compliant: '보안 기준 충족', noncompliant: '보안 기준 미충족', unknown: '확인 불가' };
      const SESSION = { active: '활성', expired: '만료', revoked: '철회됨', unknown: '확인 불가' };
      const RESOURCES = { me: '로그인 정보', apps: '업무 앱', events: '보안 기록', devices: '기기', sessions: '세션', access: '접속 판정', diagnostics: '도움정보' };
      const MODES = { demo: '예제 자료', disconnected: '연결 없음', unknown: '확인 불가' };

      const root = document.createElement('div');
      const add = (tag, text, kind) => {
        const node = document.createElement(tag);
        node.textContent = text;
        if (kind) node.className = `state state-${kind}`;
        root.append(node);
        return node;
      };
      const stateText = (table, value) => (Object.hasOwn(table, value) ? `${table[value]}(${value})` : '확인 불가(unknown)');
      const failure = (what, error) => {
        const timeout = String(error?.code).includes('TIMEOUT') ? ' (시간 초과)' : '';
        add('p', `${what} 불러오지 못했습니다${timeout}: ${error?.message || '원인 확인 불가'}`, 'error');
      };
      const RETRY = '다시 시도는 위쪽 다시 불러오기 버튼을 직접 누르세요.';

      if (Object.hasOwn(MODES, mode)) add('p', `자료 상태: ${MODES[mode]}`, 'empty');

      const list = (resource, { loading, what, empty, line }) => {
        if (resource.status === 'loading') return add('p', loading, 'loading');
        if (resource.status !== 'ok' || !Array.isArray(resource.data)) {
          failure(what, resource.error);
          return add('p', RETRY);
        }
        if (resource.data.length === 0) return add('p', empty, 'empty');
        const ul = add('ul', '');
        for (const item of resource.data) {
          const li = document.createElement('li');
          li.textContent = line(item);
          ul.append(li);
        }
        return ul;
      };

      add('h3', '등록 기기');
      list(devices, {
        loading: '기기 목록을 불러오는 중', what: '기기 목록을', empty: '등록된 기기가 없습니다',
        line: (d) => `${d.label || d.id}: ${stateText(DEVICE, d.status)}`,
      });

      add('h3', '현재 세션');
      add('p', '세션은 지금 검증된 연결 하나만 표시합니다. 지난 세션 목록이 아닙니다.');
      list(sessions, {
        loading: '현재 세션을 불러오는 중', what: '현재 세션을', empty: '현재 연결이 없습니다',
        line: (s) => `${s.id}: ${stateText(SESSION, s.status)}`,
      });

      add('h3', '알림');
      if (!Array.isArray(notifications) || notifications.length === 0) {
        add('p', '주의할 알림이 없습니다', 'empty');
      } else {
        const ul = add('ul', '');
        for (const { resource, code, message } of notifications) {
          const li = document.createElement('li');
          const name = Object.hasOwn(RESOURCES, resource) ? RESOURCES[resource] : '자료';
          li.textContent = `자료: ${name}(${resource}) · 코드: ${code} · ${message}`;
          ul.append(li);
        }
      }

      add('h3', '도움정보');
      if (diagnostics.status === 'idle') {
        add('p', '아직 조회하지 않았습니다. 제공 화면의 도움정보 불러오기 버튼을 누르세요.', 'empty');
      } else if (diagnostics.status === 'loading') {
        add('p', '도움정보를 불러오는 중', 'loading');
      } else if (diagnostics.status !== 'ok' || !diagnostics.data) {
        failure('도움정보를', diagnostics.error);
        add('p', '다시 시도는 도움정보 불러오기 버튼을 직접 누르세요.');
      } else {
        // 아래 여섯 값만 골라 표시·복사한다. 그 밖의 값(열쇠·토큰 등)은 옮기지 않는다.
        const { requestId, component, version, checkedAt, engine } = diagnostics.data;
        const safe = [
          ['requestId', requestId], ['component', component], ['version', version],
          ['checkedAt', checkedAt], ['engine.mode', engine?.mode], ['engine.code', engine?.code],
        ];
        const report = safe.map(([key, value]) => `${key}: ${typeof value === 'string' && value ? value : '확인 불가'}`).join('\n');
        const pre = add('pre', report);
        add('p', '도움 요청에 붙여 넣을 수 있도록 위 값만 복사합니다.');
        const button = add('button', '도움정보 복사');
        button.type = 'button';
        button.className = 'btn';
        const result = add('p', '');
        result.setAttribute('role', 'status');
        button.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(report);
            result.textContent = '도움정보를 클립보드에 복사했습니다.';
          } catch {
            pre.tabIndex = 0;
            pre.focus();
            result.textContent = '자동 복사를 사용할 수 없습니다. 위 내용을 선택해 Ctrl+C로 복사하세요.';
          }
        });
      }
      return root;
    },
    renderVulnerabilities({ status, data, error }) {
      // 호출할 때마다 새 DOM 을 만든다. 조회 중·오류 때 이전 표가 남지 않는다. 스스로 조회하지 않는다.
      const SCAN = {
        complete: ['모두 조회(complete)', 'ok', '조회 대상 패키지를 모두 조회했습니다.'],
        partial: ['일부 조회 실패(partial)', 'error', '일부 패키지는 조회를 확인할 수 없습니다. 전체 결과로 판단하지 마세요.'],
        not_checked: ['아직 조회 안 함(not_checked)', 'empty', '승인된 공개 조회 대상이 없어 조회하지 않았습니다. 취약점이 없다는 뜻이 아닙니다.'],
        not_configured: ['조회 준비 미완료(not_configured)', 'empty', '조회 대상 프로젝트 설정이 필요합니다. 취약점이 없다는 뜻이 아닙니다.'],
        unverifiable: ['lock 파일 확인 불가(unverifiable)', 'error', 'package-lock.json을 확인할 수 없어 조회하지 않았습니다. 취약점이 없다는 뜻이 아닙니다.'],
      };
      const PACKAGE = {
        known_vulnerabilities: '알려진 항목 있음(known_vulnerabilities)',
        none_found: '알려진 항목 없음(none_found) · 이번 조회 범위에서 알려진 항목이 없다는 뜻입니다.',
        unverifiable: '조회 확인 불가(unverifiable)',
      };
      const RETRY = '다시 조회하려면 「설치 패키지 조회」 버튼을 직접 누르세요.';

      const root = document.createElement('div');
      const line = (parent, text, kind) => {
        const node = document.createElement('p');
        node.textContent = text;
        if (kind) node.className = `state state-${kind}`;
        parent.append(node);
      };
      const text = (value) => (typeof value === 'string' && value ? value : '확인 불가');

      if (status === 'idle') {
        line(root, '조회 전', 'empty');
        return root;
      }
      if (status === 'loading') {
        line(root, '조회 중', 'loading');
        return root;
      }
      if (status !== 'ok' || !data || !Object.hasOwn(SCAN, data.status)) {
        line(root, `조회 실패: ${text(error?.message)}`, 'error');
        if (error?.code) line(root, `오류 코드: ${error.code}`);
        line(root, '취약점이 없다는 뜻이 아닙니다.');
        line(root, RETRY);
        return root;
      }

      const [label, kind, note] = SCAN[data.status];
      line(root, `전체 조회 상태: ${label}`, kind);
      line(root, note);
      // 전달된 값만 표시한다.
      if (data.lockfileVersion !== undefined) line(root, `lockfileVersion: ${data.lockfileVersion}`);
      if (data.lockfileHash) line(root, `lockfileHash: ${data.lockfileHash}`);
      if (data.checkedAt) line(root, `checkedAt: ${data.checkedAt}`);

      const packages = Array.isArray(data.packages) ? data.packages : [];
      if (packages.length > 0) {
        const ul = document.createElement('ul');
        for (const pkg of packages) {
          const li = document.createElement('li');
          li.setAttribute('data-student-package-name', pkg.name);
          li.setAttribute('data-student-package-version', pkg.version);
          const found = Array.isArray(pkg.vulnerabilities) ? pkg.vulnerabilities : [];
          const state = pkg.status === 'unverifiable' && found.length > 0
            ? '일부 확인·전체 조회 확인 불가(unverifiable)'
            : Object.hasOwn(PACKAGE, pkg.status) ? PACKAGE[pkg.status] : '조회 확인 불가';
          line(li, `name: ${text(pkg.name)}`);
          line(li, `version(설치된 정확한 버전): ${text(pkg.version)}`);
          line(li, `status: ${state}`);
          line(li, `source: ${text(pkg.source)}`);
          line(li, `checkedAt: ${text(pkg.checkedAt)}`);
          // 일부 조회에 실패해도 이미 받은 취약점 ID 는 모두 보여 준다.
          if (found.length > 0) {
            const list = document.createElement('ul');
            for (const item of found) {
              const row = document.createElement('li');
              row.textContent = `id: ${text(item.id)} · modified(수정 시각): ${text(item.modified)}`;
              list.append(row);
            }
            li.append(list);
          }
          ul.append(li);
        }
        root.append(ul);
      }
      line(root, '조회 결과에 항목이 없어도 패키지나 앱 전체가 안전하다는 보장은 아닙니다.');
      line(root, RETRY);
      return root;
    },
    renderAiConnection({ status, mode, data, error, checkedAt }) {
      // 호출할 때마다 새 DOM 을 만든다. 이전 점검 결과를 보관하지 않으므로 idle·재점검 때 옛 안내가 남지 않는다. 스스로 다시 점검하지 않는다.
      const AUDIENCE = { test: '시험 연결 점검(test)', verified: '앱 권한 확인 후 점검(verified)' };
      const CAUSES = [
        ['권한 준비 중', '학생 코드의 오류가 아닙니다. 담당자에게 계정 연결과 앱 권한 확인을 요청하세요.',
          ['ON_AI_PROVISIONING_PENDING']],
        ['인증 필요(계정 연결 전)', '보호 현황에서 「계정 연결 시작」을 눌러 계정을 먼저 연결하세요.',
          ['ON_AI_LOGIN_REQUIRED']],
        ['인증 실패', '계정 연결을 다시 확인하세요. 계속되면 담당자에게 확인을 요청하세요.',
          ['ON_AI_LOGIN_EXPIRED', 'ON_AI_LOGIN_REJECTED', 'WB_CLCO_AUTH_REQUIRED']],
        ['접근 제한', '계정 연결을 다시 확인하고 담당자에게 이용 권한 확인을 요청하세요.',
          ['WB_CLCO_ACCESS_BLOCKED', 'SUBJECT_SCOPE_UNVERIFIED', 'ON_AI_AUTHORIZATION_CHANGED']],
        ['사용량·이용 한도', '담당자에게 반 사용량과 이용 한도 확인을 요청하세요.',
          ['WB_CLCO_COHORT_BUDGET_EXHAUSTED', 'WB_CLCO_LIMIT_REACHED']],
        ['이용 시간 아님', '수업용 AI 이용 시간을 확인하세요.',
          ['WB_CLCO_SESSION_CLOSED']],
        ['요청 제한', '잠시 뒤 직접 다시 점검하세요.',
          ['WB_CLCO_RATE_LIMITED']],
        ['시간 초과', '잠시 뒤 직접 다시 점검하세요.',
          ['WB_CLCO_TIMEOUT', 'REQUEST_TIMEOUT', 'ENGINE_TIMEOUT', 'TIMEOUT', 'ON_AI_LOGIN_TIMEOUT']],
        ['네트워크·포털 연결 실패', '네트워크 상태를 확인하고 잠시 뒤 직접 다시 점검하세요.',
          ['ON_AI_LOGIN_UNAVAILABLE']],
        ['취소', '점검이 취소되었습니다. 이전 결과는 현재 결과가 아닙니다.',
          ['CANCELLED', 'REQUEST_CANCELLED', 'WB_CLCO_CANCELLED']],
        ['사용 가능한 모델 없음', '담당자에게 모델 허용 설정 확인을 요청하세요.',
          ['ON_AI_MODEL_LIST_EMPTY', 'MODEL_NOT_CONFIGURED']],
      ];
      // 목록에 없는 코드(AI_REQUEST_UNVERIFIED 등)는 원인을 추정하지 않는다.
      const UNVERIFIED = ['확인 불가', '네트워크 상태를 확인한 뒤 직접 다시 점검하세요. 계속되면 담당자에게 계정 연결과 앱 권한 확인을 요청하세요.'];
      const MANUAL = '자동으로 다시 점검하지 않습니다. 다시 점검하려면 「AI 연결 점검」 버튼을 직접 누르세요.';

      const root = document.createElement('div');
      const line = (text, kind) => {
        const node = document.createElement('p');
        node.textContent = text;
        if (kind) node.className = `state state-${kind}`;
        root.append(node);
      };
      const text = (value) => (typeof value === 'string' && value ? value : '확인 불가');
      const time = (value) => {
        const date = new Date(text(value));
        return Number.isNaN(date.getTime()) ? '확인 불가' : `${date.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })} (KST)`;
      };

      if (status === 'idle') {
        line('AI 연결 점검 전', 'empty');
      } else if (status === 'loading') {
        line('AI 연결 점검 중', 'loading');
      } else if (status === 'ok' && data && Object.hasOwn(AUDIENCE, data.audienceAuthorization)) {
        line(`점검 결과: ${AUDIENCE[data.audienceAuthorization]}`, 'ok');
        if (mode === 'demo') line('자료 상태: 예제 자료(demo)', 'empty');
        line(`사용 가능한 모델 수(modelCount): ${Number.isInteger(data.modelCount) ? data.modelCount : '확인 불가'}`);
        line(`점검 시각(checkedAt): ${time(checkedAt)}`);
        line('AI 연결만 점검했습니다. 사건 설명은 아직 실행하지 않았습니다.', 'empty');
        line(MANUAL);
      } else if (status === 'error') {
        const [cause, guide] = CAUSES.find(([, , codes]) => codes.includes(error?.code)) ?? UNVERIFIED;
        line(`점검 실패: ${cause}`, 'error');
        line(`오류 코드: ${text(error?.code)}`);
        line(`오류 메시지: ${text(error?.message)}`);
        line(`조치 안내: ${guide}`);
        line(MANUAL);
      } else {
        line('AI 연결 확인 불가', 'empty');
      }
      return root;
    },
    renderExplanation({ event, explanation }) {
      // 호출할 때마다 새 DOM 을 만든다. 이전 설명과 성공 속성은 남지 않는다. 실행 버튼은 만들지 않는다.
      const STATES = { access: '접속', session: '세션', device: '기기' };
      const root = document.createElement('div');
      const add = (tag, text, kind) => {
        const node = document.createElement(tag);
        node.textContent = text;
        if (kind) node.className = `state state-${kind}`;
        root.append(node);
        return node;
      };
      const line = (text, kind) => add('p', text, kind);
      const list = (items) => {
        const ul = add('ul', '');
        for (const item of items) {
          const li = document.createElement('li');
          li.textContent = item;
          ul.append(li);
        }
      };
      const text = (value) => (typeof value === 'string' && value ? value : '확인 불가');
      const status = explanation?.status;

      // 실패는 event 가 없어도 먼저 보여 준다.
      if (status === 'error') {
        const code = explanation.error?.code;
        line('AI 설명 실패', 'error');
        line(`오류 코드: ${text(code)}`);
        line(`오류 메시지: ${text(explanation.error?.message)}`);
        if (code === 'ON_AI_INVALID_INPUT') line('실패 이유: 설명에 필요한 근거·규칙이 부족하거나 확인되지 않습니다.');
        if (code === 'ON_AI_INVALID_OUTPUT') line('실패 이유: 근거가 맞지 않거나 이미 실행했다고 답하는 등 조건에 어긋난 설명은 사용할 수 없습니다.');
        line('기록은 그대로입니다. AI 설명 실패는 과제 실패가 아닙니다.');
        return root;
      }
      if (!event) {
        line('보안 기록에서 기록을 먼저 고르세요.', 'empty');
        return root;
      }
      if (status === 'loading') {
        line(`사건 ID: ${text(event.id)}`);
        line('설명 요청 중', 'loading');
        return root;
      }
      if (status !== 'ok' || !explanation.data) {
        line('사건 설명 요청 전', 'empty');
        return root;
      }

      const { summary, evidenceIds, proposals, requiresHumanConfirmation, executed } = explanation.data;
      const evidence = new Map((event.evidence ?? []).map((row) => [row.id, row.text]));
      const cites = (ids) => Array.isArray(ids) && ids.length > 0 && ids.every((id) => evidence.has(id));
      if (executed !== false || requiresHumanConfirmation !== true) {
        line('설명을 사용할 수 없습니다: 실행되지 않았고 사람 확인이 필요하다는 조건이 확인되지 않습니다.', 'error');
        return root;
      }
      if (!summary || !cites(evidenceIds) || !Array.isArray(proposals) || !proposals.every((p) => cites(p?.evidenceIds))) {
        line('설명을 사용할 수 없습니다: 근거가 맞지 않습니다.', 'error');
        return root;
      }

      // 설명 성공 표식은 위 검사를 모두 지난 경우에만 붙인다.
      root.setAttribute('data-student-explanation-event', event.id);
      line(`사건 ID: ${event.id}`);
      add('h4', 'AI 설명(참고용)');
      line(summary);
      line('AI 설명은 해석입니다. 사실 판단은 아래 근거와 연동 시스템이 알려 준 상태를 기준으로 하세요.');

      add('h4', '근거');
      list(evidenceIds.map((id) => `${id} — ${evidence.get(id)}`));

      add('h4', '규칙');
      list((event.rules ?? []).map((rule) => `${rule.id} — ${rule.text}`));

      add('h4', '확인할 수 없는 상태');
      const unknown = Object.keys(STATES).filter((key) => event.state?.[key] === 'unknown');
      if (unknown.length === 0) line('없음');
      else list(unknown.map((key) => `${STATES[key]}: 확인 불가(unknown)`));

      add('h4', '조치 제안');
      if (proposals.length === 0) {
        line(event.supportedActions?.length === 0
          ? '연동 시스템이 지원하는 조치가 없어 제안이 없습니다(정상).'
          : 'AI가 제안한 조치가 없습니다.');
      } else {
        list(proposals.map((p) => `${p.action}: ${p.reason} (사람 확인이 필요하며 실행되지 않았습니다)`));
      }
      return root;
    },
    renderAction({ status, event, actionId, target, receipt, observation, message, confirmationExpiresAt, error }) {
      // 호출할 때마다 새 DOM 을 만든다. 이전 대상·요청·결과를 보관하지 않는다. 조치 버튼과 요청은 만들지 않는다.
      const root = document.createElement('div');
      const line = (text, kind) => {
        const node = document.createElement('p');
        node.textContent = text;
        if (kind) node.className = `state state-${kind}`;
        root.append(node);
      };
      const text = (value) => (typeof value === 'string' && value ? value : '확인 불가');
      const time = (value) => {
        const date = new Date(text(value));
        return Number.isNaN(date.getTime()) ? '확인 불가' : `${date.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })} (KST)`;
      };
      const errorLines = () => {
        if (!error) return;
        line(`오류 코드: ${text(error.code)}`);
        line(`오류 메시지: ${text(error.message)}`);
      };
      const UNKNOWN = '결과 불명(unknown)';
      const REQUERY = '성공이나 효과 없음으로 판단하지 마세요. 조치를 다시 요청하지 말고 제공 화면의 「원천 결과만 재조회」로 결과만 확인하세요.';

      if (status === 'idle') {
        line('아직 미실행(idle)', 'empty');
        if (message) line(message);
        line('AI 제안은 실행이 아닙니다. 연동 시스템이 지원하는 조치가 없는 기록에는 「조치 준비」 버튼이 나오지 않으며, 이는 정상입니다.');
        return root;
      }

      // 다른 사건·조치·요청의 결과는 현재 조치로 표시하지 않는다. receipt 에 없는 값은 비교하지 않는다.
      const mismatch = (receipt?.eventId && receipt.eventId !== event?.id)
        || (receipt?.actionId && receipt.actionId !== actionId);
      if (mismatch) {
        line(UNKNOWN, 'error');
        line('받은 결과가 현재 사건·조치와 일치하지 않아 표시하지 않습니다.');
        line(REQUERY);
        return root;
      }

      if (status === 'loading') {
        line('조치 준비 또는 결과 조회 중(loading). 아직 결과가 없습니다.', 'loading');
      } else if (status === 'prepared') {
        line('준비됨·미실행(prepared)', 'empty');
        line(`확인 기한: ${time(confirmationExpiresAt)}`);
        line('사람 확인이 필요합니다. 대상과 조치를 확인한 뒤 제공 화면의 「대상과 조치를 확인했으며 집행합니다」 버튼을 사용하세요.');
      } else if (status === 'executing') {
        line('서버에 전달 중(executing). 결과가 아직 없습니다.', 'loading');
      } else if (status === 'pending') {
        line('서버 접수·처리 중(pending). 서버가 받았다는 응답(ACK)은 효과가 아닙니다.', 'loading');
        line('효과는 아직 확인되지 않았습니다. 「원천 결과만 재조회」로 확인하세요.');
      } else if (status === 'succeeded' && observation?.effectApplied === true) {
        line('효과 확인(succeeded)', 'ok');
        line(`관측 시각: ${time(observation.observedAt)}`);
        line('effectApplied: true');
      } else if (status === 'denied' || status === 'failed') {
        line(status === 'denied' ? '거절(denied)' : '실패(failed)', 'error');
        line(`안내: ${message || error?.message || '추가 메시지 없음'}`);
        errorLines();
      } else if (status === 'expired') {
        line('확인 기한 지남(expired)', 'error');
        line('이번 준비로는 집행할 수 없습니다. 현재 사건에서 조치를 다시 준비하세요.');
        errorLines();
      } else if (status === 'error') {
        line('요청 처리 안 됨(error)', 'error');
        errorLines();
      } else {
        // unknown, 효과 관측이 없는 succeeded, 목록에 없는 status
        line(UNKNOWN, 'error');
        line(REQUERY);
        errorLines();
      }

      if (event?.id) {
        line(`사건 ID: ${event.id}`);
        const ids = (event.evidence ?? []).map((row) => row.id);
        line(`근거 ID: ${ids.length ? ids.join(', ') : '없음'}`);
      }
      if (actionId) line(`조치 ID(actionId): ${actionId}`);
      if (target?.id) line(`대상 ID(target.id): ${target.id}`);
      if (target?.generation !== undefined) line(`대상 세대(generation): ${target.generation}`);
      if (receipt?.requestId) line(`요청 ID(requestId): ${receipt.requestId}`);
      if (receipt?.receiptId) line(`영수증 ID(receiptId): ${receipt.receiptId}`);
      if (receipt?.version !== undefined) line(`버전(version): ${receipt.version}`);

      if (event?.id && receipt?.requestId) {
        root.setAttribute('data-student-action-event', event.id);
        root.setAttribute('data-student-action-request', receipt.requestId);
      }
      return root;
    },
  };
}
