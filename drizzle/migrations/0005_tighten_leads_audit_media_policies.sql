DROP POLICY IF EXISTS "Directors can update leads" ON public.leads;
DROP POLICY IF EXISTS "Directors can view and manage leads" ON public.leads;
DROP POLICY IF EXISTS "Anyone can create leads" ON public.leads;
CREATE POLICY "Super admins can view leads" ON public.leads FOR SELECT TO authenticated USING (public.is_super_admin(auth.uid()));
CREATE POLICY "Super admins can update leads" ON public.leads FOR UPDATE TO authenticated USING (public.is_super_admin(auth.uid())) WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY "Anyone can submit leads" ON public.leads FOR INSERT TO anon, authenticated WITH CHECK (
  length(btrim(school_name)) BETWEEN 1 AND 200 AND length(btrim(contact_name)) BETWEEN 1 AND 200
  AND length(email) BETWEEN 3 AND 255 AND email LIKE '%@%' AND coalesce(length(message),0) <= 5000
);
DROP POLICY IF EXISTS "System can create audit logs" ON public.audit_logs;
CREATE POLICY "Users can create own audit logs" ON public.audit_logs FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "Authenticated users can upload media" ON storage.objects;