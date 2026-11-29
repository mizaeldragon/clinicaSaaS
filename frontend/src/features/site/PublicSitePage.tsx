import { useEffect } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useStorefront } from '@/api/public';
import { usePublicSite, type PublicSite } from '@/api/site';
import { PageLoader } from '@/components/ui/feedback';
import { SiteView } from './SiteView';

const FUNDO_DO_TEMA: Record<PublicSite['site']['theme'], string> = {
  CLASSICO: '#fbf8f3',
  MODERNO: '#ffffff',
  ESCURO: '#121013',
};

function definirMeta(seletor: string, atributo: 'name' | 'property', chave: string, valor: string) {
  let tag = document.head.querySelector<HTMLMetaElement>(seletor);
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(atributo, chave);
    document.head.appendChild(tag);
  }
  tag.content = valor;
}

/**
 * Título e descrição da aba.
 *
 * A prévia do link no WhatsApp e o Google não chegam a rodar este código —
 * para eles quem escreve as tags é a função da Vercel (`api/site.js`). Isto
 * cuida de quem abre no navegador: a aba e o histórico mostram a clínica, não
 * o CliniStudio.
 */
function useCabecalho(data: PublicSite | undefined) {
  useEffect(() => {
    if (!data) return;
    const { company, site } = data;
    const titulo = site.headline ? `${company.name} — ${site.headline}` : company.name;
    const descricao =
      site.subheadline || company.publicDescription || `Agende seu horário no ${company.name}.`;

    const anterior = document.title;
    document.title = titulo;
    definirMeta('meta[name="description"]', 'name', 'description', descricao);

    const fundoAnterior = document.body.style.background;
    document.body.style.background = FUNDO_DO_TEMA[site.theme];

    return () => {
      document.title = anterior;
      document.body.style.background = fundoAnterior;
    };
  }, [data]);
}

function SiteIndisponivel() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#fbf8f3] px-6 text-center text-[#2b2420]">
      <div className="max-w-sm space-y-3">
        <h1 className="font-serif text-3xl">Site indisponível</h1>
        <p className="text-[#6d625a]">
          Este endereço não tem um site publicado no momento. Confira o link ou fale com o
          estabelecimento.
        </p>
      </div>
    </div>
  );
}

function PaginaDoSite({ by }: { by: { slug: string } | { dominio: string } }) {
  const { data, isLoading, error } = usePublicSite(by);
  useCabecalho(data);

  if (isLoading) return <PageLoader label="Carregando..." />;
  if (error || !data) return <SiteIndisponivel />;
  return <SiteView data={data} />;
}

/**
 * Sem site no ar (Starter, ou o site ainda não publicado), o endereço
 * /{empresa} não vira um beco: leva ao agendamento, se ele estiver aberto.
 */
function SemSite({ slug }: { slug: string }) {
  const vitrine = useStorefront(slug);
  if (vitrine.isLoading) return <PageLoader label="Carregando..." />;
  if (vitrine.data) return <Navigate to={`/${slug}/agendar`} replace />;
  return <SiteIndisponivel />;
}

/** /{slug} — o site no endereço do CliniStudio. */
export function PublicSitePage() {
  // Endereço digitado à mão vem com maiúscula às vezes: o slug é sempre minúsculo.
  const slug = (useParams().slug ?? '').toLowerCase();
  const { data, isLoading, error } = usePublicSite({ slug });
  useCabecalho(data);

  if (isLoading) return <PageLoader label="Carregando..." />;
  if (error || !data) return <SemSite slug={slug} />;
  return <SiteView data={data} />;
}

/** O site no domínio próprio da dona: quem diz qual é o próprio endereço. */
export function DomainSitePage() {
  return <PaginaDoSite by={{ dominio: window.location.hostname }} />;
}
