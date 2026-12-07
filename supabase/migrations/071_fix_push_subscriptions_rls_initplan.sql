-- 071: Finish RLS initplan fix for push_subscriptions (missed by 069's regex).

ALTER POLICY push_subscriptions_select_own ON public.push_subscriptions
  USING ((select auth.uid()) = user_id);

ALTER POLICY push_subscriptions_insert_own ON public.push_subscriptions
  WITH CHECK ((select auth.uid()) = user_id);

ALTER POLICY push_subscriptions_update_own ON public.push_subscriptions
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

ALTER POLICY push_subscriptions_delete_own ON public.push_subscriptions
  USING ((select auth.uid()) = user_id);
