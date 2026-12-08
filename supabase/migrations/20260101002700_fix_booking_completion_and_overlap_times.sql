-- ============================================================================
-- Migration: 20260101002700_fix_booking_completion_and_overlap_times.sql
-- Description:
--   1. Make check_booking_overlap_trigger() time-aware (pickup_time / return_time)
--      and restrict conflict checks strictly to open statuses
--      ('Pending', 'Confirmed', 'Released') so Completed/Cancelled trips never
--      block same-day or future re-bookings.
--   2. Update car_is_available() to use OPEN_BOOKING_STATUSES and car_schedules
--      start_time / end_time.
--   3. Allow branch staff to update public.cars status (e.g., releasing or
--      completing trips in their branch).
-- ============================================================================

create or replace function public.check_booking_overlap_trigger()
returns trigger as $$
declare
  v_conflict_count integer;
begin
  -- Only open bookings hold reservation windows
  if NEW.status not in ('Pending', 'Confirmed', 'Released') then
    return NEW;
  end if;

  if NEW.car_id is not null then
    perform 1 from public.cars where id = NEW.car_id for update;
  end if;

  select count(*) into v_conflict_count
  from public.bookings b
  where b.car_id = NEW.car_id
    and b.id is distinct from NEW.id
    and b.status in ('Pending', 'Confirmed', 'Released')
    and (b.start_date + coalesce(b.pickup_time, '00:00:00'::time))
          < (NEW.end_date + coalesce(NEW.return_time, '23:59:59'::time))
    and (b.end_date + coalesce(b.return_time, '23:59:59'::time))
          > (NEW.start_date + coalesce(NEW.pickup_time, '00:00:00'::time));

  if v_conflict_count > 0 then
    raise exception 'Double-booking prevented: Vehicle is already reserved for overlapping dates.'
      using errcode = '23P01';
  end if;

  return NEW;
end;
$$ language plpgsql;

create or replace function public.car_is_available(
  p_car_id bigint,
  p_start_date date,
  p_end_date date,
  p_pickup_time time default null,
  p_return_time time default null,
  p_exclude_booking_id bigint default null
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    not exists (
      select 1
      from public.bookings b
      where b.car_id = p_car_id
        and b.status in ('Pending', 'Confirmed', 'Released')
        and (p_exclude_booking_id is null or b.id <> p_exclude_booking_id)
        and (
          (b.start_date + coalesce(b.pickup_time, '00:00:00'::time))
            < (p_end_date + coalesce(p_return_time, '23:59:59'::time))
          and (b.end_date + coalesce(b.return_time, '23:59:59'::time))
            > (p_start_date + coalesce(p_pickup_time, '00:00:00'::time))
        )
    )
    and not exists (
      select 1
      from public.car_schedules cs
      where cs.car_id = p_car_id
        and (cs.start_date + coalesce(cs.start_time, '00:00:00'::time))
              < (p_end_date + coalesce(p_return_time, '23:59:59'::time))
        and (cs.end_date + coalesce(cs.end_time, '23:59:59'::time))
              > (p_start_date + coalesce(p_pickup_time, '00:00:00'::time))
    );
$$;

drop policy if exists "cars_update" on public.cars;
create policy "cars_update" on public.cars
  for update to authenticated
  using (
    public.is_admin()
    or (public.is_staff() and branch_id = public.current_user_branch_id())
    or (public.is_operator() and user_id = public.current_user_id())
  )
  with check (
    public.is_admin()
    or (public.is_staff() and branch_id = public.current_user_branch_id())
    or (public.is_operator() and user_id = public.current_user_id())
  );
