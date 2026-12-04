create or replace function private.prevent_commercial_price_history_mutation()
returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 raise exception 'Commercial price history is append-only.';
end; $$;
drop trigger if exists commercial_price_history_append_only on public.commercial_price_history;
create trigger commercial_price_history_append_only before update or delete on public.commercial_price_history
for each row execute function private.prevent_commercial_price_history_mutation();
