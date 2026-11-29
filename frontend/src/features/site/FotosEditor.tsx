import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ImagePlus, Loader2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useSiteMutations, type SitePhoto } from '@/api/site';
import { ImageUpload } from '@/components/ImageUpload';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/primitives';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { api } from '@/lib/api';

const MAX_BYTES = 10 * 1024 * 1024;

/** Troca uma foto de lugar com a vizinha e devolve a ordem nova. */
function mover<T extends { id: string }>(lista: T[], indice: number, passo: -1 | 1) {
  const destino = indice + passo;
  if (destino < 0 || destino >= lista.length) return null;
  const ids = lista.map((f) => f.id);
  [ids[indice], ids[destino]] = [ids[destino], ids[indice]];
  return ids;
}

/** Legenda que salva ao sair do campo — sem botão a mais por foto. */
function Legenda({ foto }: { foto: SitePhoto }) {
  const { updatePhoto } = useSiteMutations();
  return (
    <Input
      key={`${foto.id}-${foto.caption ?? ''}`}
      defaultValue={foto.caption ?? ''}
      maxLength={120}
      placeholder="Legenda (opcional)"
      className="h-8 text-xs"
      onBlur={(e) => {
        const valor = e.target.value.trim();
        if (valor !== (foto.caption ?? '')) {
          updatePhoto.mutate({ id: foto.id, caption: valor || null });
        }
      }}
    />
  );
}

function ConfirmarRemocao({
  aberto,
  onFechar,
  onConfirmar,
  carregando,
  texto,
}: {
  aberto: boolean;
  onFechar: () => void;
  onConfirmar: () => void;
  carregando: boolean;
  texto: string;
}) {
  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && onFechar()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Remover do site?</DialogTitle>
          <DialogDescription>{texto}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button variant="destructive" loading={carregando} onClick={onConfirmar}>
            <Trash2 />
            Remover
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function BotoesDaFoto({
  lista,
  indice,
  onRemover,
}: {
  lista: SitePhoto[];
  indice: number;
  onRemover: () => void;
}) {
  const { reorderPhotos } = useSiteMutations();
  const ordenar = (passo: -1 | 1) => {
    const ids = mover(lista, indice, passo);
    if (ids) reorderPhotos.mutate(ids);
  };
  return (
    <div className="absolute inset-x-1.5 top-1.5 flex justify-between gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
      <div className="flex gap-1">
        <Button
          type="button"
          size="icon-sm"
          variant="secondary"
          className="size-7 bg-background/90"
          disabled={indice === 0}
          onClick={() => ordenar(-1)}
          aria-label="Mover para antes"
        >
          <ArrowLeft />
        </Button>
        <Button
          type="button"
          size="icon-sm"
          variant="secondary"
          className="size-7 bg-background/90"
          disabled={indice === lista.length - 1}
          onClick={() => ordenar(1)}
          aria-label="Mover para depois"
        >
          <ArrowRight />
        </Button>
      </div>
      <Button
        type="button"
        size="icon-sm"
        variant="secondary"
        className="size-7 bg-background/90 text-destructive"
        onClick={onRemover}
        aria-label="Remover foto"
      >
        <Trash2 />
      </Button>
    </div>
  );
}

/* ================================================================ galeria */

export function GaleriaEditor({ fotos, limite }: { fotos: SitePhoto[]; limite: number }) {
  const { addPhoto, removePhoto } = useSiteMutations();
  const input = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState<{ atual: number; total: number } | null>(null);
  const [remover, setRemover] = useState<SitePhoto | null>(null);
  const cabem = limite - fotos.length;

  /** Várias de uma vez, uma depois da outra: a ordem de escolha vira a ordem no site. */
  async function enviar(arquivos: File[]) {
    const lista = arquivos.slice(0, cabem);
    if (arquivos.length > lista.length) {
      toast.info(
        cabem > 0
          ? `Cabiam só mais ${cabem}. As outras ficaram de fora.`
          : `A galeria já tem ${limite} fotos.`,
      );
    }

    let enviadas = 0;
    for (const [i, arquivo] of lista.entries()) {
      setEnviando({ atual: i + 1, total: lista.length });
      if (arquivo.size > MAX_BYTES) {
        toast.error(`"${arquivo.name}" passa de 10 MB e ficou de fora.`);
        continue;
      }
      try {
        const form = new FormData();
        form.append('file', arquivo);
        const { url } = await api.upload<{ url: string }>('/uploads', form);
        await addPhoto.mutateAsync({ kind: 'GALLERY', url });
        enviadas += 1;
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : `Não deu para enviar "${arquivo.name}"`,
        );
      }
    }
    setEnviando(null);
    if (enviadas)
      toast.success(enviadas === 1 ? 'Foto adicionada' : `${enviadas} fotos adicionadas`);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {fotos.length} de {limite} fotos · A primeira aparece maior no site.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={Boolean(enviando) || cabem <= 0}
          onClick={() => input.current?.click()}
        >
          {enviando ? <Loader2 className="animate-spin" /> : <ImagePlus />}
          {enviando ? `Enviando ${enviando.atual} de ${enviando.total}…` : 'Adicionar fotos'}
        </Button>
      </div>

      {fotos.length ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {fotos.map((foto, i) => (
            <div key={foto.id} className="space-y-1.5">
              <div className="group relative aspect-square overflow-hidden rounded-xl border bg-muted">
                <img src={foto.url} alt="" className="size-full object-cover" />
                <BotoesDaFoto lista={fotos} indice={i} onRemover={() => setRemover(foto)} />
              </div>
              <Legenda foto={foto} />
            </div>
          ))}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="flex w-full flex-col items-center gap-2 rounded-xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
        >
          <ImagePlus className="size-6" />
          Fotos do espaço, da recepção, do seu trabalho. Pode escolher várias de uma vez.
        </button>
      )}

      <input
        ref={input}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const arquivos = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (arquivos.length) void enviar(arquivos);
        }}
      />

      <ConfirmarRemocao
        aberto={Boolean(remover)}
        onFechar={() => setRemover(null)}
        carregando={removePhoto.isPending}
        texto="A foto sai do site e é apagada. Para usar de novo, será preciso enviar outra vez."
        onConfirmar={() =>
          remover && removePhoto.mutate(remover.id, { onSuccess: () => setRemover(null) })
        }
      />
    </div>
  );
}

/* ========================================================= antes e depois */

export function AntesDepoisEditor({ pares, limite }: { pares: SitePhoto[]; limite: number }) {
  const { addPhoto, removePhoto } = useSiteMutations();
  const [novo, setNovo] = useState(false);
  const [antes, setAntes] = useState<string | null>(null);
  const [depois, setDepois] = useState<string | null>(null);
  const [legenda, setLegenda] = useState('');
  const [remover, setRemover] = useState<SitePhoto | null>(null);

  function fechar() {
    setNovo(false);
    setAntes(null);
    setDepois(null);
    setLegenda('');
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {pares.length} de {limite} · Fotos tiradas do mesmo ângulo e com a mesma luz comparam
          melhor.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={pares.length >= limite}
          onClick={() => setNovo(true)}
        >
          <Plus />
          Adicionar antes e depois
        </Button>
      </div>

      {pares.length ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {pares.map((par, i) => (
            <div key={par.id} className="space-y-1.5">
              <div className="group relative grid grid-cols-2 gap-0.5 overflow-hidden rounded-xl border bg-muted">
                {[
                  ['Antes', par.beforeUrl ?? par.url],
                  ['Depois', par.url],
                ].map(([rotulo, url]) => (
                  <div key={rotulo} className="relative aspect-[4/5]">
                    <img src={url} alt={rotulo} className="size-full object-cover" />
                    <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">
                      {rotulo}
                    </span>
                  </div>
                ))}
                <BotoesDaFoto lista={pares} indice={i} onRemover={() => setRemover(par)} />
              </div>
              <Legenda foto={par} />
            </div>
          ))}
        </div>
      ) : (
        <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
          Nenhum antes e depois ainda. No site, a cliente arrasta uma linha para comparar as duas
          fotos.
        </p>
      )}

      <Dialog open={novo} onOpenChange={(v) => !v && fechar()}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Antes e depois</DialogTitle>
            <DialogDescription>
              Peça autorização da cliente antes de publicar fotos dela.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 sm:grid-cols-2">
            <ImageUpload label="Antes" value={antes} onChange={setAntes} hint="A foto de antes" />
            <ImageUpload label="Depois" value={depois} onChange={setDepois} hint="O resultado" />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="legenda-ad">Legenda (opcional)</Label>
            <Input
              id="legenda-ad"
              maxLength={120}
              placeholder="Design de sobrancelha com henna"
              value={legenda}
              onChange={(e) => setLegenda(e.target.value)}
            />
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={fechar}>
              Cancelar
            </Button>
            <Button
              disabled={!antes || !depois}
              loading={addPhoto.isPending}
              onClick={() =>
                antes &&
                depois &&
                addPhoto.mutate(
                  { kind: 'BEFORE_AFTER', url: depois, beforeUrl: antes, caption: legenda || null },
                  {
                    onSuccess: () => {
                      toast.success('Antes e depois adicionado');
                      fechar();
                    },
                  },
                )
              }
            >
              Adicionar ao site
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmarRemocao
        aberto={Boolean(remover)}
        onFechar={() => setRemover(null)}
        carregando={removePhoto.isPending}
        texto="As duas fotos saem do site e são apagadas."
        onConfirmar={() =>
          remover && removePhoto.mutate(remover.id, { onSuccess: () => setRemover(null) })
        }
      />
    </div>
  );
}
