-- ============================================================================
-- Migration: 20260101002800_admin_notifications.sql
-- Description:
--   Creates public.notifications for urgent admin/staff notifications
--   (including new customer account_verification signups), configures RLS for
--   admin/staff read + mark-read updates, and enables Supabase Realtime.
-- ============================================================================

create table if not exists public.notifications (
  id             bigserial primary key,
  type           text not null,
  priority       text not null default 'normal'
                 check (priority in ('normal', 'high', 'urgent')),
  title          text not null,
  message        text not null,
  target_url     text not null default '/admin/users',
  user_id        bigint default null references public.users (id) on delete cascade,
  customer_name  text default null,
  customer_email text default null,
  target_roles   text[] not null default array['admin', 'staff']::text[],
  metadata       jsonb not null default '{}'::jsonb,
  is_read        boolean not null default false,
  read_at        timestamptz default null,
  created_at     timestamptz not null default now()
);

create index if not exists idx_notifications_created_at
  on public.notifications (created_at desc);

create index if not exists idx_notifications_unread_created
  on public.notifications (is_read, created_at desc);

create index if not exists idx_notifications_type_priority
  on public.notifications (type, priority);

alter table public.notifications enable row level security;

drop policy if exists notifications_select_admin_staff on public.notifications;
create policy notifications_select_admin_staff
  on public.notifications for select
  to authenticated
  using (
    public.current_user_role() in ('admin', 'staff')
    and (
      array_length(target_roles, 1) is null
      or public.current_user_role()::text = any(target_roles)
    )
  );

drop policy if exists notifications_update_admin_staff on public.notifications;
create policy notifications_update_admin_staff
  on public.notifications for update
  to authenticated
  using (
    public.current_user_role() in ('admin', 'staff')
    and (
      array_length(target_roles, 1) is null
      or public.current_user_role()::text = any(target_roles)
    )
  )
  with check (
    public.current_user_role() in ('admin', 'staff')
  );

drop policy if exists notifications_insert_admin_staff on public.notifications;
create policy notifications_insert_admin_staff
  on public.notifications for insert
  to authenticated
  with check (
    public.current_user_role() in ('admin', 'staff')
  );

do $$
begin
  begin
    alter publication supabase_realtime add table public.notifications;
  exception when duplicate_object then null;
  end;
end $$;
