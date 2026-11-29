import { useState, type CSSProperties } from 'react';

/**
 * Antes e depois na mesma foto, com uma linha que se arrasta.
 *
 * Lado a lado, duas fotos pequenas escondem justamente o detalhe que vende o
 * procedimento. Sobrepostas, a cliente arrasta e vê a diferença no mesmo
 * lugar do rosto, da unha, da sobrancelha.
 *
 * Quem arrasta é um `<input type="range">` invisível por cima de tudo: vale o
 * dedo, o mouse e o teclado (setas), e o leitor de tela anuncia o controle.
 */
export function AntesDepois({
  antes,
  depois,
  legenda,
}: {
  antes: string;
  depois: string;
  legenda?: string | null;
}) {
  const [posicao, setPosicao] = useState(50);

  return (
    <figure className="sv-ad">
      <div className="sv-ad-quadro" style={{ '--pos': `${posicao}%` } as CSSProperties}>
        <img src={depois} alt={legenda ? `Depois — ${legenda}` : 'Depois'} loading="lazy" />
        <img
          src={antes}
          alt={legenda ? `Antes — ${legenda}` : 'Antes'}
          loading="lazy"
          className="sv-ad-antes"
        />
        <span className="sv-ad-rotulo is-antes">Antes</span>
        <span className="sv-ad-rotulo is-depois">Depois</span>
        <span className="sv-ad-linha" aria-hidden="true">
          <span className="sv-ad-pega">
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M9 6l-6 6 6 6M15 6l6 6-6 6" />
            </svg>
          </span>
        </span>
        <input
          type="range"
          min={0}
          max={100}
          value={posicao}
          onChange={(e) => setPosicao(Number(e.target.value))}
          aria-label="Arraste para comparar o antes e o depois"
          className="sv-ad-controle"
        />
      </div>
      {legenda ? <figcaption>{legenda}</figcaption> : null}
    </figure>
  );
}
