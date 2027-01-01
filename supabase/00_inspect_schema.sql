-- READ ONLY. Return one JSON object for review before running 01.
SELECT jsonb_build_object(
  'columns',(SELECT jsonb_agg(to_jsonb(c) ORDER BY table_name,ordinal_position)
    FROM information_schema.columns c WHERE table_schema='public' AND table_name IN ('customers','subscriptions','deliveries','payments')),
  'constraints',(SELECT jsonb_agg(jsonb_build_object('table',r.relname,'constraint',c.conname,'definition',pg_get_constraintdef(c.oid)))
    FROM pg_constraint c JOIN pg_class r ON r.oid=c.conrelid JOIN pg_namespace n ON n.oid=r.relnamespace
    WHERE n.nspname='public' AND r.relname IN ('customers','subscriptions','deliveries','payments')),
  'policies',(SELECT jsonb_agg(to_jsonb(p)) FROM pg_policies p WHERE schemaname='public' AND tablename IN ('customers','subscriptions','deliveries','payments')),
  'indexes',(SELECT jsonb_agg(to_jsonb(i)) FROM pg_indexes i WHERE schemaname='public' AND tablename IN ('customers','subscriptions','deliveries','payments')),
  'rls',(SELECT jsonb_agg(jsonb_build_object('table',c.relname,'enabled',c.relrowsecurity))
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('customers','subscriptions','deliveries','payments'))
) AS core_schema;
