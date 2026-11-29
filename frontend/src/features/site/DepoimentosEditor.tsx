import { useState } from 'react';
import { ArrowDown, ArrowUp, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { useSiteMutations, type SiteTestimonial } from '@/api/site';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/primitives';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

const VAZIO = { authorName: '', text: '', rating: 5 };

function Estrelas({ valor, onChange }: { valor: number; onChange?: (v: number) => void }) {
  return (
    <div className="flex gap-0.5" role={onChange ? 'radiogroup' : undefined} aria-label="Nota">
      {Array.from({ length: 5 }, (_, i) => {
        const cheia = i < valor;
        const icone = (
          <Star
            className={cn(
              'size-4',
              cheia ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/40',
            )}
          />
        );
        return onChange ? (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={valor === i + 1}
            aria-label={`${i + 1} estrela${i ? 's' : ''}`}
            className="rounded p-0.5 hover:bg-muted"
            onClick={() => onChange(i + 1)}
          >
            {icone}
          </button>
        ) : (
          <span key={i}>{icone}</span>
        );
      })}
    </div>
  );
}

export function DepoimentosEditor({
  depoimentos,
  limite,
}: {
  depoimentos: SiteTestimonial[];
  limite: number;
}) {
  const m = useSiteMutations();
  const [editando, setEditando] = useState<SiteTestimonial | 'novo' | null>(null);
  const [form, setForm] = useState(VAZIO);

  function abrir(alvo: SiteTestimonial | 'novo') {
    setEditando(alvo);
    setForm(
      alvo === 'novo'
        ? VAZIO
        : { authorName: alvo.authorName, text: alvo.text, rating: alvo.rating },
    );
  }

  function salvar() {
    const fechar = { onSuccess: () => setEditando(null) };
    if (editando === 'novo') m.addTestimonial.mutate(form, fechar);
    else if (editando) m.updateTestimonial.mutate({ id: editando.id, ...form }, fechar);
  }

  function ordenar(indice: number, passo: -1 | 1) {
    const destino = indice + passo;
    if (destino < 0 || destino >= depoimentos.length) return;
    const ids = depoimentos.map((d) => d.id);
    [ids[indice], ids[destino]] = [ids[destino], ids[indice]];
    m.reorderTestimonials.mutate(ids);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {depoimentos.length} de {limite} · Use o que suas clientes já escreveram no WhatsApp ou no
          Google, com a autorização delas.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={depoimentos.length >= limite}
          onClick={() => abrir('novo')}
        >
          <Plus />
          Adicionar depoimento
        </Button>
      </div>

      {depoimentos.length ? (
        <ul className="space-y-2">
          {depoimentos.map((d, i) => (
            <li key={d.id} className="flex gap-3 rounded-xl border p-3">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-medium">{d.authorName}</p>
                  <Estrelas valor={d.rating} />
                </div>
                <p className="line-clamp-2 text-sm text-muted-foreground">{d.text}</p>
              </div>
              <div className="flex shrink-0 items-start gap-0.5">
                <Button
                  size="icon-sm"
                  variant="ghost"
                  disabled={i === 0}
                  onClick={() => ordenar(i, -1)}
                  aria-label="Subir"
                >
                  <ArrowUp />
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  disabled={i === depoimentos.length - 1}
                  onClick={() => ordenar(i, 1)}
                  aria-label="Descer"
                >
                  <ArrowDown />
                </Button>
                <Button size="icon-sm" variant="ghost" onClick={() => abrir(d)} aria-label="Editar">
                  <Pencil />
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => m.removeTestimonial.mutate(d.id)}
                  aria-label="Remover"
                >
                  <Trash2 />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
          Nenhum depoimento ainda. Três bons depoimentos já fazem diferença.
        </p>
      )}

      <Dialog open={Boolean(editando)} onOpenChange={(v) => !v && setEditando(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editando === 'novo' ? 'Novo depoimento' : 'Editar depoimento'}
            </DialogTitle>
            <DialogDescription>Aparece no site com o nome e a nota.</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="dep-nome">Nome da cliente</Label>
              <Input
                id="dep-nome"
                maxLength={80}
                placeholder="Fernanda L."
                value={form.authorName}
                onChange={(e) => setForm((f) => ({ ...f, authorName: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dep-texto">Depoimento</Label>
              <Textarea
                id="dep-texto"
                rows={4}
                maxLength={500}
                value={form.text}
                onChange={(e) => setForm((f) => ({ ...f, text: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Nota</Label>
              <Estrelas
                valor={form.rating}
                onChange={(rating) => setForm((f) => ({ ...f, rating }))}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditando(null)}>
              Cancelar
            </Button>
            <Button
              disabled={form.authorName.trim().length < 2 || form.text.trim().length < 5}
              loading={m.addTestimonial.isPending || m.updateTestimonial.isPending}
              onClick={salvar}
            >
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
