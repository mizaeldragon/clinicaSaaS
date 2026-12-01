import 'dotenv/config';
import { z } from 'zod';

/**
 * Fuso do sistema, fixado antes de qualquer data ser calculada.
 *
 * A agenda trabalha com horário de parede — "das 09:00 às 19:00", "turno da
 * manhã 08:00–12:00" — e todo o motor de conflitos compara minutos do dia. Num
 * servidor em UTC (o padrão em produção) esses horários sairiam três horas
 * deslocados. Como este módulo é importado antes de tudo, basta definir aqui.
 */
const TIMEZONE = process.env.TIMEZONE ?? 'America/Sao_Paulo';
process.env.TZ = TIMEZONE;

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(3333),
  API_PREFIX: z.string().default('/api/v1'),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL é obrigatória'),

  JWT_SECRET: z.string().min(16, 'JWT_SECRET precisa ter ao menos 16 caracteres'),
  JWT_EXPIRES_IN: z.string().default('15m'),
  REFRESH_TOKEN_SECRET: z
    .string()
    .min(16, 'REFRESH_TOKEN_SECRET precisa ter ao menos 16 caracteres'),
  REFRESH_TOKEN_EXPIRES_DAYS: z.coerce.number().default(30),

  REDIS_URL: z.string().default('redis://localhost:6379'),
  REDIS_ENABLED: z
    .string()
    .default('true')
    .transform((v) => v !== 'false'),

  CORS_ORIGINS: z.string().default('http://localhost:5173'),

  RATE_LIMIT_WINDOW_MS: z.coerce.number().default(60_000),
  /**
   * Teto por IP. Um salão inteiro sai por uma conexão só, e cada tela do painel
   * dispara várias chamadas — 300/min estourava com cinco pessoas trabalhando.
   * O limite que protege de força bruta é o do login, logo abaixo.
   */
  RATE_LIMIT_MAX: z.coerce.number().default(1000),
  LOGIN_RATE_LIMIT_MAX: z.coerce.number().default(10),
  /** Marcar, remarcar e cancelar pela página pública, por IP a cada 10 min. */
  PUBLIC_WRITE_RATE_LIMIT_MAX: z.coerce.number().default(30),

  LOG_LEVEL: z.string().default('info'),

  DEFAULT_TRIAL_DAYS: z.coerce.number().default(5),

  TIMEZONE: z.string().default('America/Sao_Paulo'),

  /** Base pública da API — usada para montar o endereço das imagens enviadas. */
  PUBLIC_URL: z.string().default('http://localhost:3333'),

  /** Base do painel. Entra nos e-mails: link de redefinir senha, de pagar. */
  APP_URL: z.string().default('http://localhost:5173'),

  /*
   * A conta do dono do SaaS, criada uma vez por `npm run seed:admin`.
   *
   * Existe porque num banco novo não há como criá-la: o super admin não tem
   * empresa, e a tela de cadastro só cria empresa. Sem ele não há painel do
   * SaaS — nem métricas, nem MRR, nem gestão de planos.
   *
   * São variáveis de partida, não de funcionamento: nada no sistema as lê
   * depois que a conta existe. Apague as duas do Railway assim que o seed
   * rodar — senha guardada em variável é senha que qualquer pessoa com acesso
   * ao projeto lê, e essa é a conta mais poderosa que existe aqui.
   */
  SUPERADMIN_EMAIL: z.string().email().toLowerCase().trim().optional(),
  SUPERADMIN_PASSWORD: z.string().min(8).max(72).optional(),
  SUPERADMIN_NAME: z.string().min(2).max(120).default('Super Admin'),

  /**
   * Chave da cifra dos segredos do segundo fator. Sem ela derivamos do
   * REFRESH_TOKEN_SECRET, e aí trocar aquele inutiliza os 2FA de todo mundo —
   * por isso em produção vale definir a própria.
   */
  ENCRYPTION_KEY: z.string().min(32).optional(),

  // -------------------------------------------------------------- cobrança
  /**
   * Asaas. Sem chave, a cobrança fica desligada: o painel diz que o pagamento
   * não está configurado em vez de estourar, e o trial nunca bloqueia ninguém.
   */
  ASAAS_API_KEY: z.string().optional(),
  ASAAS_ENV: z.enum(['sandbox', 'production']).default('sandbox'),
  /**
   * Segredo combinado com o Asaas no cadastro do webhook. Ele o devolve no
   * header `asaas-access-token`; sem conferir isso, qualquer um poderia
   * postar "pagamento confirmado" no nosso endpoint.
   */
  ASAAS_WEBHOOK_TOKEN: z.string().optional(),
  /**
   * Dias de tolerância depois do vencimento antes de trancar o painel. O boleto
   * compensa em dias úteis; trancar no dia seguinte puniria quem já pagou.
   */
  BILLING_GRACE_DAYS: z.coerce.number().default(2),

  // ------------------------------------------------------- site do espaço
  /**
   * Libera a contratação do domínio próprio. Desligado, o editor mostra o
   * cartão como "em breve" e a API recusa contratar — ninguém passa a pagar o
   * adicional antes de ele funcionar. Cancelar e conferir seguem liberados.
   */
  SITE_DOMAIN_ENABLED: z
    .string()
    .default('false')
    .transform((v) => v === 'true'),
  /** Quanto o domínio próprio soma à mensalidade, em reais. */
  SITE_DOMAIN_PRICE: z.coerce.number().min(0).default(19.9),
  /**
   * Vercel, onde o painel está hospedado. Com o token, o domínio próprio que a
   * dona cadastra entra sozinho no projeto; sem ele, fica pendente até alguém
   * adicionar à mão em Settings → Domains.
   */
  VERCEL_TOKEN: z.string().optional(),
  VERCEL_PROJECT_ID: z.string().optional(),
  VERCEL_TEAM_ID: z.string().optional(),

  // ------------------------------------------------------------------ e-mail
  /**
   * Envio pela API do Resend, por HTTPS. É o caminho em produção: o Railway
   * bloqueia SMTP nos planos Free, Trial e Hobby, e lá a conexão SMTP só
   * espera até desistir. Com a chave definida, o SMTP abaixo é ignorado.
   */
  RESEND_API_KEY: z.string().optional(),
  /** Sem RESEND_API_KEY e sem SMTP_HOST o e-mail vira log — desenvolvimento não precisa de caixa. */
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_SECURE: z
    .string()
    .default('false')
    .transform((v) => v === 'true'),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  MAIL_FROM: z.string().default('CliniStudio <nao-responda@clinistudio.com.br>'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
  // eslint-disable-next-line no-console
  console.error(`\n❌ Variáveis de ambiente inválidas:\n${issues}\n`);
  process.exit(1);
}

export const env = {
  ...parsed.data,
  corsOrigins: parsed.data.CORS_ORIGINS.split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  isProduction: parsed.data.NODE_ENV === 'production',
  isDevelopment: parsed.data.NODE_ENV === 'development',
  /** Cobrança só existe se houver chave do Asaas. */
  billingEnabled: Boolean(parsed.data.ASAAS_API_KEY),
  /** Sem Resend e sem SMTP o e-mail é registrado no log em vez de enviado. */
  mailEnabled: Boolean(parsed.data.RESEND_API_KEY || parsed.data.SMTP_HOST),
  /** Domínio próprio entra sozinho na Vercel só com token e projeto. */
  vercelEnabled: Boolean(parsed.data.VERCEL_TOKEN && parsed.data.VERCEL_PROJECT_ID),
};

export type Env = typeof env;
