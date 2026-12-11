// 9단계 탐지기: 같은 가명 사용자의 조회 폭주를 찾아 회수를 "제안"만 합니다.
// 계약(docs/DETECT_EVENTS.md)의 at, method, identity.sub 세 값만 읽고 아무것도 저장·출력하지 않습니다.
// 반 엔진이 검증한 사건만 전달해야 하며, 브라우저가 보낸 사용자 번호는 받지 않습니다.
const WINDOW_MS = 10 * 60 * 1000;
const LIMIT = 120;

// 읽을 수 없는 사건은 어느 사용자의 건수에도 넣지 않습니다.
function readEvent(event) {
  const sub = event?.identity?.sub;
  const time = typeof event?.at === 'string' ? Date.parse(event.at) : NaN;
  if (event?.method !== 'GET' || typeof sub !== 'string' || !sub || Number.isNaN(time)) return null;
  return { sub, time };
}

export function detect(events) {
  if (!Array.isArray(events)) throw new TypeError('invalid_detection_events');
  const reads = events.map(readEvent).filter(Boolean).sort((a, b) => a.time - b.time);
  const windows = new Map();
  // 규칙 burst_read: 어느 10분 구간에서든 120건을 넘으면 의심합니다(정확히 120건은 정상).
  for (const { sub, time } of reads) {
    const window = windows.get(sub) ?? { times: [], start: 0 };
    windows.set(sub, window);
    window.times.push(time);
    while (time - window.times[window.start] > WINDOW_MS) window.start += 1;
    if (window.times.length - window.start > LIMIT) {
      return { action: 'propose_revocation', reasonCode: 'burst_read', subject: sub };
    }
  }
  return { action: 'observe' };
}
