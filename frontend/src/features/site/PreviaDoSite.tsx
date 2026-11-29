import { useEffect, useRef, useState } from 'react';
import { Monitor, Smartphone } from 'lucide-react';
import type { PublicSite } from '@/api/site';
import { cn } from '@/lib/utils';
import { SiteView } from './SiteView';

type Aparelho = 'celular' | 'computador';

const LARGURA: Record<Aparelho, number> = { celular: 390, computador: 1280 };

/**
 * O site como a cliente vai ver, ao lado do editor.
 *
 * No modo computador o site é desenhado com 1280px e encolhido com `zoom` até
 * caber no painel. `zoom`, e não `transform: scale`: com transform o espaço
 * ocupado continua o de 1280px, e o quadro ganharia uma rolagem lateral do
 * tamanho do que foi encolhido.
 */
export function PreviaDoSite({ data, className }: { data: PublicSite; className?: string }) {
  const [aparelho, setAparelho] = useState<Aparelho>('celular');
  const quadro = useRef<HTMLDivElement>(null);
  const [disponivel, setDisponivel] = useState(0);

  useEffect(() => {
    const el = quadro.current;
    if (!el) return;
    const medir = () => setDisponivel(el.clientWidth);
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(el);
    return () => observador.disconnect();
  }, []);

  const largura = LARGURA[aparelho];
  const zoom = disponivel ? Math.min(1, (disponivel - 24) / largura) : 1;

  return (
    <div className={cn('flex min-h-0 flex-col rounded-2xl border bg-muted/40', className)}>
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
        <p className="text-sm font-medium">Prévia</p>
        <div className="flex rounded-lg bg-background p-0.5 shadow-soft">
          {(
            [
              ['celular', Smartphone, 'Celular'],
              ['computador', Monitor, 'Computador'],
            ] as const
          ).map(([valor, Icone, rotulo]) => (
            <button
              key={valor}
              type="button"
              onClick={() => setAparelho(valor)}
              aria-pressed={aparelho === valor}
              className={cn(
                'flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                aparelho === valor
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Icone className="size-3.5" />
              {rotulo}
            </button>
          ))}
        </div>
      </div>

      <div ref={quadro} className="min-h-0 flex-1 overflow-hidden p-3">
        <div
          className="mx-auto h-full overflow-y-auto overflow-x-hidden rounded-xl border bg-background shadow-soft"
          style={{ width: largura * zoom }}
        >
          <div style={{ width: largura, zoom }}>
            <SiteView data={data} previa />
          </div>
        </div>
      </div>
    </div>
  );
}
