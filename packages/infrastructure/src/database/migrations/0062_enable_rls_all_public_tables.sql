-- RLS ligado em TODA tabela do schema public. Acesso aos dados é só pela API
-- (service role, que ignora RLS); sem policies, a chave anon/authenticated do
-- Supabase não lê nem escreve nada direto pela API REST.
--
-- As migrations antigas só ligavam RLS em parte das tabelas (o resto foi ligado
-- à mão em dev e prod). Este bloco deixa isso registrado e cobre qualquer banco
-- novo. Idempotente: ENABLE em tabela que já tem RLS não muda nada.
DO $$
DECLARE
  t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END
$$;
