-- Friends Golf 球友會：資料庫結構
-- 所有資料表都開啟 RLS 且不設任何 policy：瀏覽器（anon key）完全無法直接讀寫，
-- 只有 Edge Function「api」以 service role 存取，並在函式內驗證 LINE 身分與權限。

create extension if not exists pgcrypto;

-- 會員（由 17fit 會員名單匯入；第一次用 LINE 登入時以手機號碼綁定）
create table members (
  id           uuid primary key default gen_random_uuid(),
  phone        text not null unique,               -- 09xxxxxxxx
  name         text,                               -- 17fit 上的姓名（不公開）
  nickname     text,                               -- 球友看到的暱稱
  line_user_id text unique,                        -- 綁定後的 LINE userId
  sim_avg      int check (sim_avg between 50 and 160), -- 模擬器平均桿數（店家維護）
  manner       numeric(4,1) not null default 36.5, -- 球品溫度
  is_admin     boolean not null default false,
  created_at   timestamptz not null default now(),
  bound_at     timestamptz
);

-- 會員分享的球局
create table rounds (
  id          uuid primary key default gen_random_uuid(),
  host_id     uuid not null references members(id) on delete cascade,
  course_id   text not null,                       -- 前端球場清單的 id（c1~c57）或 'other'
  course_name text not null,
  play_date   date not null,
  tee_time    time not null,
  size        int  not null default 4 check (size between 2 and 4),
  companions  int  not null default 0 check (companions between 0 and 3), -- 主揪帶來的非會員同行者
  cost        int  not null default 0 check (cost between 0 and 50000),
  carpool     text not null default '',
  level       text not null default '',
  tags        text[] not null default '{}',
  note        text not null default '',
  status      text not null default 'open' check (status in ('open','cancelled')),
  created_at  timestamptz not null default now()
);
create index rounds_date_idx on rounds (play_date) where status = 'open';

-- 球局成員與申請（主揪本人也是一筆 accepted）
create table round_members (
  round_id   uuid not null references rounds(id) on delete cascade,
  member_id  uuid not null references members(id) on delete cascade,
  status     text not null check (status in ('applied','accepted','declined')),
  created_at timestamptz not null default now(),
  primary key (round_id, member_id)
);

-- 店家主辦活動（月例賽、新手下場團…）
create table events (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null,
  title       text not null,
  course_id   text not null,
  course_name text not null,
  event_date  date not null,
  tee         text not null default '',
  cap         int  not null check (cap between 1 and 200),
  fee         int  not null default 0,
  description text not null default '',
  created_by  uuid references members(id) on delete set null,
  created_at  timestamptz not null default now()
);

create table event_signups (
  event_id   uuid not null references events(id) on delete cascade,
  member_id  uuid not null references members(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, member_id)
);

-- 球友圈
create table posts (
  id          uuid primary key default gen_random_uuid(),
  author_id   uuid not null references members(id) on delete cascade,
  course_id   text not null,
  course_name text not null,
  score       int  not null check (score between 50 and 200),
  played_on   date not null default current_date,
  with_names  text[] not null default '{}',
  body        text not null,
  created_at  timestamptz not null default now()
);

create table post_likes (
  post_id   uuid not null references posts(id) on delete cascade,
  member_id uuid not null references members(id) on delete cascade,
  primary key (post_id, member_id)
);

alter table members        enable row level security;
alter table rounds         enable row level security;
alter table round_members  enable row level security;
alter table events         enable row level security;
alter table event_signups  enable row level security;
alter table posts          enable row level security;
alter table post_likes     enable row level security;
