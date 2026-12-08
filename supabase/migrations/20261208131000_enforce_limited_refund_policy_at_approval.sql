-- Enforce the limited-refund policy at the database boundary as well as in the Founder API.
-- Every newly approved request must carry the exception basis and server-recorded acknowledgement.
create or replace function private.enforce_refund_evidence_before_approval()
returns trigger
language plpgsql
set search_path = pg_catalog, public, private
as $$
begin
  if new.status = 'approved' and old.status <> 'approved' then
    if new.exception_type is null or new.exception_type not in (
         'duplicate_payment','non_delivery','academy_error',
         'academy_cancellation','legal_requirement'
       )
       or new.refund_policy_version is distinct from '2026-12-08-v1'
       or new.policy_acknowledged_at is null then
      raise exception 'A valid exceptional basis and current refund-policy acknowledgement are required before approval';
    end if;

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

revoke all on function private.enforce_refund_evidence_before_approval() from public, anon, authenticated;
