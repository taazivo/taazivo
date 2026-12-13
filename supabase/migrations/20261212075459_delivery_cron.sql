-- The job advances due batches and refreshes derived requirements. It neither
-- deletes customer data nor charges or contacts customers.
begin;
create extension if not exists pg_cron;
select cron.schedule('taazivo-delivery-cutoff', '* * * * *', 'select public.taazivo_process_due_batches();');
commit;
