import { montarPagina } from './_pagina.js';

/**
 * A página do site de uma empresa, com as tags de prévia já preenchidas.
 *
 * Chega aqui pelo middleware.js: /{slug} no endereço do CliniStudio ou a
 * raiz de um domínio próprio. A resposta fica 60 s no cache da Vercel, então
 * a API no Railway só é consultada uma vez por minuto por site, por mais que o
 * link circule no WhatsApp.
 *
 * Variável na Vercel: SITE_API_URL (ou a VITE_API_URL que o app já usa),
 * algo como https://api.clinistudio.com.br/api/v1.
 */

const CACHE_OK = 'public, max-age=0, s-maxage=60, stale-while-revalidate=300';
const CACHE_ERRO = 'public, max-age=0, s-maxage=15';

function baseDaApi() {
  const base = process.env.SITE_API_URL || process.env.VITE_API_URL || '';
  return base.replace(/\/+$/, '');
}

async function buscar(url, tipo) {
  const controle = new AbortController();
  const prazo = setTimeout(() => controle.abort(), 8000);
  try {
    return await fetch(url, { signal: controle.signal, headers: { accept: tipo } });
  } finally {
    clearTimeout(prazo);
  }
}

function responder(html, status, cache) {
  return new Response(html, {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': cache },
  });
}

export async function GET(request) {
  const pedido = new URL(request.url);
  const slug = pedido.searchParams.get('slug');
  const host = pedido.searchParams.get('host');

  // Sem a página base não há o que preencher. Em vez de um erro na cara da
  // cliente, devolve para o mesmo endereço com ?app=1: o middleware deixa esse
  // passar direto, e o site abre normal no navegador, só sem a prévia do link.
  let html;
  try {
    const paginaDoApp = await buscar(new URL('/index.html', pedido.origin), 'text/html');
    if (!paginaDoApp.ok) throw new Error(`index.html respondeu ${paginaDoApp.status}`);
    html = await paginaDoApp.text();
  } catch {
    const volta = slug ? `/${encodeURIComponent(slug)}?app=1` : '/?app=1';
    return new Response(null, {
      status: 307,
      headers: { location: volta, 'cache-control': 'no-store' },
    });
  }

  const api = baseDaApi();
  const caminho = slug
    ? `/public-site/s/${encodeURIComponent(slug)}`
    : host
      ? `/public-site/d/${encodeURIComponent(host)}`
      : null;
  if (!api || !caminho) return responder(html, 200, CACHE_ERRO);

  try {
    const resposta = await buscar(`${api}${caminho}`, 'application/json');
    if (resposta.status === 404) {
      // Sem site no ar, /{empresa} leva ao agendamento, se ele estiver aberto
      // (o app faz o mesmo no navegador; aqui o Google já recebe o desvio).
      if (slug) {
        const vitrine = await buscar(
          `${api}/public/${encodeURIComponent(slug)}`,
          'application/json',
        );
        if (vitrine.ok) {
          return new Response(null, {
            status: 302,
            headers: {
              location: `/${encodeURIComponent(slug)}/agendar`,
              'cache-control': CACHE_ERRO,
            },
          });
        }
      }
      // Não existe ou saiu do ar: o app mostra o aviso, e o Google recebe 404
      // para tirar a página da busca.
      return responder(html, 404, CACHE_ERRO);
    }
    if (!resposta.ok) return responder(html, 200, CACHE_ERRO);
    return responder(montarPagina(html, await resposta.json()), 200, CACHE_OK);
  } catch {
    // API fora do ar ou lenta: a página sai igual, sem as tags da empresa, e o
    // app no navegador tenta de novo sozinho.
    return responder(html, 200, CACHE_ERRO);
  }
}
