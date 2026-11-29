import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { env } from '../../config/env';
import { BadRequestError } from '../../shared/errors/AppError';
import { asyncHandler } from '../../shared/utils/http';
import { logger } from '../../shared/utils/logger';

/**
 * Envio de imagens (logo da empresa, foto de profissional).
 *
 * Guarda em disco, numa pasta por empresa. Nada do que o cliente manda é
 * aproveitado: o nome é sorteado, a extensão sai da lista permitida e o formato
 * é conferido nos bytes do arquivo. Assim um nome malicioso não escapa da
 * pasta, e um executável rotulado de imagem não passa.
 */

/** SVG fica de fora de propósito: ele executa script quando aberto direto. */
const ALLOWED = new Map<string, string>([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
]);

/**
 * 10 MB na chegada. Foto de celular passa fácil de 4 MB, e o que fica guardado
 * não é o arquivo recebido: ele é reduzido e convertido antes (ver `otimizar`).
 */
const MAX_BYTES = 10 * 1024 * 1024;

/** O maior lado que vale guardar: cobre a capa de um monitor grande. */
const MAX_LADO = 2000;

type Sharp = typeof import('sharp');
let sharpCarregado: Sharp | null | undefined;

/**
 * O sharp é carregado na primeira foto, e não na subida do servidor.
 *
 * Ele traz uma parte compilada para cada sistema. Se essa parte não vier na
 * instalação da hospedagem, um `import` no topo do arquivo derrubaria o
 * backend inteiro — login, agenda, tudo — por causa de um otimizador de foto.
 * Assim, no pior caso, as fotos só deixam de ser reduzidas.
 */
async function carregarSharp(): Promise<Sharp | null> {
  if (sharpCarregado !== undefined) return sharpCarregado;
  try {
    const modulo = (await import('sharp')) as unknown as Sharp & { default?: Sharp };
    sharpCarregado = modulo.default ?? modulo;
  } catch (error) {
    logger.error({ error }, 'sharp não carregou; as fotos serão guardadas sem otimizar');
    sharpCarregado = null;
  }
  return sharpCarregado ?? null;
}

/**
 * Reduz e converte para WEBP.
 *
 * Uma foto de 4 MB vira algo perto de 250 KB, sem diferença que se veja na
 * tela — e o volume do servidor guarda dez vezes mais fotos. O `rotate()` sem
 * argumento aplica a orientação gravada pela câmera (sem ele, a foto tirada em
 * pé aparece deitada) e, junto da conversão, descarta os metadados: a foto de
 * celular carrega a localização GPS de onde foi tirada, e isso não deve ir
 * parar no site de ninguém.
 *
 * Se a conversão falhar, guarda o original: melhor uma foto pesada do que um
 * envio recusado.
 */
async function otimizar(buffer: Buffer): Promise<{ buffer: Buffer; extension: string } | null> {
  const sharp = await carregarSharp();
  if (!sharp) return null;
  try {
    const saida = await sharp(buffer, { failOn: 'none' })
      .rotate()
      .resize({ width: MAX_LADO, height: MAX_LADO, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    return { buffer: saida, extension: '.webp' };
  } catch (error) {
    logger.warn({ error }, 'Não deu para otimizar a imagem; guardando o original');
    return null;
  }
}

/**
 * Assinatura dos formatos aceitos, lida do próprio conteúdo.
 *
 * O `Content-Type` que chega no upload é escrito pelo cliente — quem envia
 * escolhe o que declarar. Conferir os primeiros bytes é o que garante que o
 * arquivo é mesmo a imagem que diz ser, e não outra coisa com o rótulo trocado.
 */
const SIGNATURES: Array<{ mime: string; matches: (buffer: Buffer) => boolean }> = [
  { mime: 'image/jpeg', matches: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  {
    mime: 'image/png',
    matches: (b) =>
      b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  {
    mime: 'image/webp',
    matches: (b) =>
      b.subarray(0, 4).toString('ascii') === 'RIFF' &&
      b.subarray(8, 12).toString('ascii') === 'WEBP',
  },
];

/** O formato real do arquivo, ou null se não for nenhum dos aceitos. */
function detectImage(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;
  return SIGNATURES.find((signature) => signature.matches(buffer))?.mime ?? null;
}

/**
 * Teto de envios. Sem ele, qualquer conta autenticada enche o disco do servidor
 * em minutos — 10 MB por arquivo, em sequência, até acabar o espaço.
 */
const uploadLimiter = rateLimit({
  windowMs: 10 * 60_000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Muitos envios seguidos. Aguarde alguns minutos.',
    },
  },
});

export const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
export const UPLOADS_ROUTE = '/uploads';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!ALLOWED.has(file.mimetype)) {
      callback(new BadRequestError('Envie uma imagem JPG, PNG ou WEBP'));
      return;
    }
    callback(null, true);
  },
});

export const uploadsRoutes = Router();

uploadsRoutes.post(
  '/',
  uploadLimiter,
  upload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new BadRequestError('Nenhum arquivo enviado');

    // Vale o que está dentro do arquivo, não o que o cliente declarou.
    const mimeType = detectImage(req.file.buffer);
    const extension = mimeType ? ALLOWED.get(mimeType) : undefined;
    if (!mimeType || !extension) {
      throw new BadRequestError('Envie uma imagem JPG, PNG ou WEBP');
    }

    const folder = path.join(UPLOADS_DIR, req.companyId as string);
    await fs.promises.mkdir(folder, { recursive: true });

    const otimizada = await otimizar(req.file.buffer);
    const conteudo = otimizada?.buffer ?? req.file.buffer;
    const name = `${crypto.randomUUID()}${otimizada?.extension ?? extension}`;
    await fs.promises.writeFile(path.join(folder, name), conteudo);

    const url = `${env.PUBLIC_URL}${UPLOADS_ROUTE}/${req.companyId}/${name}`;
    res.status(201).json({
      url,
      size: conteudo.length,
      mimeType: otimizada ? 'image/webp' : mimeType,
    });
  }),
);

/**
 * Apaga do disco uma imagem enviada por esta empresa.
 *
 * Só toca no que tem cara de arquivo nosso: endereço desta API, pasta desta
 * empresa e nome sorteado no envio. Qualquer outra coisa (uma URL colada à
 * mão, a foto de outra empresa) é ignorada em silêncio.
 */
export async function apagarUpload(url: string | null | undefined, companyId: string) {
  if (!url) return;
  const prefixo = `${env.PUBLIC_URL}${UPLOADS_ROUTE}/${companyId}/`;
  if (!url.startsWith(prefixo)) return;

  const nome = url.slice(prefixo.length);
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(nome)) return;

  await fs.promises.unlink(path.join(UPLOADS_DIR, companyId, nome)).catch((error) => {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      logger.warn({ error, url }, 'Não deu para apagar a imagem do disco');
    }
  });
}
