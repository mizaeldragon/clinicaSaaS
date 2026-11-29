import express, { Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';
import { env } from './config/env';
import { routes } from './routes';
import { UPLOADS_DIR, UPLOADS_ROUTE } from './modules/uploads/uploads.routes';
import { errorHandler, notFoundHandler } from './shared/middlewares/errorHandler';
import { ForbiddenError } from './shared/errors/AppError';
import { globalRateLimiter } from './shared/middlewares/rateLimit';
import { logger } from './shared/utils/logger';

export function createApp(): Application {
  const app = express();

  app.set('trust proxy', 1);

  // As imagens enviadas são servidas de outra origem que a do painel, então o
  // bloqueio padrão de recursos entre origens impediria o <img> de carregar.
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  const corsDoPainel = cors({
    origin: (origin, callback) => {
      // Sem Origin é chamada que não veio de navegador (app, curl, webhook):
      // essas se defendem pelo token, não pelo CORS.
      if (!origin) {
        callback(null, true);
        return;
      }
      if (env.corsOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      // O curinga vale só fora de produção. Liberar toda origem junto com
      // `credentials` deixaria qualquer site abrir chamadas autenticadas em
      // nome de quem estivesse logado.
      if (!env.isProduction && env.corsOrigins.includes('*')) {
        callback(null, true);
        return;
      }
      /*
       * 403, não 500.
       *
       * Um `Error` cru aqui cai no handler genérico e vira "Internal Server
       * Error": o navegador mostra 500 no preflight, o log registra como
       * falha do servidor, e qualquer alerta futuro dispara como se a API
       * tivesse caído. Mas não caiu — ela recusou uma origem, que é o
       * trabalho dela.
       *
       * A diferença aparece justamente no pior momento: quando falta o
       * domínio do painel em CORS_ORIGINS, que é o erro mais comum de toda
       * primeira subida. 403 com este texto diz o que fazer; 500 manda
       * procurar defeito onde não há.
       */
      callback(
        new ForbiddenError(
          `Origem não permitida pelo CORS: ${origin}. Inclua este endereço em CORS_ORIGINS.`,
        ),
      );
    },
    credentials: true,
  });

  /*
   * O site do espaço abre em domínios que não conhecemos de antemão — o
   * studiodalu.com.br de cada dona. Essas rotas são públicas e só de leitura,
   * então aceitam qualquer origem, mas sem `credentials`: nenhum cookie ou
   * sessão viaja nelas. O resto da API continua preso à lista de CORS_ORIGINS.
   */
  const corsDoSite = cors({ origin: true, credentials: false, methods: ['GET', 'HEAD'] });
  const prefixoDoSite = `${env.API_PREFIX}/public-site/`;

  app.use((req, res, next) =>
    req.path.startsWith(prefixoDoSite) ? corsDoSite(req, res, next) : corsDoPainel(req, res, next),
  );
  app.use(compression());
  // Só JSON. Formulário urlencoded não é usado por nenhuma rota, e o parser
  // arrasta o `qs` junto — superfície sem contrapartida.
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.use(
    pinoHttp({
      logger,
      autoLogging: { ignore: (req) => req.url?.includes('/health') ?? false },
      customLogLevel: (_req, res, err) => {
        if (res.statusCode >= 500 || err) return 'error';
        if (res.statusCode >= 400) return 'warn';
        return 'debug';
      },
    }),
  );

  app.use(globalRateLimiter);

  // Arquivos enviados. `nosniff` (do helmet) impede que o navegador reinterprete
  // o tipo; nada aqui é executável.
  app.use(
    UPLOADS_ROUTE,
    express.static(UPLOADS_DIR, { maxAge: '30d', index: false, dotfiles: 'deny' }),
  );

  app.use(env.API_PREFIX, routes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
