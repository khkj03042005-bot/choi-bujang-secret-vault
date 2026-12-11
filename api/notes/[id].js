// 4단계: GET·PUT·DELETE /api/notes/:id — 본인 메모만 허용합니다.
// 남의 메모는 존재 여부도 알리지 않도록 없는 메모와 똑같이 404로 답합니다.
import { logDenied } from '../../lib/notices.mjs';
import { database, dbFailed, isUuid, noteInput, requireUser, sendJson, toNote } from '../../lib/server.mjs';

// 남의 메모와 없는 메모를 구별해 알려 주지 않고, 서버 기록에만 거부 사유를 남깁니다.
function notOwned(request, response, id) {
  const requestId = logDenied('not_owner_or_missing', request.method, `note:${id}`);
  sendJson(response, 404, { error: 'NOT_FOUND' }, requestId);
}

export default async function handler(request, response) {
  if (!['GET', 'PUT', 'DELETE'].includes(request.method)) {
    response.setHeader('Allow', 'GET, PUT, DELETE');
    sendJson(response, 405, { error: 'METHOD_NOT_ALLOWED' });
    return;
  }
  const user = await requireUser(request, response);
  if (!user) return;

  const id = request.query?.id;
  if (!isUuid(id)) { sendJson(response, 404, { error: 'NOT_FOUND' }); return; }

  let db;
  try { db = database(); } catch { sendJson(response, 500, { error: 'SERVER_NOT_CONFIGURED' }); return; }

  if (request.method === 'GET') {
    const { data, error } = await db.from('notes')
      .select('uid, title, content').eq('uid', id).eq('owner_id', user.userId).maybeSingle();
    if (error) { dbFailed(response, '한 건 조회', error); return; }
    if (!data) { notOwned(request, response, id); return; }
    sendJson(response, 200, toNote(data));
    return;
  }

  if (request.method === 'PUT') {
    const input = noteInput(request.body);
    if (!input) { sendJson(response, 400, { error: 'INVALID_NOTE', message: 'title(1~200자)과 body(5000자 이하) 문자열이 필요합니다.' }); return; }
    // 기존 행도 본인 것만 찾고, 바뀐 행의 소유자도 본인으로 고정합니다(본문의 owner_id는 무시).
    const { data, error } = await db.from('notes')
      .update({ owner_id: user.userId, title: input.title, content: input.content })
      .eq('uid', id).eq('owner_id', user.userId)
      .select('uid, title, content').maybeSingle();
    if (error) { dbFailed(response, '수정', error); return; }
    if (!data) { notOwned(request, response, id); return; }
    sendJson(response, 200, toNote(data));
    return;
  }

  const { data, error } = await db.from('notes').delete()
    .eq('uid', id).eq('owner_id', user.userId).select('uid').maybeSingle();
  if (error) { dbFailed(response, '삭제', error); return; }
  if (!data) { notOwned(request, response, id); return; }
  sendJson(response, 200, { id, deleted: true });
}
