import type { ModuleKey } from '@prisma/client';
import { env } from '../../config/env';

/**
 * O valor e a descrição da mensalidade no Asaas.
 *
 * A mensalidade é o preço do plano mais os adicionais contratados — hoje só o
 * domínio próprio do site. Toda troca que mexe no valor (contratar, mudar de
 * plano, reajustar o plano, ligar ou desligar o domínio) passa por aqui: se
 * cada uma somasse por conta própria, bastava um caminho esquecer o adicional
 * para a cobrança voltar ao preço cheio do plano sem ninguém perceber.
 */
export function cobrancaMensal(
  plan: { name: string; price: unknown; modules: ModuleKey[] },
  domainAddon: boolean,
) {
  // O domínio só vale num plano com site. Descendo para o Starter, ele sai da
  // conta junto com o módulo.
  const comDominio = domainAddon && plan.modules.includes('site');
  const total = Number(plan.price) + (comDominio ? env.SITE_DOMAIN_PRICE : 0);

  return {
    value: Math.round(total * 100) / 100,
    description: `CliniStudio — plano ${plan.name}${comDominio ? ' + domínio próprio' : ''}`,
  };
}
