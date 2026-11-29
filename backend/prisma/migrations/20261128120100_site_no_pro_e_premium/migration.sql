-- O site entra no Pro e no Premium.
--
-- Os planos ganham o módulo, e quem já assina um dos dois ganha o módulo ligado:
-- pagar pelo Pro e não ver "Meu site" no menu seria a mesma troca pela metade
-- que já corrigimos na mudança de plano.

UPDATE "plans"
SET "modules" = array_append("modules", 'site'::"ModuleKey"), "updatedAt" = NOW()
WHERE "slug" IN ('pro', 'premium')
  AND NOT ('site'::"ModuleKey" = ANY("modules"));

-- O texto do Pro passa a citar o site. Só troca se ainda for o texto do seed:
-- descrição editada no painel do super admin é dele.
UPDATE "plans"
SET "description" = 'Para a equipe: agenda, financeiro, comissões, relatórios, inteligência (risco de falta, encaixes e resumo do mês) e o site pronto do seu espaço.'
WHERE "slug" = 'pro'
  AND "description" = 'Para a equipe: agenda, financeiro, comissões, relatórios e inteligência (risco de falta, encaixes e resumo do mês).';

INSERT INTO "company_modules" ("id", "companyId", "module", "enabled", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, s."companyId", 'site'::"ModuleKey", true, NOW(), NOW()
FROM "subscriptions" s
JOIN "plans" p ON p."id" = s."planId"
WHERE 'site'::"ModuleKey" = ANY(p."modules")
ON CONFLICT ("companyId", "module") DO UPDATE SET "enabled" = true, "updatedAt" = NOW();
