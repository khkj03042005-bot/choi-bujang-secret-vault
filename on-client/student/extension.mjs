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
    renderEvents() { return '학생 구현 대기: 본인 접속·XDR 기록을 연결하세요.'; },
    renderStatus() { return '학생 구현 대기: 기기·세션·알림과 연결 점검 상태를 구분하세요.'; },
    renderVulnerabilities() { return '학생 구현 대기: 정확한 설치 버전·OSV 출처·조회 시각·부분 결과·조회 실패를 구분하세요.'; },
    renderAiConnection() { return '학생 구현 대기: 모델 응답 점검과 실제 사건 설명을 구분하고 AI 오류·취소·수동 복구를 안내하세요.'; },
    renderExplanation() { return '학생 구현 대기: 선택한 사건의 근거·규칙·현재 상태와 AI 설명을 연결하세요. 제안은 자동 실행하지 않습니다.'; },
    renderAction() { return '학생 구현 대기: 현재 사건·조치·실제 대상·사람 확인·ACK와 원천 효과·unknown을 구분하세요.'; },
  };
}
