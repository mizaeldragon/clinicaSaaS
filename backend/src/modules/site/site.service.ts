import { CustomDomainStatus, Prisma, SitePhotoKind } from '@prisma/client';
import { env } from '../../config/env';
import { prisma } from '../../shared/database/prisma';
import { tenantContext } from '../../shared/database/tenantContext';
import {
  AppError,
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../../shared/errors/AppError';
import { asaas } from '../../shared/integrations/asaas';
import { vercel, VercelError, type VercelVerification } from '../../shared/integrations/vercel';
import { invalidateCompanyContext } from '../../shared/services/companyContext.service';
import { logger } from '../../shared/utils/logger';
import { billingService } from '../billing/billing.service';
import { cobrancaMensal } from '../billing/cobranca';
import { getStorefront } from '../public/public.service';
import { apagarUpload } from '../uploads/uploads.routes';
import type { CreatePhotoDTO, UpdateSiteDTO } from './site.schema';

/** Quantas fotos cabem em cada seção. Mais que isso ninguém rola para ver. */
export const LIMITES = {
  GALLERY: 30,
  BEFORE_AFTER: 10,
  depoimentos: 12,
} as const;

/** IP fixo da Vercel para domínio raiz, e o CNAME para subdomínio. */
const DNS_VERCEL = { A: '76.76.21.21', CNAME: 'cname.vercel-dns.com' };

/** Segundo nível dos domínios do Brasil e afins: studiodalu.COM.BR. */
const SEGUNDO_NIVEL = new Set([
  'com',
  'net',
  'org',
  'gov',
  'edu',
  'art',
  'blog',
  'eco',
  'adv',
  'med',
  'eti',
  'ind',
  'inf',
  'tur',
  'nom',
  'psi',
  'odo',
  'tec',
  'tv',
  'app',
  'dev',
  'log',
  'vet',
  'arq',
  'eng',
  'esp',
  'rec',
  'emp',
  'ong',
  'co',
  'fot',
  'mus',
  'slg',
  'bio',
  'far',
  'fst',
]);

/** Só os domínios do próprio produto ficam de fora — eles já são nossos. */
const DOMINIOS_RESERVADOS = ['clinistudio.com.br', 'vercel.app', 'railway.app'];

/**
 * Deixa o domínio no formato guardado: minúsculo, sem protocolo, sem caminho e
 * sem "www.". A dona cola "https://www.StudioDaLu.com.br/" e o que se guarda é
 * "studiodalu.com.br".
 */
export function normalizarDominio(bruto: string): string {
  return bruto
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, '')
    .split(/[/?#]/)[0]
    .replace(/:\d+$/, '')
    .replace(/\.$/, '')
    .replace(/^www\./, '');
}

function validarDominio(dominio: string) {
  const formato = /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
  if (!formato.test(dominio)) {
    throw new BadRequestError('Domínio inválido. Use algo como studiodalu.com.br');
  }
  if (DOMINIOS_RESERVADOS.some((r) => dominio === r || dominio.endsWith(`.${r}`))) {
    throw new BadRequestError('Esse domínio não pode ser usado. Cadastre um domínio seu.');
  }
  // Em desenvolvimento, "studio.localhost" abre no navegador sem DNS nenhum —
  // é como se testa o domínio próprio na máquina.
  if (env.isProduction && dominio.endsWith('.localhost')) {
    throw new BadRequestError('Domínio inválido. Use algo como studiodalu.com.br');
  }
}

/** studiodalu.com.br é raiz; agenda.studiodalu.com.br não é. */
export function ehDominioRaiz(dominio: string): boolean {
  const partes = dominio.split('.');
  const ultimo = partes[partes.length - 1];
  const penultimo = partes[partes.length - 2];
  const tamanhoDaRaiz = ultimo.length === 2 && SEGUNDO_NIVEL.has(penultimo) ? 3 : 2;
  return partes.length <= tamanhoDaRaiz;
}

/** Os registros que a dona cria no lugar onde comprou o domínio. */
function instrucoesDns(dominio: string) {
  if (ehDominioRaiz(dominio)) {
    return [
      { tipo: 'A', nome: '@', valor: DNS_VERCEL.A },
      { tipo: 'CNAME', nome: 'www', valor: DNS_VERCEL.CNAME },
    ];
  }
  const raiz = dominio.split('.').slice(1).join('.');
  return [{ tipo: 'CNAME', nome: dominio.slice(0, -raiz.length - 1), valor: DNS_VERCEL.CNAME }];
}

/**
 * Monta um endereço público do CliniStudio. Os formatos:
 *   /{empresa}                           o site (ou o agendamento, sem site)
 *   /{empresa}/agendar                   o agendamento do espaço
 *   /{empresa}/agendar/{profissional}    o link individual
 */
function enderecoDoPainel(caminho: string) {
  return `${env.APP_URL.replace(/\/$/, '')}${caminho}`;
}

function ehUploadDaEmpresa(url: string, companyId: string) {
  return url.startsWith(`${env.PUBLIC_URL}/uploads/${companyId}/`);
}

/** A configuração do site, criada vazia no primeiro acesso. */
async function carregarSite(companyId: string) {
  return prisma.companySite.upsert({
    where: { companyId },
    create: { companyId },
    update: {},
  });
}

async function carregarAssinatura(companyId: string) {
  const subscription = await tenantContext.runAsSystem(
    async () =>
      await prisma.subscription.findUnique({ where: { companyId }, include: { plan: true } }),
  );
  if (!subscription) throw new NotFoundError('Assinatura');
  return subscription;
}

/**
 * Leva o valor novo da mensalidade para o Asaas.
 *
 * Quem ainda está no teste não tem assinatura lá: o adicional entra sozinho
 * quando ela contratar, porque `subscribe` também passa por `cobrancaMensal`.
 */
async function atualizarMensalidade(companyId: string, domainAddon: boolean) {
  const subscription = await carregarAssinatura(companyId);
  if (!subscription.asaasSubscriptionId || !asaas.isEnabled()) return;

  await asaas.updateSubscription(
    subscription.asaasSubscriptionId,
    cobrancaMensal(subscription.plan, domainAddon),
  );

  try {
    await billingService.syncPayments(companyId);
  } catch (error) {
    logger.warn({ error, companyId }, 'Não foi possível atualizar o espelho das cobranças');
  }
}

/** Tira o domínio (e o www dele) da Vercel. Falha aqui não trava a dona. */
async function tirarDaVercel(dominio: string) {
  if (!vercel.isEnabled()) return;
  const nomes = ehDominioRaiz(dominio) ? [`www.${dominio}`, dominio] : [dominio];
  for (const nome of nomes) {
    await vercel.removeDomain(nome).catch((error) => {
      logger.error({ error, dominio: nome }, 'Domínio não saiu da Vercel; remova à mão');
    });
  }
}

/**
 * Pergunta à Vercel em que pé está o domínio: se é nosso (verificação) e se o
 * DNS já aponta para cá. Os dois juntos = site no ar.
 */
async function situacaoNaVercel(dominio: string): Promise<{
  status: CustomDomainStatus;
  verificacao: VercelVerification[] | null;
}> {
  let projeto = await vercel.getDomain(dominio);
  if (!projeto.verified) {
    projeto = await vercel.verifyDomain(dominio).catch(() => projeto);
  }
  if (!projeto.verified) {
    return { status: CustomDomainStatus.PENDING, verificacao: projeto.verification ?? null };
  }

  const config = await vercel.getConfig(dominio);
  return {
    status: config.misconfigured ? CustomDomainStatus.PENDING : CustomDomainStatus.ACTIVE,
    verificacao: null,
  };
}

/** O bloco do domínio próprio que o editor mostra. */
function resumoDoDominio(
  site: Awaited<ReturnType<typeof carregarSite>>,
  domainAddon: boolean,
  planoTemSite: boolean,
) {
  return {
    preco: env.SITE_DOMAIN_PRICE,
    /** Falso enquanto a contratação está fechada (SITE_DOMAIN_ENABLED). */
    disponivel: env.SITE_DOMAIN_ENABLED,
    contratado: domainAddon && planoTemSite,
    automatico: vercel.isEnabled(),
    nome: site.customDomain,
    status: site.customDomainStatus,
    conferidoEm: site.customDomainCheckedAt,
    verificacao: site.customDomainVerification,
    dns: site.customDomain ? instrucoesDns(site.customDomain) : [],
  };
}

/** O endereço "oficial" do site: o domínio próprio, quando já está no ar. */
function enderecoDoSite(
  slug: string,
  site: { customDomain: string | null; customDomainStatus: CustomDomainStatus | null },
  domainAddon: boolean,
) {
  if (domainAddon && site.customDomain && site.customDomainStatus === 'ACTIVE') {
    return `https://${site.customDomain}`;
  }
  return enderecoDoPainel(`/${slug}`);
}

/**
 * Tudo o que o site mostra, já montado.
 *
 * O que vem do sistema (serviços, equipe, horários, endereço) sai da mesma
 * vitrine do link de agendamento — por isso o site nunca fica desatualizado.
 * Precisa rodar dentro do contexto da empresa.
 */
export async function montarSite(companyId: string) {
  const [storefront, site, photos, testimonials, extras] = await Promise.all([
    getStorefront(companyId),
    carregarSite(companyId),
    // Só o que a página desenha: a resposta é pública.
    prisma.sitePhoto.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, kind: true, url: true, beforeUrl: true, caption: true, sortOrder: true },
    }),
    prisma.siteTestimonial.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, authorName: true, text: true, rating: true, sortOrder: true },
    }),
    tenantContext.runAsSystem(
      async () =>
        await prisma.company.findUnique({
          where: { id: companyId },
          select: {
            publicBookingEnabled: true,
            email: true,
            modules: { where: { enabled: true }, select: { module: true } },
            subscription: { select: { domainAddon: true } },
          },
        }),
    ),
  ]);

  // O link individual de cada profissional, para o "agendar com ela".
  const slugs = await prisma.professional.findMany({
    where: { id: { in: storefront.professionals.map((p) => p.id) } },
    select: { id: true, publicSlug: true },
  });
  const slugDe = new Map(slugs.map((p) => [p.id, p.publicSlug]));

  const agendaAberta =
    Boolean(extras?.publicBookingEnabled) &&
    Boolean(extras?.modules.some((m) => m.module === 'appointments'));
  const domainAddon = Boolean(extras?.subscription?.domainAddon);
  const slug = storefront.company.slug;

  // Lista do que sai, e não do que fica: campo novo no modelo só aparece no
  // site público quando alguém o põe aqui de propósito.
  const publico = {
    published: site.published,
    theme: site.theme,
    headline: site.headline,
    subheadline: site.subheadline,
    heroImageUrl: site.heroImageUrl,
    aboutTitle: site.aboutTitle,
    aboutText: site.aboutText,
    aboutImageUrl: site.aboutImageUrl,
    instagram: site.instagram,
    facebook: site.facebook,
    tiktok: site.tiktok,
    showServices: site.showServices,
    showPrices: site.showPrices,
    showTeam: site.showTeam,
    showGallery: site.showGallery,
    showBeforeAfter: site.showBeforeAfter,
    showTestimonials: site.showTestimonials,
    showLocation: site.showLocation,
    customDomain: site.customDomain,
    customDomainStatus: site.customDomainStatus,
  };

  return {
    company: { ...storefront.company, email: extras?.email ?? null },
    site: publico,
    businessHours: storefront.businessHours,
    categories: storefront.categories,
    services: storefront.services,
    professionals: storefront.professionals.map((p) => ({
      ...p,
      bookingUrl:
        agendaAberta && slugDe.get(p.id)
          ? enderecoDoPainel(`/${slug}/agendar/${slugDe.get(p.id)}`)
          : null,
    })),
    gallery: photos.filter((p) => p.kind === SitePhotoKind.GALLERY),
    beforeAfter: photos.filter((p) => p.kind === SitePhotoKind.BEFORE_AFTER),
    testimonials,
    bookingUrl: agendaAberta ? enderecoDoPainel(`/${slug}/agendar`) : null,
    siteUrl: enderecoDoSite(slug, site, domainAddon),
  };
}

export const siteService = {
  /** O editor: configuração, fotos, depoimentos e o domínio. */
  async get(companyId: string) {
    const [site, photos, testimonials, subscription, company] = await Promise.all([
      carregarSite(companyId),
      prisma.sitePhoto.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }),
      prisma.siteTestimonial.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }),
      carregarAssinatura(companyId),
      tenantContext.runAsSystem(
        async () =>
          await prisma.company.findUnique({
            where: { id: companyId },
            select: { slug: true, publicBookingEnabled: true },
          }),
      ),
    ]);
    if (!company) throw new NotFoundError('Empresa');

    const planoTemSite = subscription.plan.modules.includes('site');

    return {
      site,
      gallery: photos.filter((p) => p.kind === SitePhotoKind.GALLERY),
      beforeAfter: photos.filter((p) => p.kind === SitePhotoKind.BEFORE_AFTER),
      testimonials,
      limites: LIMITES,
      publicBookingEnabled: company.publicBookingEnabled,
      siteUrl: enderecoDoSite(company.slug, site, subscription.domainAddon),
      enderecoPadrao: enderecoDoPainel(`/${company.slug}`),
      dominio: resumoDoDominio(site, subscription.domainAddon, planoTemSite),
    };
  },

  /** A prévia do editor: o site como ficaria, publicado ou não. */
  preview(companyId: string) {
    return montarSite(companyId);
  },

  async update(companyId: string, dto: UpdateSiteDTO) {
    const anterior = await carregarSite(companyId);
    const site = await prisma.companySite.update({ where: { companyId }, data: dto });

    // Foto trocada ou removida: a antiga não serve para mais nada.
    for (const campo of ['heroImageUrl', 'aboutImageUrl'] as const) {
      if (dto[campo] !== undefined && anterior[campo] && anterior[campo] !== site[campo]) {
        await apagarUpload(anterior[campo], companyId);
      }
    }

    return site;
  },

  /* ------------------------------------------------------------ fotos */

  async addPhoto(companyId: string, dto: CreatePhotoDTO) {
    for (const url of [dto.url, dto.beforeUrl]) {
      if (url && !ehUploadDaEmpresa(url, companyId)) {
        throw new BadRequestError('Envie a foto pelo botão de envio');
      }
    }

    const total = await prisma.sitePhoto.count({ where: { kind: dto.kind } });
    if (total >= LIMITES[dto.kind]) {
      throw new BadRequestError(
        dto.kind === 'GALLERY'
          ? `A galeria aceita até ${LIMITES.GALLERY} fotos. Remova alguma para enviar outra.`
          : `O antes e depois aceita até ${LIMITES.BEFORE_AFTER} pares. Remova algum para enviar outro.`,
      );
    }

    // Entra no fim da lista.
    const ultima = await prisma.sitePhoto.findFirst({
      where: { kind: dto.kind },
      orderBy: { sortOrder: 'desc' },
      select: { sortOrder: true },
    });

    return prisma.sitePhoto.create({
      data: {
        companyId,
        kind: dto.kind,
        url: dto.url,
        beforeUrl: dto.kind === 'BEFORE_AFTER' ? (dto.beforeUrl ?? null) : null,
        caption: dto.caption ?? null,
        sortOrder: (ultima?.sortOrder ?? -1) + 1,
      },
    });
  },

  async updatePhoto(id: string, caption: string | null | undefined) {
    const photo = await prisma.sitePhoto.findFirst({ where: { id } });
    if (!photo) throw new NotFoundError('Foto');
    return prisma.sitePhoto.update({ where: { id }, data: { caption: caption ?? null } });
  },

  async removePhoto(companyId: string, id: string) {
    const photo = await prisma.sitePhoto.findFirst({ where: { id } });
    if (!photo) throw new NotFoundError('Foto');
    await prisma.sitePhoto.delete({ where: { id } });
    // Sai do disco também: o volume é finito, e foto apagada não volta.
    await apagarUpload(photo.url, companyId);
    await apagarUpload(photo.beforeUrl, companyId);
  },

  /** Grava a ordem em que a dona arrumou as fotos. */
  async reorderPhotos(ids: string[]) {
    const existentes = await prisma.sitePhoto.findMany({
      where: { id: { in: ids } },
      select: { id: true },
    });
    if (existentes.length !== ids.length) throw new NotFoundError('Foto');

    await prisma.$transaction(
      ids.map((id, index) =>
        prisma.sitePhoto.update({ where: { id }, data: { sortOrder: index } }),
      ),
    );
  },

  /* ------------------------------------------------------ depoimentos */

  async addTestimonial(
    companyId: string,
    dto: { authorName: string; text: string; rating: number },
  ) {
    const total = await prisma.siteTestimonial.count();
    if (total >= LIMITES.depoimentos) {
      throw new BadRequestError(
        `Cabem até ${LIMITES.depoimentos} depoimentos. Remova algum para escrever outro.`,
      );
    }
    const ultimo = await prisma.siteTestimonial.findFirst({
      orderBy: { sortOrder: 'desc' },
      select: { sortOrder: true },
    });
    return prisma.siteTestimonial.create({
      data: { companyId, ...dto, sortOrder: (ultimo?.sortOrder ?? -1) + 1 },
    });
  },

  async updateTestimonial(
    id: string,
    dto: Partial<{ authorName: string; text: string; rating: number }>,
  ) {
    const testimonial = await prisma.siteTestimonial.findFirst({ where: { id } });
    if (!testimonial) throw new NotFoundError('Depoimento');
    return prisma.siteTestimonial.update({ where: { id }, data: dto });
  },

  async removeTestimonial(id: string) {
    const testimonial = await prisma.siteTestimonial.findFirst({ where: { id } });
    if (!testimonial) throw new NotFoundError('Depoimento');
    await prisma.siteTestimonial.delete({ where: { id } });
  },

  async reorderTestimonials(ids: string[]) {
    const existentes = await prisma.siteTestimonial.findMany({
      where: { id: { in: ids } },
      select: { id: true },
    });
    if (existentes.length !== ids.length) throw new NotFoundError('Depoimento');
    await prisma.$transaction(
      ids.map((id, index) =>
        prisma.siteTestimonial.update({ where: { id }, data: { sortOrder: index } }),
      ),
    );
  },

  /* ---------------------------------------------------- domínio próprio */

  /**
   * Contrata (ou troca) o domínio próprio.
   *
   * A ordem protege a cobrança: primeiro a Vercel aceita o domínio, depois o
   * Asaas passa a cobrar, e só então o cadastro muda. Se o Asaas recusar, o
   * domínio sai da Vercel e nada fica pela metade.
   */
  async setDomain(companyId: string, bruto: string) {
    if (!env.SITE_DOMAIN_ENABLED) {
      throw new AppError('O domínio próprio chega em breve.', 403, 'COMING_SOON');
    }
    const dominio = normalizarDominio(bruto);
    validarDominio(dominio);

    const subscription = await carregarAssinatura(companyId);
    if (!subscription.plan.modules.includes('site')) {
      throw new AppError(
        'O domínio próprio é do site, que está no Pro e no Premium.',
        403,
        'PLAN_REQUIRED',
      );
    }

    const emUso = await tenantContext.runAsSystem(
      async () =>
        await prisma.companySite.findFirst({
          where: { customDomain: dominio, companyId: { not: companyId } },
          select: { id: true },
        }),
    );
    if (emUso) throw new ConflictError('Esse domínio já está ligado a outro site.');

    const site = await carregarSite(companyId);
    const trocouDeDominio = site.customDomain && site.customDomain !== dominio;

    let status: CustomDomainStatus = CustomDomainStatus.PENDING;
    let verificacao: VercelVerification[] | null = null;

    if (vercel.isEnabled()) {
      try {
        await vercel.addDomain(dominio);
        // O www leva para o endereço sem www: um endereço só no Google.
        if (ehDominioRaiz(dominio)) await vercel.addDomain(`www.${dominio}`, dominio);
        ({ status, verificacao } = await situacaoNaVercel(dominio));
      } catch (error) {
        if (error instanceof VercelError) {
          throw new BadRequestError(`A hospedagem não aceitou esse domínio: ${error.message}`);
        }
        throw error;
      }
    }

    if (!subscription.domainAddon) {
      try {
        await atualizarMensalidade(companyId, true);
      } catch (error) {
        // O domínio novo acabou de entrar na Vercel; sem cobrança, ele sai.
        if (site.customDomain !== dominio) await tirarDaVercel(dominio);
        throw error;
      }
    }

    if (trocouDeDominio) await tirarDaVercel(site.customDomain as string);

    await prisma.companySite.update({
      where: { companyId },
      data: {
        customDomain: dominio,
        customDomainStatus: status,
        customDomainCheckedAt: new Date(),
        customDomainVerification: verificacao
          ? (verificacao as unknown as Prisma.InputJsonValue)
          : Prisma.DbNull,
      },
    });
    await tenantContext.runAsSystem(
      async () =>
        await prisma.subscription.update({ where: { companyId }, data: { domainAddon: true } }),
    );
    invalidateCompanyContext(companyId);

    return this.get(companyId);
  },

  /** Confere de novo o DNS — o botão "já configurei" da dona. */
  async checkDomain(companyId: string) {
    const site = await carregarSite(companyId);
    if (!site.customDomain) throw new BadRequestError('Nenhum domínio cadastrado');

    if (vercel.isEnabled()) {
      const { status, verificacao } = await situacaoNaVercel(site.customDomain).catch((error) => {
        logger.warn({ error, dominio: site.customDomain }, 'Não deu para conferir o domínio');
        return {
          status: site.customDomainStatus ?? CustomDomainStatus.PENDING,
          verificacao: null,
        };
      });
      await prisma.companySite.update({
        where: { companyId },
        data: {
          customDomainStatus: status,
          customDomainCheckedAt: new Date(),
          customDomainVerification: verificacao
            ? (verificacao as unknown as Prisma.InputJsonValue)
            : Prisma.DbNull,
        },
      });
    }

    return this.get(companyId);
  },

  /**
   * Cancela o domínio próprio: sai da cobrança, sai da Vercel e o site volta a
   * responder só no endereço do CliniStudio.
   */
  async removeDomain(companyId: string) {
    const [site, subscription] = await Promise.all([
      carregarSite(companyId),
      carregarAssinatura(companyId),
    ]);

    if (subscription.domainAddon) await atualizarMensalidade(companyId, false);
    if (site.customDomain) await tirarDaVercel(site.customDomain);

    await prisma.companySite.update({
      where: { companyId },
      data: {
        customDomain: null,
        customDomainStatus: null,
        customDomainCheckedAt: null,
        customDomainVerification: Prisma.DbNull,
      },
    });
    await tenantContext.runAsSystem(
      async () =>
        await prisma.subscription.update({ where: { companyId }, data: { domainAddon: false } }),
    );
    invalidateCompanyContext(companyId);

    return this.get(companyId);
  },
};

/**
 * Acha o site pelo endereço por onde a cliente chegou.
 *
 * Fora do ar pelos mesmos motivos do link de agendamento (empresa suspensa ou
 * cancelada) e mais três: módulo desligado, plano sem site ou site ainda não
 * publicado. Em todos, a mesma resposta — quem visita não precisa saber qual.
 */
export async function localizarSite(by: { slug: string } | { dominio: string }) {
  const company = await tenantContext.runAsSystem(async () => {
    if ('slug' in by) {
      return prisma.company.findUnique({
        where: { slug: by.slug },
        select: {
          id: true,
          status: true,
          site: { select: { published: true } },
          modules: { where: { enabled: true, module: 'site' }, select: { module: true } },
        },
      });
    }

    const site = await prisma.companySite.findUnique({
      where: { customDomain: normalizarDominio(by.dominio) },
      select: { companyId: true },
    });
    if (!site) return null;

    // O domínio só responde enquanto o adicional está contratado.
    const company = await prisma.company.findUnique({
      where: { id: site.companyId },
      select: {
        id: true,
        status: true,
        site: { select: { published: true } },
        modules: { where: { enabled: true, module: 'site' }, select: { module: true } },
        subscription: { select: { domainAddon: true } },
      },
    });
    return company?.subscription?.domainAddon ? company : null;
  });

  const noAr =
    company &&
    company.status !== 'SUSPENDED' &&
    company.status !== 'CANCELED' &&
    company.modules.length > 0 &&
    company.site?.published;

  if (!noAr) throw new NotFoundError('Site');
  return company.id;
}
