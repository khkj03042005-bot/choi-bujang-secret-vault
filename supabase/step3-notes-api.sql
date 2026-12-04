-- BYTE BACK 3단계: 메모 API가 쓰는 칸과 서버 권한을 추가합니다.
-- Supabase 대시보드 > SQL Editor > New query 에 붙여넣고 Run.
-- 다시 실행해도 안전합니다. 메모 문장은 들어 있지 않습니다.

-- API의 메모 id(UUID). 기존 메모에도 자동으로 채워집니다.
alter table public.notes
  add column if not exists uid uuid not null default gen_random_uuid();
create unique index if not exists notes_uid_key on public.notes (uid);

-- 서버 전용 키(service_role)만 읽기·추가·수정·삭제할 수 있습니다.
-- 브라우저용 역할(anon·authenticated)은 여전히 권한도, RLS 정책도 없습니다.
grant select, insert, update, delete on table public.notes to service_role;
revoke all on table public.notes from anon, authenticated;

-- 확인용: uid 칸이 채워져 있어야 합니다.
select id, uid, owner_id, title from public.notes order by id;
