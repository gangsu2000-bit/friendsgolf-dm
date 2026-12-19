-- 球品溫度（manner）規則
--   起始 36.5°，範圍 0 ~ 99.9°
--   完成一場球局（打完且沒被回報放鳥）  +0.5
--   同組球友給「好評」（每人每場一次）  +0.2
--   開球前 48 小時內退出已確定的球局    −3.0
--   主揪在開球前 48 小時內取消球局      −3.0
--   放鳥（主揪於打完 3 天內回報）        −5.0（並收回該場的 +0.5）
--   低於 30° 時暫停申請與揪球，由店家確認後調整
-- 每筆加減分記在 manner_log；同一人、同一場、同一原因只會計算一次。

create table manner_log (
  id         bigserial primary key,
  member_id  uuid not null references members(id) on delete cascade,
  round_id   uuid references rounds(id) on delete set null,
  reason     text not null,          -- completed / praise:<給分者id> / late_leave / late_cancel / noshow / completed_revoke / admin
  delta      numeric(4,1) not null,
  created_at timestamptz not null default now(),
  unique (member_id, round_id, reason)
);
create index manner_log_round_idx on manner_log (round_id);
alter table manner_log enable row level security;

-- 寫入一筆並更新會員溫度；已存在則不重複計算，回傳是否有寫入
create or replace function apply_manner(p_member uuid, p_round uuid, p_reason text, p_delta numeric)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  insert into manner_log (member_id, round_id, reason, delta)
  values (p_member, p_round, p_reason, p_delta)
  on conflict do nothing;
  if not found then return false; end if;
  update members set manner = least(99.9, greatest(0, manner + p_delta)) where id = p_member;
  return true;
end $$;

revoke execute on function apply_manner(uuid, uuid, text, numeric) from public, anon, authenticated;
grant execute on function apply_manner(uuid, uuid, text, numeric) to service_role;
