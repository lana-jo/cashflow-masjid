-- 28: tanda "tampil di galeri" untuk lampiran.
--
-- Halaman /galeri menampilkan dokumentasi kegiatan. Foto bukti nota
-- TIDAK boleh masuk galeri: isinya keuangan, bukan kegiatan. Karena itu
-- pemisahnya bukan "semua lampiran terbit", melainkan tanda eksplisit
-- yang dipilih bendahara per foto.
--
-- Default false: tidak ada foto yang muncul di galeri tanpa sengaja.
-- Foto galeri tetap tunduk pada aturan redaksi yang sama (pending tidak
-- pernah terbit), jadi kolom ini tidak membuka jalur kebocoran baru.

alter table attachments
  add column if not exists is_gallery boolean not null default false;

create index if not exists attachments_gallery_idx
  on attachments (is_gallery, created_at desc)
  where is_gallery;

-- View galeri publik: lampiran yang ditandai galeri pada transaksi terbit
-- dan sudah melewati redaksi. Tidak ada donor_name, tidak ada nominal.
create or replace view v_public_gallery as
select
  a.id::text as attachment_id,
  a.storage_path,
  a.mime,
  a.caption,
  a.created_at,
  t.occurred_on
from attachments a
join transactions t on t.id = a.transaction_id
where a.is_gallery
  and a.redaction_status <> 'pending'
  and t.status = 'published'
  and t.deleted_at is null
order by a.created_at desc;

grant select on v_public_gallery to anon, authenticated;
