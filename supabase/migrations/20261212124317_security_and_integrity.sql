begin;

-- Order cancellation and payment settlement are separate events. Keep a
-- verified receipt collected so finance can reconcile an outstanding refund.
create function public.taazivo_preserve_collected_payment()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if new.status='cancelled' and old.payment_status='collected' then
    new.payment_status:='collected';
  end if;
  return new;
end; $$;

revoke all on function public.taazivo_preserve_collected_payment() from public,anon,authenticated;
create trigger taazivo_preserve_collected_payment
  before update of status,payment_status on public.taazivo_orders
  for each row execute function public.taazivo_preserve_collected_payment();

create or replace function public.taazivo_open_ticket(p_request uuid,p_order uuid,p_category text,p_name text,p_email text,p_phone text,p_body text)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid; actor uuid:=auth.uid(); contact_email text;
begin
 if coalesce(length(trim(p_body)),0) not between 5 and 2000 or p_request is null then
   raise exception 'Enter a message between 5 and 2,000 characters' using errcode='22023'; end if;
 if actor is not null then select email into contact_email from auth.users where id=actor; end if;
 contact_email:=lower(trim(coalesce(contact_email,p_email,'')));
 if contact_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Enter a valid contact email' using errcode='22023'; end if;
 if p_order is not null and not exists(select 1 from public.taazivo_orders where id=p_order and customer_id=actor) then
   raise exception 'Choose an order from your account' using errcode='42501'; end if;
 if p_order is null and coalesce(p_category,'')<>'general' then raise exception 'Choose an order for this issue' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(184237,hashtext(coalesce(actor::text,contact_email)));
 select id into result from public.taazivo_support_tickets where request_key=p_request and owner_id is not distinct from actor and email=contact_email;
 if found then return result; end if;
 if (select count(*) from public.taazivo_support_tickets where created_at>now()-interval '1 hour'
   and ((actor is null and owner_id is null and lower(email)=contact_email)
     or (actor is not null and owner_id=actor)))>=5 then
   raise exception 'Please wait before opening another ticket' using errcode='22023'; end if;
 insert into public.taazivo_support_tickets(request_key,owner_id,order_id,category,name,email,phone)
 values(p_request,actor,p_order,p_category,trim(p_name),contact_email,coalesce(trim(p_phone),'')) returning id into result;
 insert into public.taazivo_support_messages(ticket_id,request_key,body,kind) values(result,p_request,trim(p_body),'customer');
 return result;
end; $$;

-- Guest quotas must not consume a verified customer's support allowance.
create index taazivo_support_owner_created_idx
 on public.taazivo_support_tickets(owner_id,created_at desc) where owner_id is not null;

commit;
