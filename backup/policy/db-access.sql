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

-- BYTE BACK 10단계: 시험 계정 B의 가상 메모 한 건을 비공개 사본으로 보관합니다.
-- 먼저 앱에 B 계정으로 로그인해 제목이 "복구 대상"인 가상 메모를 하나 추가한 뒤,
-- Supabase 대시보드 > SQL Editor 에 붙여넣고 Run. 다시 실행해도 사본은 덮어쓰지 않습니다.
-- 메모 본문은 이 파일에 없습니다.

create table if not exists public.notes_backup (
  uid uuid primary key,
  owner_id uuid not null,
  title text not null,
  content text not null,
  sha256 text not null,
  saved_at timestamptz not null default now()
);
create table if not exists public.notes_audit (
  id bigint generated always as identity primary key,
  action text not null,
  note_uid uuid not null,
  result text not null,
  at timestamptz not null default now()
);

-- 서버는 사본을 읽기만 하고, 감사 기록은 추가·읽기만 합니다(수정·삭제 권한 없음).
alter table public.notes_backup enable row level security;
alter table public.notes_audit enable row level security;
revoke all on table public.notes_backup, public.notes_audit from anon, authenticated, service_role;
grant select on table public.notes_backup to service_role;
grant select, insert on table public.notes_audit to service_role;

-- 가장 최근의 "복구 대상" 메모 한 건에 README에 적은 고정 ID를 붙입니다.
update public.notes set uid = '5a0e10b0-0000-4000-8000-00000000000b'
where id = (select id from public.notes where title = '복구 대상' order by id desc limit 1)
  and not exists (select 1 from public.notes where uid = '5a0e10b0-0000-4000-8000-00000000000b');

insert into public.notes_backup (uid, owner_id, title, content, sha256)
select uid, owner_id, title, content,
  encode(sha256(convert_to(title || E'\n' || content, 'UTF8')), 'hex')
from public.notes
where uid = '5a0e10b0-0000-4000-8000-00000000000b'
on conflict (uid) do nothing;

-- 확인: 한 줄이 나오고, owner_email 이 B 계정이며 hash_matches 가 true 여야 합니다.
select b.uid, u.email as owner_email,
  b.sha256 = encode(sha256(convert_to(b.title || E'\n' || b.content, 'UTF8')), 'hex') as hash_matches
from public.notes_backup b left join auth.users u on u.id = b.owner_id;
