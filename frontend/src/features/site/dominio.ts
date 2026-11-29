/**
 * O painel e os sites com domínio próprio saem do mesmo projeto na Vercel.
 * Quem decide o que abrir é o endereço: os nossos abrem o CliniStudio; qualquer
 * outro é o domínio de alguma dona, e abre o site dela.
 *
 * "Nossos" inclui a máquina de quem desenvolve e as prévias da Vercel. Para
 * testar um domínio próprio no computador, use `studio.localhost:5173` — o
 * navegador resolve qualquer *.localhost para a própria máquina.
 */
const NOSSOS = [
  /^localhost$/,
  /^127\.0\.0\.1$/,
  /^\[::1\]$/,
  /(^|\.)clinistudio\.com\.br$/,
  /\.vercel\.app$/,
];

export function ehDominioProprio(hostname = window.location.hostname): boolean {
  const host = hostname.toLowerCase();
  // Endereço por IP (rede local, celular testando na mesma Wi-Fi) é sempre o painel.
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) return false;
  return !NOSSOS.some((padrao) => padrao.test(host));
}
