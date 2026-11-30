import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { handleError } from './queries';
import type { Storefront } from './public';

export type SiteTheme = 'CLASSICO' | 'MODERNO' | 'ESCURO';
export type DomainStatus = 'PENDING' | 'ACTIVE' | 'ERROR';

/** O que a dona escreve e escolhe no editor. */
export interface SiteConfig {
  published: boolean;
  theme: SiteTheme;
  headline: string | null;
  subheadline: string | null;
  heroImageUrl: string | null;
  aboutTitle: string | null;
  aboutText: string | null;
  aboutImageUrl: string | null;
  instagram: string | null;
  facebook: string | null;
  tiktok: string | null;
  showServices: boolean;
  showPrices: boolean;
  showTeam: boolean;
  showGallery: boolean;
  showBeforeAfter: boolean;
  showTestimonials: boolean;
  showLocation: boolean;
  customDomain: string | null;
  customDomainStatus: DomainStatus | null;
}

export interface SitePhoto {
  id: string;
  kind: 'GALLERY' | 'BEFORE_AFTER';
  url: string;
  beforeUrl: string | null;
  caption: string | null;
  sortOrder: number;
}

export interface SiteTestimonial {
  id: string;
  authorName: string;
  text: string;
  rating: number;
  sortOrder: number;
}

/** O site pronto para mostrar: o que a dona escreveu mais o que vem do sistema. */
export interface PublicSite {
  company: Storefront['company'] & { email: string | null };
  site: SiteConfig;
  businessHours: Storefront['businessHours'];
  categories: Storefront['categories'];
  services: Storefront['services'];
  professionals: (Storefront['professionals'][number] & { bookingUrl: string | null })[];
  gallery: SitePhoto[];
  beforeAfter: SitePhoto[];
  testimonials: SiteTestimonial[];
  /** Nulo quando o agendamento online está desligado: o botão vira WhatsApp. */
  bookingUrl: string | null;
  siteUrl: string;
}

export interface DnsRecord {
  tipo: string;
  nome: string;
  valor: string;
}

export interface SiteEditorData {
  site: SiteConfig;
  gallery: SitePhoto[];
  beforeAfter: SitePhoto[];
  testimonials: SiteTestimonial[];
  limites: { GALLERY: number; BEFORE_AFTER: number; depoimentos: number };
  publicBookingEnabled: boolean;
  siteUrl: string;
  enderecoPadrao: string;
  dominio: {
    preco: number;
    /** Falso enquanto a contratação do domínio está fechada ("em breve"). */
    disponivel: boolean;
    contratado: boolean;
    automatico: boolean;
    nome: string | null;
    status: DomainStatus | null;
    conferidoEm: string | null;
    verificacao: { type: string; domain: string; value: string }[] | null;
    dns: DnsRecord[];
  };
}

/* ---------------------------------------------------------------- público */

export function usePublicSite(by: { slug: string } | { dominio: string }) {
  const path = 'slug' in by ? `/public-site/s/${by.slug}` : `/public-site/d/${by.dominio}`;
  return useQuery<PublicSite>({
    queryKey: ['public-site', path],
    queryFn: () => api.public.get<PublicSite>(path),
    retry: false,
    staleTime: 60_000,
  });
}

/* ------------------------------------------------------------------ painel */

const KEY = ['site-editor'] as const;
const PREVIEW_KEY = ['site-preview'] as const;

export function useSiteEditor() {
  return useQuery<SiteEditorData>({ queryKey: KEY, queryFn: () => api.get('/site') });
}

/** O site montado com os dados do sistema, para a prévia do editor. */
export function useSitePreview() {
  return useQuery<PublicSite>({ queryKey: PREVIEW_KEY, queryFn: () => api.get('/site/preview') });
}

export function useSiteMutations() {
  const qc = useQueryClient();
  const atualizar = () => {
    void qc.invalidateQueries({ queryKey: KEY });
    void qc.invalidateQueries({ queryKey: PREVIEW_KEY });
  };

  return {
    save: useMutation({
      mutationFn: (body: Partial<SiteConfig>) => api.patch<SiteConfig>('/site', body),
      onSuccess: atualizar,
      onError: handleError,
    }),
    addPhoto: useMutation({
      mutationFn: (body: {
        kind: SitePhoto['kind'];
        url: string;
        beforeUrl?: string | null;
        caption?: string | null;
      }) => api.post<SitePhoto>('/site/photos', body),
      onSuccess: atualizar,
      onError: handleError,
    }),
    updatePhoto: useMutation({
      mutationFn: ({ id, caption }: { id: string; caption: string | null }) =>
        api.patch(`/site/photos/${id}`, { caption }),
      onSuccess: atualizar,
      onError: handleError,
    }),
    removePhoto: useMutation({
      mutationFn: (id: string) => api.delete(`/site/photos/${id}`),
      onSuccess: () => {
        toast.success('Foto removida');
        atualizar();
      },
      onError: handleError,
    }),
    reorderPhotos: useMutation({
      mutationFn: (ids: string[]) => api.put('/site/photos/order', { ids }),
      onSuccess: atualizar,
      onError: handleError,
    }),
    addTestimonial: useMutation({
      mutationFn: (body: { authorName: string; text: string; rating: number }) =>
        api.post<SiteTestimonial>('/site/testimonials', body),
      onSuccess: () => {
        toast.success('Depoimento adicionado');
        atualizar();
      },
      onError: handleError,
    }),
    updateTestimonial: useMutation({
      mutationFn: ({
        id,
        ...body
      }: {
        id: string;
        authorName?: string;
        text?: string;
        rating?: number;
      }) => api.patch(`/site/testimonials/${id}`, body),
      onSuccess: () => {
        toast.success('Depoimento atualizado');
        atualizar();
      },
      onError: handleError,
    }),
    removeTestimonial: useMutation({
      mutationFn: (id: string) => api.delete(`/site/testimonials/${id}`),
      onSuccess: () => {
        toast.success('Depoimento removido');
        atualizar();
      },
      onError: handleError,
    }),
    reorderTestimonials: useMutation({
      mutationFn: (ids: string[]) => api.put('/site/testimonials/order', { ids }),
      onSuccess: atualizar,
      onError: handleError,
    }),
    setDomain: useMutation({
      mutationFn: (domain: string) => api.put<SiteEditorData>('/site/domain', { domain }),
      onSuccess: (data) => {
        qc.setQueryData(KEY, data);
        void qc.invalidateQueries({ queryKey: PREVIEW_KEY });
        toast.success('Domínio cadastrado');
      },
      onError: handleError,
    }),
    checkDomain: useMutation({
      mutationFn: () => api.post<SiteEditorData>('/site/domain/check'),
      onSuccess: (data) => {
        qc.setQueryData(KEY, data);
        if (data.dominio.status === 'ACTIVE') toast.success('Domínio no ar');
        else toast.info('O domínio ainda não está apontando. Confira os registros abaixo.');
      },
      onError: handleError,
    }),
    removeDomain: useMutation({
      mutationFn: () => api.delete<SiteEditorData>('/site/domain'),
      onSuccess: (data) => {
        qc.setQueryData(KEY, data);
        void qc.invalidateQueries({ queryKey: PREVIEW_KEY });
        toast.success('Domínio próprio cancelado');
      },
      onError: handleError,
    }),
  };
}
