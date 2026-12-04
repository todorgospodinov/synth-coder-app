CREATE TABLE public.admin_bootstrap (id boolean PRIMARY KEY DEFAULT true CHECK (id), claimed boolean NOT NULL DEFAULT false, admin_exists boolean NOT NULL DEFAULT false, checked_at timestamptz);
GRANT ALL ON public.admin_bootstrap TO service_role;
ALTER TABLE public.admin_bootstrap ENABLE ROW LEVEL SECURITY;
INSERT INTO public.admin_bootstrap(id) VALUES(true);
CREATE FUNCTION public.claim_admin_bootstrap() RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$ BEGIN UPDATE public.admin_bootstrap SET claimed = true WHERE id = true AND claimed = false AND admin_exists = false; RETURN FOUND; END $$;
REVOKE ALL ON FUNCTION public.claim_admin_bootstrap() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_admin_bootstrap() TO service_role;