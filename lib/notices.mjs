import { randomUUID } from 'node:crypto';
// 8단계: 강사 공지는 개인 메모와 다른 자원입니다. 자원 ID는 note:<UUID> 와 notice:<공지 ID> 로 구별합니다.
// 아래 문장은 실습용 가상 공지이며 서버에서만 읽습니다.
export const NOTICES = Object.freeze({
  'class-1': Object.freeze({ id: 'class-1', title: '가상 반 공지', body: '실습용 가상 공지입니다.' }),
});

export const findNotice = id => (typeof id === 'string' && Object.hasOwn(NOTICES, id) ? NOTICES[id] : null);

// 거부 사유만 짧게 남깁니다. 토큰, 사용자 번호, 자료 본문은 기록하지 않습니다.
export function logDenied(reason, method, resourceId) {
  const requestId = randomUUID();
  const safeId = String(resourceId).replace(/[^A-Za-z0-9:_-]/gu, '').slice(0, 60);
  console.warn(`access denied: ${reason} ${method} ${safeId} ${requestId}`);
  return requestId;
}
