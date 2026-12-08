-- Enforce manual refund evidence and fee verification at the database boundary.
-- This prevents a privileged route or future UI from approving an incomplete request.
create or replace function private.enforce_refund_evidence_before_approval()
returns trigger
language plpgsql
set search_path = pg_catalog, public, private
as $$
begin
  if new.status = 'approved' and old.status = 'requested' then
    if new.proof_storage_path is null
       or new.proof_uploaded_at is null
       or new.requested_amount_kes is null
       or new.fee_verified_by is null
       or new.fee_verified_at is null
       or length(trim(coalesce(new.fee_note, ''))) < 8 then
      raise exception 'Payment proof and verified provider-fee decision are required before refund approval';
    end if;
    if new.transaction_fee_deduction_kes < 0
       or new.transaction_fee_deduction_kes >= new.requested_amount_kes
       or round(new.amount_kes, 2) <> round(new.requested_amount_kes - new.transaction_fee_deduction_kes, 2) then
      raise exception 'Refund net amount does not match gross request less verified provider fee';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists payment_refund_evidence_approval_guard on public.payment_refund_requests;
create trigger payment_refund_evidence_approval_guard
before update of status on public.payment_refund_requests
for each row execute function private.enforce_refund_evidence_before_approval();

revoke all on function private.enforce_refund_evidence_before_approval() from public, anon, authenticated;
