CREATE POLICY "Teachers manage own tenant payment qr"
ON storage.objects FOR ALL TO authenticated
USING (
  bucket_id = 'payment-qr'
  AND public.is_teacher()
  AND (storage.foldername(name))[1] = public.current_tenant_id()::text
)
WITH CHECK (
  bucket_id = 'payment-qr'
  AND public.is_teacher()
  AND (storage.foldername(name))[1] = public.current_tenant_id()::text
);

CREATE POLICY "Tenant members read payment qr"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'payment-qr'
  AND (storage.foldername(name))[1] = public.current_tenant_id()::text
);