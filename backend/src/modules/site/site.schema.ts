import { z } from 'zod';
import { SitePhotoKind, SiteTheme } from '@prisma/client';

/** Texto opcional: vazio vira nulo, para o modelo cair no texto padrão. */
const texto = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use no máximo ${max} caracteres`)
    .nullable()
    .optional()
    .transform((v) => (v ? v : v === undefined ? undefined : null));

/**
 * "@studiodalu", "studiodalu" e "https://instagram.com/studiodalu/" viram
 * "studiodalu". Cada uma cola de um jeito; o site precisa só do nome.
 */
const perfil = z
  .string()
  .trim()
  .max(160)
  .nullable()
  .optional()
  .transform((v) => {
    if (v === undefined) return undefined;
    if (!v) return null;
    const semEndereco = v.replace(/^https?:\/\/(www\.)?[^/]+\//i, '').split(/[/?#]/)[0];
    const nome = semEndereco.replace(/^@/, '').trim();
    return nome || null;
  });

const imagem = z.string().url('Imagem inválida').max(500).nullable().optional();

export const updateSiteSchema = z.object({
  published: z.boolean().optional(),
  theme: z.nativeEnum(SiteTheme).optional(),

  headline: texto(90),
  subheadline: texto(220),
  heroImageUrl: imagem,

  aboutTitle: texto(90),
  aboutText: texto(1500),
  aboutImageUrl: imagem,

  instagram: perfil,
  facebook: perfil,
  tiktok: perfil,

  showServices: z.boolean().optional(),
  showPrices: z.boolean().optional(),
  showTeam: z.boolean().optional(),
  showGallery: z.boolean().optional(),
  showBeforeAfter: z.boolean().optional(),
  showTestimonials: z.boolean().optional(),
  showLocation: z.boolean().optional(),
});

export type UpdateSiteDTO = z.infer<typeof updateSiteSchema>;

export const createPhotoSchema = z
  .object({
    kind: z.nativeEnum(SitePhotoKind),
    url: z.string().url('Imagem inválida').max(500),
    beforeUrl: z.string().url('Imagem inválida').max(500).nullable().optional(),
    caption: texto(120),
  })
  .refine((p) => p.kind !== 'BEFORE_AFTER' || Boolean(p.beforeUrl), {
    message: 'Envie a foto do antes',
    path: ['beforeUrl'],
  });

export type CreatePhotoDTO = z.infer<typeof createPhotoSchema>;

export const updatePhotoSchema = z.object({ caption: texto(120) });

export const reorderSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(60),
});

export const testimonialSchema = z.object({
  authorName: z.string().trim().min(2, 'Escreva o nome da cliente').max(80),
  text: z.string().trim().min(5, 'Escreva o depoimento').max(500),
  rating: z.number().int().min(1).max(5).default(5),
});

export const updateTestimonialSchema = testimonialSchema.partial();

export const idParamSchema = z.object({ id: z.string().uuid() });

export const domainSchema = z.object({
  domain: z.string().trim().min(4, 'Digite o domínio').max(253),
});
