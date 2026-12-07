-- 073: Collapse overlapping travel_guides / travel_guide_places RLS policies.

DROP POLICY IF EXISTS "Anyone can read published travel guides" ON public.travel_guides;
DROP POLICY IF EXISTS "Admins manage travel guides" ON public.travel_guides;

CREATE POLICY travel_guides_select
  ON public.travel_guides
  FOR SELECT
  USING (
    status = 'published'
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  );

CREATE POLICY travel_guides_admin_insert
  ON public.travel_guides
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  );

CREATE POLICY travel_guides_admin_update
  ON public.travel_guides
  FOR UPDATE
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

CREATE POLICY travel_guides_admin_delete
  ON public.travel_guides
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Anyone can read places on published guides" ON public.travel_guide_places;
DROP POLICY IF EXISTS "Admins manage travel guide places" ON public.travel_guide_places;

CREATE POLICY travel_guide_places_select
  ON public.travel_guide_places
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.travel_guides g
      WHERE g.id = travel_guide_places.guide_id
        AND g.status = 'published'
    )
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  );

CREATE POLICY travel_guide_places_admin_insert
  ON public.travel_guide_places
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  );

CREATE POLICY travel_guide_places_admin_update
  ON public.travel_guide_places
  FOR UPDATE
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

CREATE POLICY travel_guide_places_admin_delete
  ON public.travel_guide_places
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  );
