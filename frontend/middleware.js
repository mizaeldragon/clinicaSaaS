import { rewrite } from '@vercel/functions';

/**
 * Manda para api/site.js as duas entradas do site das empresas:
 *   - /{empresa} no endereço do CliniStudio;
 *   - a raiz de um domínio próprio (studiodalu.com.br).
 *
 * Precisa ser middleware, e não um rewrite do vercel.json: a Vercel entrega o
 * index.html em "/" antes de olhar os rewrites, e a raiz do domínio próprio
 * nunca chegaria à função. O resto do app segue direto, sem passar por aqui.
 */
export const config = {
  // Só caminhos de um nível: /clinica-bella sim; /app/agenda, /assets/x.js não.
  matcher: ['/', '/:slug'],
};

/**
 * Páginas do sistema no primeiro nível do endereço — não são empresas. Mesma
 * lista de frontend/src/routes.tsx; o backend recusa estes nomes como slug
 * (SLUGS_RESERVADOS). Arquivos (/favicon-32.png) saem pelo ponto no nome.
 */
const PAGINAS = new Set([
  'admin',
  'app',
  'cadastro',
  'esqueci-a-senha',
  'login',
  'onboarding',
  'privacidade',
  'redefinir-senha',
  'termos',
  'api',
  'assets',
  'landing',
  'e',
  's',
]);

/** Endereços do próprio CliniStudio: em "/" mostram a landing, não um site. */
function ehDoCliniStudio(host) {
  return (
    host === 'clinistudio.com.br' ||
    host.endsWith('.clinistudio.com.br') ||
    host.endsWith('.vercel.app') ||
    host === 'localhost' ||
    host.endsWith('.localhost')
  );
}

export default function middleware(request) {
  const url = new URL(request.url);
  // Volta de api/site.js quando ela não conseguiu montar a página: segue
  // direto para o app, sem passar pela função de novo.
  if (url.searchParams.has('app')) return undefined;
  const host = url.hostname.toLowerCase();
  const destino = new URL('/api/site', url.origin);

  if (url.pathname === '/') {
    if (ehDoCliniStudio(host)) return undefined;
    destino.searchParams.set('host', host);
    return rewrite(destino);
  }

  // No domínio próprio só existe o site, que o app desenha em qualquer caminho.
  if (!ehDoCliniStudio(host)) return undefined;

  let slug;
  try {
    slug = decodeURIComponent(url.pathname.slice(1)).toLowerCase();
  } catch {
    return undefined; // endereço quebrado: o app mostra "não encontrado"
  }
  if (!slug || slug.includes('.') || PAGINAS.has(slug)) return undefined;

  destino.searchParams.set('slug', slug);
  return rewrite(destino);
}
