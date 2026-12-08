-- Keep the bounded recovery worker efficient as webhook history grows.
create index if not exists xdigitex_webhook_inbox_recovery_queue_idx
  on public.xdigitex_webhook_inbox(received_at asc)
  where processing_status in ('waiting_for_payment','pending_verification','verified','failed');
