/**
 * Monta o HTML do site de uma empresa a partir do index.html do app.
 *
 * O site é desenhado no navegador (React), mas quem lê a página para montar a
 * prévia do link — WhatsApp, Instagram, Google — não roda JavaScript: lê só o
 * HTML que chega. Por isso o título, a descrição, a imagem e os dados do
 * negócio vão escritos aqui, no servidor, antes de a página sair.
 *
 * Sem dependências e sem nada da Vercel, para poder ser testado com `node`.
 */

const DIAS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function escapar(texto) {
  return String(texto ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function cortar(texto, max) {
  const limpo = String(texto ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  return limpo.length > max ? `${limpo.slice(0, max - 1).trimEnd()}…` : limpo;
}

/** Só endereços http(s) absolutos viram meta tag: o resto é ignorado. */
function urlAbsoluta(url) {
  try {
    const u = new URL(String(url));
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}

function tipoDaImagem(url) {
  const ext = /\.(webp|png|jpe?g|gif)(?:$|\?)/i.exec(url)?.[1]?.toLowerCase();
  if (!ext) return null;
  return ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
}

/** Dados estruturados para o Google entender que é um negócio local. */
function dadosDoNegocio(dados, url, imagem) {
  const { company, businessHours } = dados;
  const negocio = {
    '@context': 'https://schema.org',
    '@type': 'BeautySalon',
    name: company.name,
    url,
  };
  if (imagem) negocio.image = imagem;
  const logo = urlAbsoluta(company.logoUrl);
  if (logo) negocio.logo = logo;
  if (company.phone || company.whatsapp) negocio.telephone = company.phone || company.whatsapp;
  if (company.email) negocio.email = company.email;
  if (company.addressCity) {
    negocio.address = {
      '@type': 'PostalAddress',
      streetAddress: [company.addressStreet, company.addressNumber].filter(Boolean).join(', '),
      addressLocality: company.addressCity,
      addressRegion: company.addressState || undefined,
      postalCode: company.addressZip || undefined,
      addressCountry: 'BR',
    };
  }
  const horarios = (businessHours ?? [])
    .filter((h) => !h.isClosed && DIAS[h.weekday])
    .map((h) => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: DIAS[h.weekday],
      opens: h.opensAt,
      closes: h.closesAt,
    }));
  if (horarios.length) negocio.openingHoursSpecification = horarios;
  // Sem nota média dos depoimentos: o Google não aceita avaliações publicadas
  // pelo próprio negócio e pode punir a página por isso.
  // "</" dentro do JSON fecharia a tag <script> antes da hora.
  return JSON.stringify(negocio).replace(/</g, '\\u003c');
}

/**
 * Troca as tags do CliniStudio pelas da empresa.
 *
 * @param {string} html   o index.html do app
 * @param {object} dados  a resposta de /public-site
 */
export function montarPagina(html, dados) {
  const { company, site } = dados;
  const url = urlAbsoluta(dados.siteUrl);
  const titulo = cortar(site.headline ? `${company.name} — ${site.headline}` : company.name, 70);
  const descricao = cortar(
    site.subheadline ||
      company.publicDescription ||
      `Conheça ${company.name} e agende seu horário online.`,
    160,
  );
  const imagem =
    urlAbsoluta(site.heroImageUrl) ||
    urlAbsoluta(company.publicCoverUrl) ||
    urlAbsoluta(company.logoUrl);
  const icone = urlAbsoluta(company.logoUrl);
  const tipo = imagem ? tipoDaImagem(imagem) : null;

  const tags = [
    `<title>${escapar(titulo)}</title>`,
    `<meta name="description" content="${escapar(descricao)}" />`,
    url ? `<link rel="canonical" href="${escapar(url)}" />` : '',
    `<meta property="og:type" content="website" />`,
    `<meta property="og:locale" content="pt_BR" />`,
    `<meta property="og:site_name" content="${escapar(company.name)}" />`,
    `<meta property="og:title" content="${escapar(titulo)}" />`,
    `<meta property="og:description" content="${escapar(descricao)}" />`,
    url ? `<meta property="og:url" content="${escapar(url)}" />` : '',
    imagem ? `<meta property="og:image" content="${escapar(imagem)}" />` : '',
    imagem && imagem.startsWith('https:')
      ? `<meta property="og:image:secure_url" content="${escapar(imagem)}" />`
      : '',
    tipo ? `<meta property="og:image:type" content="${tipo}" />` : '',
    imagem ? `<meta property="og:image:alt" content="${escapar(company.name)}" />` : '',
    `<meta name="twitter:card" content="${imagem ? 'summary_large_image' : 'summary'}" />`,
    `<meta name="twitter:title" content="${escapar(titulo)}" />`,
    `<meta name="twitter:description" content="${escapar(descricao)}" />`,
    imagem ? `<meta name="twitter:image" content="${escapar(imagem)}" />` : '',
    icone ? `<link rel="icon" href="${escapar(icone)}" />` : '',
    icone ? `<link rel="apple-touch-icon" href="${escapar(icone)}" />` : '',
    url ? `<script type="application/ld+json">${dadosDoNegocio(dados, url, imagem)}</script>` : '',
  ].filter(Boolean);

  let saida = html
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\s[^>]*?name="(?:description|twitter:[^"]*)"[^>]*>/gi, '')
    .replace(/<meta\s[^>]*?property="og:[^"]*"[^>]*>/gi, '');
  // O ícone e o manifesto do CliniStudio só saem quando a empresa tem logo.
  if (icone) {
    saida = saida
      .replace(/<link\s[^>]*?rel="(?:icon|apple-touch-icon|manifest)"[^>]*>/gi, '')
      .replace(/<meta\s[^>]*?name="theme-color"[^>]*>/gi, '');
  }
  return saida.replace(/<\/head>/i, `    ${tags.join('\n    ')}\n  </head>`);
}
