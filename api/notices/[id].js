// 8단계: GET /api/notices/:id — 로그인한 사용자는 반 공지를 읽기만 합니다.
// 판정에 쓰는 신원은 서버가 확인한 토큰뿐이며, 요청 본문의 role 은 읽지 않습니다.
// 강사 계정과 공지 관리 경로는 아직 없으므로 이 주소의 쓰기는 누구에게나 거부합니다.
import { findNotice, logDenied } from '../../lib/notices.mjs';
import { requireUser, sendJson } from '../../lib/server.mjs';

const WRITES = ['POST', 'PUT', 'PATCH', 'DELETE'];

export default async function handler(request, response) {
  if (request.method !== 'GET' && !WRITES.includes(request.method)) {
    response.setHeader('Allow', 'GET');
    sendJson(response, 405, { error: 'METHOD_NOT_ALLOWED' });
    return;
  }
  const user = await requireUser(request, response);
  if (!user) return;

  const id = request.query?.id;
  if (request.method !== 'GET') {
    const requestId = logDenied('notice_read_only', request.method, `notice:${id}`);
    sendJson(response, 403, { error: 'NOTICE_READ_ONLY', message: '공지는 읽기만 할 수 있습니다.' }, requestId);
    return;
  }
  const notice = findNotice(id);
  if (!notice) { sendJson(response, 404, { error: 'NOT_FOUND' }); return; }
  sendJson(response, 200, notice);
}
