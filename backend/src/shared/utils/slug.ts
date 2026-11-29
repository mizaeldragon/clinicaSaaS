export function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

/**
 * Nomes que nenhuma empresa pode ter como slug.
 *
 * O endereço público da empresa é clinistudio.com.br/{slug}, no mesmo nível
 * das páginas do sistema: uma empresa chamada "Login" tomaria o lugar da tela
 * de entrar. Entram as rotas de hoje (frontend/src/routes.tsx), os prefixos
 * antigos /e e /s, e nomes que o produto provavelmente vai querer usar.
 */
export const SLUGS_RESERVADOS: ReadonlySet<string> = new Set([
  'admin', 'agendar', 'agendamento', 'ajuda', 'api', 'app', 'assets', 'blog', 'cadastro',
  'clinistudio', 'contato', 'e', 'empresa', 'entrar', 'esqueci-a-senha', 'landing', 'login',
  'onboarding', 'painel', 'planos', 'precos', 'privacidade', 'public', 'redefinir-senha', 's',
  'site', 'sobre', 'socket-io', 'static', 'suporte', 'termos', 'uploads', 'www',
]);

/**
 * Gera um slug único usando um verificador assíncrono de existência.
 * Com `reservados`, esses nomes contam como já usados.
 */
export async function uniqueSlug(
  base: string,
  exists: (slug: string) => Promise<boolean>,
  reservados: ReadonlySet<string> = new Set(),
): Promise<string> {
  const root = slugify(base) || 'empresa';
  let candidate = root;
  let counter = 1;
  // Limite defensivo para não entrar em laço infinito.
  while (reservados.has(candidate) || (await exists(candidate))) {
    counter += 1;
    candidate = `${root}-${counter}`;
    if (counter > 500) {
      candidate = `${root}-${Date.now().toString(36)}`;
      break;
    }
  }
  return candidate;
}
