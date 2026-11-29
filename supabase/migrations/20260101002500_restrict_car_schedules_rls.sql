-- =============================================================================
-- SEC-006: Restrict car_schedules_read RLS to prevent public PostgREST exposure
-- of private operator notes and attachment_urls.
-- =============================================================================

-- 1. Replace overly permissive `for select using (true)` policy
drop policy if exists car_schedules_read on public.car_schedules;

create policy car_schedules_read on public.car_schedules
  for select
  using (
    public.is_admin()
    or public.is_staff()
    or exists (
      select 1
      from public.cars c
      where c.id = car_schedules.car_id
        and c.user_id = public.current_user_id()
    )
  );

-- 2. Expose only non-sensitive availability windows for public/customer calendar
--    checks via a SECURITY DEFINER RPC that omits `notes` and `attachment_urls`.
create or replace function public.get_public_car_schedules(p_car_id bigint default null)
returns table (
  id bigint,
  car_id bigint,
  start_date date,
  end_date date,
  reason public.schedule_reason
)
language sql
stable
security definer
set search_path = public
as $$
  select
    cs.id,
    cs.car_id,
    cs.start_date,
    cs.end_date,
    cs.reason
  from public.car_schedules cs
  where p_car_id is null or cs.car_id = p_car_id;
$$;

revoke all on function public.get_public_car_schedules(bigint) from public;
grant execute on function public.get_public_car_schedules(bigint) to anon, authenticated;
