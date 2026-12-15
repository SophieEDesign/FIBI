-- Owner toggle: show trip cost totals on shared itinerary links.
-- Default off so home/travel profile details stay private unless the owner opts in.
-- Shared viewers never receive the owner's travel_profiles row; costs are place scenarios only.

ALTER TABLE public.itineraries
  ADD COLUMN IF NOT EXISTS share_costs_visible BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.itineraries.share_costs_visible IS
  'When true, active share links may show trip cost totals (place scenarios only; no home postcode).';

DROP FUNCTION IF EXISTS public.get_shared_itinerary_meta(TEXT);

CREATE OR REPLACE FUNCTION public.get_shared_itinerary_meta(share_token_param TEXT)
RETURNS TABLE (
  id UUID,
  name TEXT,
  start_date DATE,
  end_date DATE,
  cover_image_url TEXT,
  created_at TIMESTAMPTZ,
  share_type TEXT,
  share_costs_visible BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT
    i.id,
    i.name,
    i.start_date,
    i.end_date,
    i.cover_image_url,
    i.created_at,
    ish.share_type,
    i.share_costs_visible
  FROM itinerary_shares ish
  INNER JOIN itineraries i ON i.id = ish.itinerary_id
  WHERE ish.share_token = share_token_param
    AND ish.revoked_at IS NULL;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_shared_itinerary_meta(TEXT) TO anon, authenticated;
