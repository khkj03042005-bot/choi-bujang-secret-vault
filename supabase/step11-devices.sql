-- BYTE BACK 11단계: 기기(패스키) 등록과 승인. Supabase 대시보드 > SQL Editor 에 붙여넣고 Run.
-- 다시 실행해도 안전합니다. 개인키는 기기 밖으로 나오지 않으며 여기에는 공개키만 저장합니다.

create table if not exists public.device_credentials (
  id text primary key,
  owner_id uuid not null,
  public_key text not null,
  sign_count bigint not null default 0,
  approved boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.device_challenges (
  challenge text primary key,
  owner_id uuid not null,
  purpose text not null,
  expires_at timestamptz not null
);

alter table public.device_credentials enable row level security;
alter table public.device_challenges enable row level security;
revoke all on table public.device_credentials, public.device_challenges from anon, authenticated, service_role;
-- 서버는 approved 를 쓰거나 바꿀 수 없습니다. 승인은 아래처럼 주인이 직접 합니다.
grant select on table public.device_credentials to service_role;
grant insert (id, owner_id, public_key, sign_count) on table public.device_credentials to service_role;
grant update (sign_count) on table public.device_credentials to service_role;
grant select, insert, delete on table public.device_challenges to service_role;

-- 승인 대기 목록
select c.id, u.email, c.approved, c.created_at
from public.device_credentials c left join auth.users u on u.id = c.owner_id
order by c.created_at desc;

-- 승인(화면에 보인 기기 ID를 넣고 이 한 줄만 따로 실행):
-- update public.device_credentials set approved = true where id = '기기 ID';
-- 승인 취소: 위 문장에서 true 를 false 로 바꿉니다. 다음 요청부터 거부됩니다.
