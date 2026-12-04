// 3단계: GET·PUT·DELETE /api/notes/:id
// 로그인 여부는 검사하지만, 아직 소유자 검사는 하지 않습니다.
// 알려진 허점(4단계에서 고침): 로그인한 B가 A의 메모 id를 알면 읽고·고치고·지울 수 있습니다.
import { database, dbFailed, isUuid, noteInput, requireUser, sendJson, toNote } from '../../lib/server.mjs';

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
      .select('uid, title, content').eq('uid', id).maybeSingle();
    if (error) { dbFailed(response, '한 건 조회', error); return; }
    if (!data) { sendJson(response, 404, { error: 'NOT_FOUND' }); return; }
    sendJson(response, 200, toNote(data));
    return;
  }

  if (request.method === 'PUT') {
    const input = noteInput(request.body);
    if (!input) { sendJson(response, 400, { error: 'INVALID_NOTE', message: 'title(1~200자)과 body(5000자 이하) 문자열이 필요합니다.' }); return; }
    const { data, error } = await db.from('notes')
      .update({ title: input.title, content: input.content }).eq('uid', id)
      .select('uid, title, content').maybeSingle();
    if (error) { dbFailed(response, '수정', error); return; }
    if (!data) { sendJson(response, 404, { error: 'NOT_FOUND' }); return; }
    sendJson(response, 200, toNote(data));
    return;
  }

  const { data, error } = await db.from('notes').delete().eq('uid', id).select('uid').maybeSingle();
  if (error) { dbFailed(response, '삭제', error); return; }
  if (!data) { sendJson(response, 404, { error: 'NOT_FOUND' }); return; }
  sendJson(response, 200, { id, deleted: true });
}
