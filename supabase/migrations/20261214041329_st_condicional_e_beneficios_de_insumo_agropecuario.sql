-- A ST não decorre só da NCM: o Convênio ICMS 142/2018 exige o binômio
-- NCM + descrição. A base marcava posições inteiras com um segmento, o que
-- transforma em "tem ST" produtos que a descrição do CEST não alcança.
--
-- Duas posições corrigidas aqui, ambas com evidência firme:
--   3808 — o segmento "Tintas e vernizes" só alcança embalagem de uso
--          domissanitário. Defensivo agrícola fica fora.
--   2309 — o CEST 22.001.00 é "Ração tipo pet para animais domésticos".
--          Suplemento mineral para bovino não é ração pet.

alter table public.ncm add column if not exists st_condicional       boolean not null default false;
alter table public.ncm add column if not exists st_condicao          text;
alter table public.ncm add column if not exists beneficio            text;
alter table public.ncm add column if not exists beneficio_base_legal text;

comment on column public.ncm.st_condicional is 'true quando a ST depende da descrição/destinação do produto, não só da NCM (binômio do Conv. ICMS 142/2018).';
comment on column public.ncm.st_condicao is 'Em que caso a ST realmente se aplica.';
comment on column public.ncm.beneficio is 'Benefício fiscal de ICMS aplicável ao produto, quando houver.';
comment on column public.ncm.beneficio_base_legal is 'Norma que concede o benefício, incluindo a internalização no Acre.';

-- ---------- 3808: defensivos ----------
-- Mantêm ST sem ressalva os que a própria descrição diz ser de uso
-- domissanitário direto. Os demais passam a condicionais.
update public.ncm
set st_condicional = true,
    st_condicao = 'Só há ST quando o produto for de uso domissanitário (embalagem para venda ao consumidor final). Defensivo agrícola em embalagem de uso profissional fica fora da ST.',
    beneficio = 'Isento de ICMS nas operações internas no Acre (insumo agropecuário)',
    beneficio_base_legal = 'Convênio ICMS 100/97, cláusula primeira, I; internalizado pelo Decreto AC 921/1998, art. 2º. Exige registro no MAPA e o número do registro no documento fiscal.'
where left(ncm,4) = '3808'
  and descricao !~* 'domissanit';

-- ---------- 2309: alimentação animal ----------
-- 2309.10.00 é, pela própria NCM, alimento para cães e gatos: segue com ST.
-- As subposições de 2309.90 abrigam tanto produto pet quanto insumo para
-- rebanho, então a ST vira condicional.
update public.ncm
set st_condicional = true,
    st_condicao = 'Só há ST quando o produto for ração tipo "pet" para animais domésticos (CEST 22.001.00). Suplemento, sal mineralizado e ração para rebanho ficam fora da ST.',
    beneficio = 'Isento de ICMS nas operações internas no Acre (insumo agropecuário), quando destinado à alimentação animal',
    beneficio_base_legal = 'Convênio ICMS 100/97, cláusula primeira, III (rações, concentrados e suplementos) e VI (sal mineralizado); internalizado pelo Decreto AC 921/1998, art. 2º. O Decreto AC 10.160/2021 revogou a isenção apenas da cláusula primeira, II, e da cláusula segunda, III — estes incisos seguem isentos. Exige registro no MAPA e o número do registro no documento fiscal.'
where ncm like '2309%'
  and ncm <> '23091000';

-- A versão da base é o que invalida o cache dos navegadores. Sem incluir as
-- colunas novas no md5, estas alterações não chegariam a quem já sincronizou.
create or replace function public.recalcular_versao_ncm()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_versao text;
  v_total  integer;
begin
  select md5(coalesce(string_agg(
           n.ncm || '|' || n.descricao || '|' || coalesce(n.segmento, '') || '|' ||
           coalesce(n.mva::text, '') || '|' || coalesce(n.monofasico, '') || '|' ||
           n.st_condicional::text || '|' || coalesce(n.st_condicao, '') || '|' ||
           coalesce(n.beneficio, '') || '|' || coalesce(n.beneficio_base_legal, ''),
           E'\n' order by n.ncm), '')),
         count(*)
    into v_versao, v_total
  from public.ncm n;

  insert into public.ncm_versao (id, versao, total, atualizado_em)
  values (true, v_versao, v_total, now())
  on conflict (id) do update
    set versao = excluded.versao,
        total = excluded.total,
        atualizado_em = excluded.atualizado_em;

  return null;
end;
$$;

revoke all on function public.recalcular_versao_ncm() from public, anon, authenticated;

-- Força o recálculo agora, já com as colunas novas no cálculo.
update public.ncm set descricao = descricao where ncm = '23091000';
