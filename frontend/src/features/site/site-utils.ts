import type { PublicSite, SiteTheme } from '@/api/site';

/** "(11) 99999-4444" → "5511999994444", o formato do wa.me. */
export function numeroWhatsapp(telefone: string | null | undefined): string | null {
  const digitos = (telefone ?? '').replace(/\D/g, '');
  if (digitos.length < 10) return null;
  return digitos.startsWith('55') && digitos.length >= 12 ? digitos : `55${digitos}`;
}

export function linkWhatsapp(telefone: string | null | undefined, texto?: string) {
  const numero = numeroWhatsapp(telefone);
  if (!numero) return null;
  return `https://wa.me/${numero}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`;
}

export function linkInstagram(perfil: string | null) {
  return perfil ? `https://instagram.com/${perfil}` : null;
}

export function linkFacebook(perfil: string | null) {
  return perfil ? `https://facebook.com/${perfil}` : null;
}

export function linkTiktok(perfil: string | null) {
  return perfil ? `https://tiktok.com/@${perfil}` : null;
}

function rgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Luminância relativa (WCAG), de 0 (preto) a 1 (branco). */
function luminancia(hex: string): number {
  const cor = rgb(hex);
  if (!cor) return 0.5;
  const [r, g, b] = cor.map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function misturar(hex: string, com: [number, number, number], quanto: number) {
  const cor = rgb(hex);
  if (!cor) return hex;
  const [r, g, b] = cor.map((c, i) => Math.round(c + (com[i] - c) * quanto));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/**
 * As cores do site a partir da cor da marca.
 *
 * A cor é escolhida pela dona para o painel, não para um fundo escuro nem para
 * texto: um azul-marinho some no tema Escuro, e um amarelo-claro some como
 * letra num fundo creme. Aqui ela é ajustada até ficar legível em cada tema, e
 * o texto dos botões sai preto ou branco conforme o fundo.
 */
export function coresDaMarca(primaria: string, tema: SiteTheme) {
  const base = rgb(primaria) ? primaria : '#7c3aed';
  let destaque = base;

  if (tema === 'ESCURO') {
    // Clareia até ter contraste com o fundo quase preto.
    for (let i = 1; i <= 8 && luminancia(destaque) < 0.22; i++) {
      destaque = misturar(base, [255, 255, 255], i * 0.1);
    }
  } else {
    // Escurece até dar para ler como letra num fundo claro.
    for (let i = 1; i <= 8 && luminancia(destaque) > 0.35; i++) {
      destaque = misturar(base, [0, 0, 0], i * 0.1);
    }
  }

  return {
    marca: destaque,
    sobreMarca: luminancia(destaque) > 0.4 ? '#141214' : '#ffffff',
  };
}

/** Link de agendar, já com o serviço escolhido quando houver. */
export function linkAgendar(site: PublicSite, servicoId?: string) {
  if (!site.bookingUrl) return null;
  return servicoId ? `${site.bookingUrl}?servico=${servicoId}` : site.bookingUrl;
}

/** Quando não há agenda online, o botão de agendar leva ao WhatsApp. */
export function acaoPrincipal(site: PublicSite): { href: string; rotulo: string } | null {
  const agendar = linkAgendar(site);
  if (agendar) return { href: agendar, rotulo: 'Agendar horário' };
  const zap = linkWhatsapp(
    site.company.whatsapp,
    `Olá! Vim pelo site e gostaria de agendar um horário.`,
  );
  if (zap) return { href: zap, rotulo: 'Agendar pelo WhatsApp' };
  return null;
}

export function duracao(minutos: number) {
  if (minutos < 60) return `${minutos} min`;
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
}

/** Os parágrafos de um texto livre: uma linha em branco separa um do outro. */
export function paragrafos(texto: string | null | undefined): string[] {
  return (texto ?? '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export function iniciais(nome: string) {
  return nome
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
}
