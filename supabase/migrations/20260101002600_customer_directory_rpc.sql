-- ============================================================================
-- Migration: 20260101002600_customer_directory_rpc.sql
-- Description:
--   Replaces the legacy zero-argument public.customer_directory() RPC with
--   public.customer_directory(p_branch_id, p_search) matching the signature
--   and return columns expected by /staff/customers.
-- ============================================================================

drop function if exists public.customer_directory();

create or replace function public.customer_directory(
  p_branch_id bigint default null,
  p_search    text default null
)
returns table (
  id                   bigint,
  name                 text,
  email                text,
  phone                text,
  total_bookings       bigint,
  active_bookings      bigint,
  total_spent          numeric,
  last_booking         text,
  id_verified          boolean,
  primary_id_url       text,
  secondary_id_url     text,
  proof_of_billing_url text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_role      public.user_role := public.current_user_role();
  v_branch_id bigint;
  v_search    text := nullif(btrim(coalesce(p_search, '')), '');
begin
  if v_role not in ('admin', 'staff') then
    return;
  end if;

  v_branch_id := case
    when v_role = 'admin' then p_branch_id
    else public.current_user_branch_id()
  end;

  return query
  select
    u.id,
    u.name::text,
    u.email::text,
    u.phone::text,
    count(b.id) as total_bookings,
    count(b.id) filter (where b.status in ('Pending', 'Confirmed', 'Released')) as active_bookings,
    coalesce(
      sum(
        case
          when b.status in ('Confirmed', 'Released', 'Completed')
          then coalesce(b.total_price, 0) + coalesce(b.down_payment, 0)
          else 0
        end
      ),
      0
    )::numeric as total_spent,
    max(coalesce(b.start_date::text, b.created_at::date::text)) as last_booking,
    coalesce(u.id_verified, false) as id_verified,
    u.primary_id_url::text,
    u.secondary_id_url::text,
    u.proof_of_billing_url::text
  from public.users u
  left join public.bookings b
    on b.user_id = u.id
   and (v_branch_id is null or b.branch_id = v_branch_id)
  where u.role = 'user'
    and (
      v_search is null
      or u.name ilike '%' || v_search || '%'
      or u.email ilike '%' || v_search || '%'
      or u.phone ilike '%' || v_search || '%'
    )
  group by
    u.id,
    u.name,
    u.email,
    u.phone,
    u.id_verified,
    u.primary_id_url,
    u.secondary_id_url,
    u.proof_of_billing_url,
    u.created_at
  order by max(b.created_at) desc nulls last, u.created_at desc;
end;
$$;

revoke all on function public.customer_directory(bigint, text) from public, anon;
grant execute on function public.customer_directory(bigint, text) to authenticated;
