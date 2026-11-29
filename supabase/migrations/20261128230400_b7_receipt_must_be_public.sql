-- 24: B7 menghitung hanya lampiran yang boleh tampil publik.
--
-- Sebelumnya assert_receipt_present menghitung SEMUA baris attachments,
-- termasuk yang redaction_status = 'pending'. Akibatnya transaksi di
-- atas Rp1.000.000 bisa diterbitkan dengan satu-satunya lampirannya
-- masih pending, dan view publik (yang menyaring pending) menampilkan
-- laporan tanpa bukti -- persis yang B7 dan friksinya cegah.
--
-- Ditemukan pada pentest lanjutan 2026-11-29: publish transaksi 777
-- dengan lampiran pending lolos (di bawah 1jt memang tidak dihitung),
-- lalu diverifikasi logika hitung dengan membaca trigger.

create or replace function private.assert_receipt_present(p_transaction_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_tx transactions%rowtype;
  v_count integer;
begin
  select * into v_tx from public.transactions where id = p_transaction_id;

  if not found then
    return;
  end if;

  if v_tx.status <> 'published' or v_tx.deleted_at is not null or v_tx.amount <= 1000000 then
    return;
  end if;

  if v_tx.no_receipt_reason is not null and length(trim(v_tx.no_receipt_reason)) > 0 then
    return;
  end if;

  -- Hanya lampiran yang benar-benar tampil publik yang dihitung.
  -- Syaratnya sama dengan view v_public_attachments: bukan pending dan
  -- transaksinya tidak dihapus.
  select count(*) into v_count
  from public.attachments a
  where a.transaction_id = p_transaction_id
    and a.redaction_status <> 'pending';

  if v_count = 0 then
    raise exception 'transaksi % di atas Rp1.000.000 yang terbit wajib punya bukti yang sudah diblur (atau alasan tanpa bukti)', p_transaction_id
      using errcode = 'check_violation';
  end if;
end;
$$;
