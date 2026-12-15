-- Trip-level cost lines that are not tied to a single place visit:
-- manual extras (flights, insurance) and travel between places on the plan.

CREATE TABLE IF NOT EXISTS public.trip_expense_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  itinerary_id uuid NOT NULL REFERENCES public.itineraries(id) ON DELETE CASCADE,
  kind text NOT NULL,
  category text NOT NULL DEFAULT 'other',
  label text NOT NULL,
  amount_low_pence integer NOT NULL,
  amount_high_pence integer NOT NULL,
  from_saved_item_id uuid REFERENCES public.saved_items(id) ON DELETE SET NULL,
  to_saved_item_id uuid REFERENCES public.saved_items(id) ON DELETE SET NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT trip_expense_lines_kind CHECK (kind IN ('manual', 'travel_leg')),
  CONSTRAINT trip_expense_lines_category CHECK (
    category IN (
      'flight',
      'train',
      'coach',
      'ferry',
      'car',
      'parking',
      'food',
      'insurance',
      'other'
    )
  ),
  CONSTRAINT trip_expense_lines_amounts CHECK (
    amount_low_pence >= 0
    AND amount_high_pence >= 0
    AND amount_high_pence >= amount_low_pence
  ),
  CONSTRAINT trip_expense_lines_label_len CHECK (char_length(trim(label)) BETWEEN 1 AND 120),
  CONSTRAINT trip_expense_lines_travel_leg_ends CHECK (
    kind <> 'travel_leg'
    OR (from_saved_item_id IS NOT NULL AND to_saved_item_id IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS trip_expense_lines_itinerary_idx
  ON public.trip_expense_lines (itinerary_id, created_at ASC);

CREATE INDEX IF NOT EXISTS trip_expense_lines_user_idx
  ON public.trip_expense_lines (user_id);

DROP TRIGGER IF EXISTS trip_expense_lines_set_updated_at ON public.trip_expense_lines;
CREATE TRIGGER trip_expense_lines_set_updated_at
  BEFORE UPDATE ON public.trip_expense_lines
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.trip_expense_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_expense_lines FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS trip_expense_lines_select ON public.trip_expense_lines;
CREATE POLICY trip_expense_lines_select
  ON public.trip_expense_lines
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS trip_expense_lines_insert ON public.trip_expense_lines;
CREATE POLICY trip_expense_lines_insert
  ON public.trip_expense_lines
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.itineraries i
      WHERE i.id = itinerary_id AND i.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS trip_expense_lines_update ON public.trip_expense_lines;
CREATE POLICY trip_expense_lines_update
  ON public.trip_expense_lines
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.itineraries i
      WHERE i.id = itinerary_id AND i.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS trip_expense_lines_delete ON public.trip_expense_lines;
CREATE POLICY trip_expense_lines_delete
  ON public.trip_expense_lines
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

REVOKE ALL ON TABLE public.trip_expense_lines FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.trip_expense_lines TO authenticated;

COMMENT ON TABLE public.trip_expense_lines IS
  'Trip-level costs: manual lines (flights and so on) and travel between places on a plan.';
