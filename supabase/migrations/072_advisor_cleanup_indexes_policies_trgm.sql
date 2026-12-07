-- 072: Remaining advisor tidy-up (safe behaviour-preserving changes).
-- 1. Drop duplicate saved_items user_id index.
-- 2. Move pg_trgm out of public into extensions.
-- 3. Collapse overlapping permissive RLS policies without changing who can see what.

-- 1. Duplicate index ---------------------------------------------------------

DROP INDEX IF EXISTS public.idx_saved_items_user_id;

-- 2. pg_trgm → extensions ----------------------------------------------------

CREATE SCHEMA IF NOT EXISTS extensions;
GRANT USAGE ON SCHEMA extensions TO postgres, anon, authenticated, service_role;

ALTER EXTENSION pg_trgm SET SCHEMA extensions;

-- 3. Overlapping permissive policies ----------------------------------------
-- Pattern: when an admin/owner ALL policy overlaps a SELECT policy, narrow
-- the ALL policy to write commands, or merge the two SELECT expressions.

-- saved_items: "read" is a subset of "view" (owner OR collaborator).
DROP POLICY IF EXISTS "Users can read their own saved items" ON public.saved_items;

-- itinerary_shares: one SELECT covering public active + owner (incl. revoked).
DROP POLICY IF EXISTS "Public can view active shares" ON public.itinerary_shares;
DROP POLICY IF EXISTS "Users can view their own itinerary shares" ON public.itinerary_shares;

CREATE POLICY "Users or public can view itinerary shares"
  ON public.itinerary_shares
  FOR SELECT
  USING (
    revoked_at IS NULL
    OR EXISTS (
      SELECT 1
      FROM public.itineraries
      WHERE itineraries.id = itinerary_shares.itinerary_id
        AND itineraries.user_id = (SELECT auth.uid())
    )
  );

-- itinerary_collaborators: owner ALL overlaps collaborator SELECT.
DROP POLICY IF EXISTS "Owner can manage collaborators" ON public.itinerary_collaborators;

CREATE POLICY "Owner can insert collaborators"
  ON public.itinerary_collaborators
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.itineraries
      WHERE itineraries.id = itinerary_collaborators.itinerary_id
        AND itineraries.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Owner can update collaborators"
  ON public.itinerary_collaborators
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.itineraries
      WHERE itineraries.id = itinerary_collaborators.itinerary_id
        AND itineraries.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.itineraries
      WHERE itineraries.id = itinerary_collaborators.itinerary_id
        AND itineraries.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Owner can delete collaborators"
  ON public.itinerary_collaborators
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.itineraries
      WHERE itineraries.id = itinerary_collaborators.itinerary_id
        AND itineraries.user_id = (SELECT auth.uid())
    )
  );

-- site_settings: admin ALL overlaps authenticated SELECT.
DROP POLICY IF EXISTS "Admins can update site_settings" ON public.site_settings;

CREATE POLICY "Admins can insert site_settings"
  ON public.site_settings
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  );

CREATE POLICY "Admins can update site_settings"
  ON public.site_settings
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  );

CREATE POLICY "Admins can delete site_settings"
  ON public.site_settings
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  );

-- experiences + child tables: admin ALL overlaps public SELECT.
-- Merge SELECT into one policy; keep admin writes as separate commands.

DROP POLICY IF EXISTS experiences_public_read ON public.experiences;
DROP POLICY IF EXISTS experiences_admin_all ON public.experiences;

CREATE POLICY experiences_select
  ON public.experiences
  FOR SELECT
  TO anon, authenticated
  USING (
    status = 'published'
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  );

CREATE POLICY experiences_admin_insert
  ON public.experiences
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  );

CREATE POLICY experiences_admin_update
  ON public.experiences
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  );

CREATE POLICY experiences_admin_delete
  ON public.experiences
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  );

DROP POLICY IF EXISTS experience_external_ids_public_read ON public.experience_external_ids;
DROP POLICY IF EXISTS experience_external_ids_admin_all ON public.experience_external_ids;

CREATE POLICY experience_external_ids_select
  ON public.experience_external_ids
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.experiences e
      WHERE e.id = experience_external_ids.experience_id
        AND e.status = 'published'
    )
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  );

CREATE POLICY experience_external_ids_admin_insert
  ON public.experience_external_ids
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  );

CREATE POLICY experience_external_ids_admin_update
  ON public.experience_external_ids
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  );

CREATE POLICY experience_external_ids_admin_delete
  ON public.experience_external_ids
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  );

DROP POLICY IF EXISTS experience_media_public_read ON public.experience_media;
DROP POLICY IF EXISTS experience_media_admin_all ON public.experience_media;

CREATE POLICY experience_media_select
  ON public.experience_media
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.experiences e
      WHERE e.id = experience_media.experience_id
        AND e.status = 'published'
    )
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  );

CREATE POLICY experience_media_admin_insert
  ON public.experience_media
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  );

CREATE POLICY experience_media_admin_update
  ON public.experience_media
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  );

CREATE POLICY experience_media_admin_delete
  ON public.experience_media
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  );

DROP POLICY IF EXISTS experience_occurrences_public_read ON public.experience_occurrences;
DROP POLICY IF EXISTS experience_occurrences_admin_all ON public.experience_occurrences;

CREATE POLICY experience_occurrences_select
  ON public.experience_occurrences
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.experiences e
      WHERE e.id = experience_occurrences.experience_id
        AND e.status = 'published'
    )
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  );

CREATE POLICY experience_occurrences_admin_insert
  ON public.experience_occurrences
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  );

CREATE POLICY experience_occurrences_admin_update
  ON public.experience_occurrences
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  );

CREATE POLICY experience_occurrences_admin_delete
  ON public.experience_occurrences
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  );
