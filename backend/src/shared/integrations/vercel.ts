import { env } from '../../config/env';
import { AppError } from '../errors/AppError';
import { logger } from '../utils/logger';

/**
 * Domínios próprios na Vercel, onde o painel e os sites estão hospedados.
 *
 * Cada domínio que uma dona cadastra precisa entrar no projeto da Vercel para
 * o certificado sair e o endereço abrir o nosso front. Sem token configurado,
 * nada aqui é chamado: o domínio fica pendente até ser adicionado à mão.
 */

const API = 'https://api.vercel.com';
const TIMEOUT_MS = 10_000;

/** Registro de DNS que a Vercel pede para provar que o domínio é de quem cadastrou. */
export interface VercelVerification {
  type: string;
  domain: string;
  value: string;
  reason?: string;
}

export interface VercelProjectDomain {
  name: string;
  apexName: string;
  verified: boolean;
  verification?: VercelVerification[];
}

export interface VercelDomainConfig {
  /** true enquanto o DNS não aponta para a Vercel. */
  misconfigured: boolean;
}

interface VercelErrorBody {
  error?: { code?: string; message?: string };
}

export class VercelError extends AppError {
  constructor(
    message: string,
    public readonly vercelCode: string | undefined,
    status: number,
  ) {
    super(message, status, 'DOMAIN_REJECTED');
  }
}

function comTime(path: string) {
  if (!env.VERCEL_TEAM_ID) return path;
  return `${path}${path.includes('?') ? '&' : '?'}teamId=${encodeURIComponent(env.VERCEL_TEAM_ID)}`;
}

async function call<T>(
  method: 'GET' | 'POST' | 'DELETE',
  path: string,
  body?: unknown,
): Promise<T> {
  if (!env.vercelEnabled) {
    throw new AppError('Integração com a Vercel não configurada.', 503, 'VERCEL_NOT_CONFIGURED');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(`${API}${comTime(path)}`, {
      method,
      headers: {
        Authorization: `Bearer ${env.VERCEL_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (error) {
    logger.error({ error, path }, 'Vercel fora do ar');
    throw new AppError(
      'Não consegui falar com a hospedagem agora. Tente de novo em instantes.',
      502,
      'VERCEL_UNAVAILABLE',
    );
  } finally {
    clearTimeout(timer);
  }

  const text = await response.text();
  const payload = text ? (JSON.parse(text) as unknown) : {};

  if (!response.ok) {
    const erro = (payload as VercelErrorBody).error;
    logger.warn({ status: response.status, path, erro }, 'Vercel recusou a chamada');
    throw new VercelError(
      erro?.message || 'A hospedagem recusou o domínio.',
      erro?.code,
      response.status >= 500 ? 502 : 400,
    );
  }

  return payload as T;
}

const projeto = () => encodeURIComponent(env.VERCEL_PROJECT_ID ?? '');

export const vercel = {
  isEnabled(): boolean {
    return env.vercelEnabled;
  },

  /**
   * Coloca o domínio no projeto. Já estando lá, devolve o que existe em vez de
   * falhar — cadastrar de novo o mesmo domínio é o "tentar de novo" da dona.
   */
  async addDomain(name: string, redirectTo?: string): Promise<VercelProjectDomain> {
    try {
      return await call<VercelProjectDomain>('POST', `/v10/projects/${projeto()}/domains`, {
        name,
        ...(redirectTo ? { redirect: redirectTo, redirectStatusCode: 308 } : {}),
      });
    } catch (error) {
      if (error instanceof VercelError && error.vercelCode === 'domain_already_in_use') {
        const existente = await this.getDomain(name).catch(() => null);
        if (existente) return existente;
      }
      throw error;
    }
  },

  getDomain(name: string) {
    return call<VercelProjectDomain>(
      'GET',
      `/v9/projects/${projeto()}/domains/${encodeURIComponent(name)}`,
    );
  },

  /** Pede à Vercel para conferir de novo o registro de verificação. */
  verifyDomain(name: string) {
    return call<VercelProjectDomain>(
      'POST',
      `/v9/projects/${projeto()}/domains/${encodeURIComponent(name)}/verify`,
    );
  },

  /** Se o DNS já aponta para a Vercel. */
  getConfig(name: string) {
    return call<VercelDomainConfig>('GET', `/v6/domains/${encodeURIComponent(name)}/config`);
  },

  async removeDomain(name: string) {
    try {
      await call<unknown>(
        'DELETE',
        `/v9/projects/${projeto()}/domains/${encodeURIComponent(name)}`,
      );
    } catch (error) {
      // Já não estava lá: o objetivo era exatamente esse.
      if (error instanceof VercelError && error.vercelCode === 'not_found') return;
      throw error;
    }
  },
};
