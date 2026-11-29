import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { validate } from '../../shared/middlewares/validate';
import { requireModule } from '../../shared/middlewares/moduleGuard';
import { PERMISSIONS, requirePermission } from '../../shared/middlewares/rbac';
import { tenantContext } from '../../shared/database/tenantContext';
import { asyncHandler, serialize } from '../../shared/utils/http';
import {
  createPhotoSchema,
  domainSchema,
  idParamSchema,
  reorderSchema,
  testimonialSchema,
  updatePhotoSchema,
  updateSiteSchema,
  updateTestimonialSchema,
} from './site.schema';
import { localizarSite, montarSite, siteService } from './site.service';

/* ================================================================ painel */

/**
 * O editor do site. Quem mexe é quem cuida das configurações da empresa — o
 * site fala em nome dela para qualquer pessoa na internet.
 */
export const siteRoutes = Router();

siteRoutes.use(requireModule('site'), requirePermission(PERMISSIONS.settingsManage));

siteRoutes.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json(serialize(await siteService.get(req.companyId as string)));
  }),
);

siteRoutes.get(
  '/preview',
  asyncHandler(async (req, res) => {
    res.json(serialize(await siteService.preview(req.companyId as string)));
  }),
);

siteRoutes.patch(
  '/',
  validate({ body: updateSiteSchema }),
  asyncHandler(async (req, res) => {
    res.json(serialize(await siteService.update(req.companyId as string, req.body)));
  }),
);

siteRoutes.post(
  '/photos',
  validate({ body: createPhotoSchema }),
  asyncHandler(async (req, res) => {
    res.status(201).json(serialize(await siteService.addPhoto(req.companyId as string, req.body)));
  }),
);

// Antes de /photos/:id, para "order" não ser lido como id.
siteRoutes.put(
  '/photos/order',
  validate({ body: reorderSchema }),
  asyncHandler(async (req, res) => {
    await siteService.reorderPhotos(req.body.ids);
    res.status(204).send();
  }),
);

siteRoutes.patch(
  '/photos/:id',
  validate({ params: idParamSchema, body: updatePhotoSchema }),
  asyncHandler(async (req, res) => {
    res.json(serialize(await siteService.updatePhoto(req.params.id, req.body.caption)));
  }),
);

siteRoutes.delete(
  '/photos/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    await siteService.removePhoto(req.companyId as string, req.params.id);
    res.status(204).send();
  }),
);

siteRoutes.post(
  '/testimonials',
  validate({ body: testimonialSchema }),
  asyncHandler(async (req, res) => {
    res
      .status(201)
      .json(serialize(await siteService.addTestimonial(req.companyId as string, req.body)));
  }),
);

siteRoutes.put(
  '/testimonials/order',
  validate({ body: reorderSchema }),
  asyncHandler(async (req, res) => {
    await siteService.reorderTestimonials(req.body.ids);
    res.status(204).send();
  }),
);

siteRoutes.patch(
  '/testimonials/:id',
  validate({ params: idParamSchema, body: updateTestimonialSchema }),
  asyncHandler(async (req, res) => {
    res.json(serialize(await siteService.updateTestimonial(req.params.id, req.body)));
  }),
);

siteRoutes.delete(
  '/testimonials/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    await siteService.removeTestimonial(req.params.id);
    res.status(204).send();
  }),
);

/* ------------------------------------------------------ domínio próprio */

/** Mexe na cobrança e na hospedagem: poucas tentativas bastam. */
const domainLimiter = rateLimit({
  windowMs: 10 * 60_000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: { code: 'RATE_LIMITED', message: 'Muitas tentativas. Aguarde alguns minutos.' },
  },
});

siteRoutes.put(
  '/domain',
  domainLimiter,
  validate({ body: domainSchema }),
  asyncHandler(async (req, res) => {
    res.json(serialize(await siteService.setDomain(req.companyId as string, req.body.domain)));
  }),
);

siteRoutes.post(
  '/domain/check',
  domainLimiter,
  asyncHandler(async (req, res) => {
    res.json(serialize(await siteService.checkDomain(req.companyId as string)));
  }),
);

siteRoutes.delete(
  '/domain',
  domainLimiter,
  asyncHandler(async (req, res) => {
    res.json(serialize(await siteService.removeDomain(req.companyId as string)));
  }),
);

/* ================================================================ público */

/**
 * O site aberto ao público, por dois caminhos: o endereço /{slug} do
 * CliniStudio e o domínio próprio da dona. Só leitura.
 */
export const publicSiteRoutes = Router();

publicSiteRoutes.use(
  rateLimit({
    windowMs: 60_000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: { code: 'RATE_LIMITED', message: 'Muitas requisições. Aguarde um instante.' },
    },
  }),
);

async function responderSite(companyId: string) {
  return tenantContext.run({ companyId, userId: null, bypassTenant: false }, async () =>
    serialize(await montarSite(companyId)),
  );
}

publicSiteRoutes.get(
  '/s/:slug',
  asyncHandler(async (req, res) => {
    const companyId = await localizarSite({ slug: String(req.params.slug).slice(0, 120) });
    // Sem cache no navegador: a dona que acabou de salvar abre o site e precisa
    // ver a mudança. Quem segura as visitas repetidas do Google e do WhatsApp é
    // o cache da Vercel na página (api/site.js), não esta resposta.
    res.set('Cache-Control', 'no-store');
    res.json(await responderSite(companyId));
  }),
);

publicSiteRoutes.get(
  '/d/:host',
  asyncHandler(async (req, res) => {
    const companyId = await localizarSite({ dominio: String(req.params.host).slice(0, 253) });
    res.set('Cache-Control', 'no-store');
    res.json(await responderSite(companyId));
  }),
);
