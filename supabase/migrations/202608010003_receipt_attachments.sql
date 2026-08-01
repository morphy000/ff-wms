-- Private receipt photos and documents (10 MB per file).

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values (
  'receipt-attachments',
  'receipt-attachments',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists receipt_attachments_management_read on storage.objects;
create policy receipt_attachments_management_read on storage.objects for select to authenticated
using (bucket_id = 'receipt-attachments' and public.is_management());

drop policy if exists receipt_attachments_management_insert on storage.objects;
create policy receipt_attachments_management_insert on storage.objects for insert to authenticated
with check (
  bucket_id = 'receipt-attachments'
  and public.is_management()
  and owner_id = auth.uid()::text
);

drop policy if exists receipt_attachments_management_update on storage.objects;
create policy receipt_attachments_management_update on storage.objects for update to authenticated
using (bucket_id = 'receipt-attachments' and public.is_management())
with check (bucket_id = 'receipt-attachments' and public.is_management());

drop policy if exists receipt_attachments_management_delete on storage.objects;
create policy receipt_attachments_management_delete on storage.objects for delete to authenticated
using (bucket_id = 'receipt-attachments' and public.is_management());
