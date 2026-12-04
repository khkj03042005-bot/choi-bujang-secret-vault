// 2단계: 가상 메모를 학습용 Supabase 테이블에서 읽어 오는 서버 함수.
// 서버 전용 키(SUPABASE_SECRET_KEY)는 Vercel 환경변수에만 둡니다.
// 키 값은 응답·로그·브라우저 파일 어디에도 내보내지 않습니다.
//
// 알려진 약점(3단계 전까지): 이 함수는 공개 주소라서 로그인하지 않은 누구나
// GET /api/notes 로 가상 메모를 읽을 수 있습니다. 그래서 가상 메모만 둡니다.
import { createClient } from '@supabase/supabase-js';

export default async function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');

  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    response.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
    return;
  }

  const url = process.env.SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secretKey) {
    // 어떤 값이 빠졌는지만 알리고 값 자체는 출력하지 않습니다.
    console.error('notes api: SUPABASE_URL 또는 SUPABASE_SECRET_KEY 환경변수가 없습니다.');
    response.status(500).json({ error: 'SERVER_NOT_CONFIGURED' });
    return;
  }

  try {
    const supabase = createClient(url, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data, error } = await supabase
      .from('notes')
      .select('title, content')
      .order('id', { ascending: true })
      .limit(50);
    if (error) {
      console.error('notes api: 학습용 DB 조회 실패', error.code ?? 'unknown');
      response.status(502).json({ error: 'NOTES_READ_FAILED' });
      return;
    }
    response.status(200).json({ notes: data ?? [] });
  } catch {
    console.error('notes api: 학습용 DB 연결 실패');
    response.status(502).json({ error: 'NOTES_READ_FAILED' });
  }
}
