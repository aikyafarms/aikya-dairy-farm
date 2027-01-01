-- Additive referral ledger; does not change deliveries, payments, bills or customer rows.
-- Apply once after isolated tests and backup coverage review.
create table public.referral_rewards (
  id uuid primary key default gen_random_uuid(),
  referrer_id bigint not null references public.customers(id),
  referred_id bigint not null unique references public.customers(id),
  reward_paise bigint not null default 50000 check (reward_paise=50000),
  created_at timestamptz not null default now(),
  settlement_method text check (settlement_method in ('Cash','Bill discount')),
  settled_at timestamptz,
  check (referrer_id<>referred_id),
  check ((settlement_method is null) = (settled_at is null))
);
alter table public.referral_rewards enable row level security;
revoke all on public.referral_rewards from public, anon, authenticated;
grant select,insert,update on public.referral_rewards to authenticated;
create policy referral_admin_select on public.referral_rewards for select to authenticated using ((select public.is_admin()));
create policy referral_admin_insert on public.referral_rewards for insert to authenticated with check ((select public.is_admin()));
create policy referral_admin_update on public.referral_rewards for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- Require one elapsed service month and payment of every closed calendar bill it touches.
-- A partial first calendar month alone never qualifies.
create function public.aikya_referral_eligibility(p_customer_id bigint)
returns text language plpgsql stable security invoker set search_path = '' as $$
declare
  c public.customers%rowtype;
  today date := (now() at time zone 'Asia/Kolkata')::date;
  finish date;
  m date;
  last_month date;
  billed numeric;
  paid numeric;
begin
  if not coalesce(public.is_admin(),false) then raise exception 'Administrator access required'; end if;
  select * into c from public.customers where id=p_customer_id;
  if not found then return 'Customer not found'; end if;
  if c.start_date < date '2027-01-01' or (c.created_at at time zone 'Asia/Kolkata')::date < date '2027-01-01' then
    return 'Not a new customer from January 1, 2027';
  end if;
  if c.status <> 'Active' then return 'Customer is not active'; end if;
  finish := (c.start_date + interval '1 month')::date;
  if today < finish then return 'First service month not completed'; end if;
  m := date_trunc('month', c.start_date)::date;
  last_month := date_trunc('month', finish-1)::date;
  if today < (last_month+interval '1 month')::date then return 'Wait for final billing month to close'; end if;
  if exists (select 1 from public.deliveries where customer_id=c.id and delivery_date>=c.start_date and delivery_date<finish and status='Pending') then
    return 'Pending first-month delivery records';
  end if;
  if not exists (select 1 from public.deliveries where customer_id=c.id and delivery_date>=c.start_date and delivery_date<finish and status='Delivered' and quantity>0) then
    return 'No completed first-month deliveries';
  end if;
  while m <= last_month loop
    select coalesce(sum(round(quantity*rate_paise)),0) into billed from public.deliveries
      where customer_id=c.id and status='Delivered' and delivery_date>=m and delivery_date<(m+interval '1 month')::date;
    select coalesce(sum(amount_paise),0) into paid from public.payments
      where customer_id=c.id and left(billing_month,7)=to_char(m,'YYYY-MM') and payment_date<=today and amount_paise>0;
    if billed<=0 or paid<billed then return 'First-month bill unpaid: '||to_char(m,'YYYY-MM'); end if;
    m := (m+interval '1 month')::date;
  end loop;
  return 'Eligible';
end;
$$;
revoke all on function public.aikya_referral_eligibility(bigint) from public,anon,authenticated;
grant execute on function public.aikya_referral_eligibility(bigint) to authenticated;

create function public.aikya_referral_guard()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if not coalesce(public.is_admin(),false) then raise exception 'Administrator access required'; end if;
  if tg_op='INSERT' then
    if new.settlement_method is not null or new.settled_at is not null then raise exception 'Register referral before settlement'; end if;
    if not exists (select 1 from public.customers c where c.id=new.referred_id and c.start_date>=date '2027-01-01' and (c.created_at at time zone 'Asia/Kolkata')::date>=date '2027-01-01') then
      raise exception 'Only new customers from January 1, 2027 qualify';
    end if;
    new.created_at := now();
    return new;
  end if;
  if old.settled_at is not null then raise exception 'Reward already settled'; end if;
  if new.id is distinct from old.id or new.referrer_id is distinct from old.referrer_id or new.referred_id is distinct from old.referred_id or new.reward_paise is distinct from old.reward_paise or new.created_at is distinct from old.created_at then
    raise exception 'Referral identity is immutable';
  end if;
  if new.settlement_method is null then raise exception 'Choose a settlement method'; end if;
  if public.aikya_referral_eligibility(old.referred_id) <> 'Eligible' then raise exception 'Referral is not eligible for settlement'; end if;
  new.settled_at := now();
  return new;
end;
$$;
revoke all on function public.aikya_referral_guard() from public,anon,authenticated;
grant execute on function public.aikya_referral_guard() to authenticated;
create trigger referral_guard before insert or update on public.referral_rewards for each row execute function public.aikya_referral_guard();
