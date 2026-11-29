import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { SitePhoto } from '@/api/site';

/**
 * A galeria e a foto ampliada.
 *
 * A ampliada vai para o `body` por portal: dentro do site ela herdaria o
 * recorte do contêiner, e na prévia do editor ficaria presa no quadro.
 */
export function Galeria({ fotos }: { fotos: SitePhoto[] }) {
  const [aberta, setAberta] = useState<number | null>(null);

  const fechar = useCallback(() => setAberta(null), []);
  const andar = useCallback(
    (passo: number) =>
      setAberta((atual) => (atual === null ? null : (atual + passo + fotos.length) % fotos.length)),
    [fotos.length],
  );

  useEffect(() => {
    if (aberta === null) return;
    const teclas = (e: KeyboardEvent) => {
      if (e.key === 'Escape') fechar();
      if (e.key === 'ArrowRight') andar(1);
      if (e.key === 'ArrowLeft') andar(-1);
    };
    // A página atrás não rola enquanto a foto está aberta.
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', teclas);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', teclas);
    };
  }, [aberta, andar, fechar]);

  const foto = aberta === null ? null : fotos[aberta];

  return (
    <>
      <div className="sv-galeria">
        {fotos.map((f, i) => (
          <button
            key={f.id}
            type="button"
            className="sv-galeria-item"
            onClick={() => setAberta(i)}
            aria-label={f.caption ? `Ampliar: ${f.caption}` : `Ampliar foto ${i + 1}`}
          >
            <img src={f.url} alt={f.caption ?? ''} loading="lazy" />
            {f.caption ? <span className="sv-galeria-legenda">{f.caption}</span> : null}
          </button>
        ))}
      </div>

      {foto
        ? createPortal(
            <div
              className="sv-luz"
              role="dialog"
              aria-modal="true"
              aria-label={foto.caption ?? 'Foto ampliada'}
              onClick={fechar}
            >
              <button type="button" className="sv-luz-fechar" onClick={fechar} aria-label="Fechar">
                <X />
              </button>
              {fotos.length > 1 ? (
                <>
                  <button
                    type="button"
                    className="sv-luz-seta is-anterior"
                    aria-label="Foto anterior"
                    onClick={(e) => {
                      e.stopPropagation();
                      andar(-1);
                    }}
                  >
                    <ChevronLeft />
                  </button>
                  <button
                    type="button"
                    className="sv-luz-seta is-proxima"
                    aria-label="Próxima foto"
                    onClick={(e) => {
                      e.stopPropagation();
                      andar(1);
                    }}
                  >
                    <ChevronRight />
                  </button>
                </>
              ) : null}
              <figure className="sv-luz-foto" onClick={(e) => e.stopPropagation()}>
                <img src={foto.url} alt={foto.caption ?? ''} />
                {foto.caption ? <figcaption>{foto.caption}</figcaption> : null}
              </figure>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
