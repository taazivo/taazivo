begin;
create extension if not exists pg_cron;
select cron.schedule('taazivo-product-retention','0 * * * *','select public.taazivo_expire_products();');
commit;
