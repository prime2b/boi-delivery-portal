-- Correção: a janela de 3 h da automação editorial usava `horário < início + 3 h`, que dá a volta na meia-noite.
-- Com o horário agendado depois das 21h a condição nunca era verdadeira e a tarefa não era criada.
-- Agora a janela é calculada com data e hora (timestamps) e considera também a janela iniciada no dia anterior
-- (ex.: agendada às 23:00 e ainda aberta à 01:00). Mesmo contrato: chave da janela evita duplicar, limite semanal vale.
create or replace function authz.editorial_enqueue_due() returns int
language plpgsql security definer set search_path = '' as $$
declare
  c public.editorial_configs; v_local timestamp := now() at time zone 'America/Sao_Paulo'; n int := 0;
  v_key text; d date; v_start timestamp;
begin
  for c in select * from public.editorial_configs where enabled for update skip locked loop
    foreach d in array array[v_local::date, v_local::date - 1] loop
      v_start := d + c.run_time;
      if v_local >= v_start and v_local < v_start + interval '3 hours'
         and extract(dow from d)::int = any(c.weekdays)
         and authz.editorial_week_count(c.kind) < c.weekly_limit then
        v_key := to_char(d, 'YYYY-MM-DD') || 'T' || to_char(c.run_time, 'HH24:MI');
        insert into public.generation_jobs(kind, trigger, window_key, config_snapshot)
        values (c.kind, 'schedule', v_key, to_jsonb(c) - 'updated_by' - 'updated_at')
        on conflict (kind, window_key) do nothing;
        if found then n := n + 1; end if;
      end if;
    end loop;
  end loop;
  return n;
end $$;
