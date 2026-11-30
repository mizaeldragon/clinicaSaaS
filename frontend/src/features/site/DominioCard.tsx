import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Copy, ExternalLink, Globe, RefreshCw, Sparkles, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useSiteMutations, type SiteEditorData } from '@/api/site';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import { currency, dateTimeLabel } from '@/lib/format';

function copiar(texto: string) {
  void navigator.clipboard
    .writeText(texto)
    .then(() => toast.success('Copiado'))
    .catch(() => toast.error('Não foi possível copiar'));
}

function Registros({ linhas }: { linhas: { tipo: string; nome: string; valor: string }[] }) {
  return (
    <div className="overflow-hidden rounded-lg border">
      <table className="w-full text-left text-sm">
        <thead className="bg-muted/60 text-xs text-muted-foreground">
          <tr>
            <th className="px-3 py-2 font-medium">Tipo</th>
            <th className="px-3 py-2 font-medium">Nome</th>
            <th className="px-3 py-2 font-medium">Valor</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((r) => (
            <tr key={`${r.tipo}-${r.nome}`} className="border-t">
              <td className="px-3 py-2 font-mono text-xs">{r.tipo}</td>
              <td className="px-3 py-2 font-mono text-xs">{r.nome}</td>
              <td className="px-3 py-2">
                <button
                  type="button"
                  onClick={() => copiar(r.valor)}
                  className="group flex max-w-full items-center gap-1.5 text-left font-mono text-xs"
                  title="Copiar"
                >
                  <span className="break-all">{r.valor}</span>
                  <Copy className="size-3.5 shrink-0 text-muted-foreground group-hover:text-foreground" />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * O domínio próprio enquanto a contratação está fechada: o cartão de verdade,
 * borrado e sem resposta a clique ou teclado, com o aviso por cima. Quem já
 * tem domínio cadastrado continua vendo o cartão normal (ver SiteEditorPage).
 */
export function DominioEmBreve({ data }: { data: SiteEditorData }) {
  const fundo = useRef<HTMLDivElement>(null);
  // `inert` tira o cartão do Tab e do leitor de tela; o React 18 ainda não
  // conhece o atributo, então vai direto no elemento.
  useEffect(() => {
    fundo.current?.setAttribute('inert', '');
  }, []);

  return (
    <div className="relative">
      <div
        ref={fundo}
        aria-hidden
        className="pointer-events-none select-none opacity-60 blur-[3px]"
      >
        <DominioCard data={data} />
      </div>
      <div className="absolute inset-0 flex items-center justify-center p-4">
        <div className="max-w-sm rounded-xl border bg-background/95 px-5 py-4 text-center shadow-lg">
          <Badge>
            <Sparkles />
            Em breve
          </Badge>
          <p className="mt-2 font-semibold">Domínio próprio</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Logo você vai poder usar um endereço só seu, como studiodalu.com.br. Enquanto isso, o
            seu site já funciona no endereço do CliniStudio.
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * O adicional do domínio próprio: studiodalu.com.br no lugar do endereço do
 * CliniStudio. Contratar soma o valor à mensalidade — por isso a confirmação
 * mostra o preço antes de qualquer coisa mudar.
 */
export function DominioCard({ data }: { data: SiteEditorData }) {
  const { dominio } = data;
  const m = useSiteMutations();
  const [digitado, setDigitado] = useState('');
  const [confirmarContratacao, setConfirmarContratacao] = useState(false);
  // O nome mostrado na confirmação fica guardado à parte: o campo é limpo ao
  // salvar, e o diálogo ainda aparece por um instante enquanto fecha.
  const [emConfirmacao, setEmConfirmacao] = useState('');
  const [confirmarCancelamento, setConfirmarCancelamento] = useState(false);
  const [trocando, setTrocando] = useState(false);

  const preco = currency(dominio.preco);
  const noAr = dominio.status === 'ACTIVE';

  function cadastrar() {
    m.setDomain.mutate(digitado, {
      onSuccess: () => {
        setConfirmarContratacao(false);
        setTrocando(false);
        setDigitado('');
      },
    });
  }

  const formulario = (
    <div className="space-y-1.5">
      <Label htmlFor="dominio">Seu domínio</Label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          id="dominio"
          placeholder="studiodalu.com.br"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={digitado}
          onChange={(e) => setDigitado(e.target.value)}
        />
        <Button
          disabled={digitado.trim().length < 4}
          loading={dominio.contratado ? m.setDomain.isPending : false}
          onClick={() => {
            if (dominio.contratado) return cadastrar();
            setEmConfirmacao(
              digitado
                .trim()
                .toLowerCase()
                .replace(/^https?:\/\//, ''),
            );
            setConfirmarContratacao(true);
          }}
        >
          {dominio.contratado ? 'Trocar domínio' : 'Contratar'}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Ainda não tem? Registre em registro.br (cerca de R$ 40 por ano) e volte aqui.
      </p>
    </div>
  );

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="flex items-center gap-2">
            <Globe className="size-4" />
            Domínio próprio
          </CardTitle>
          {dominio.contratado ? (
            noAr ? (
              <Badge variant="success">No ar</Badge>
            ) : dominio.status === 'ERROR' ? (
              <Badge variant="danger">Com problema</Badge>
            ) : (
              <Badge variant="warning">Aguardando configuração</Badge>
            )
          ) : (
            <Badge variant="muted">+ {preco}/mês</Badge>
          )}
        </div>
        <CardDescription>
          {dominio.contratado
            ? 'Seu site no seu próprio endereço, cobrado junto com a mensalidade.'
            : `Seu site em www.seuespaco.com.br em vez do endereço do CliniStudio, por mais ${preco} por mês na mesma mensalidade.`}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {!dominio.contratado ? (
          formulario
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
              <div className="min-w-0">
                <p className="truncate font-medium">{dominio.nome}</p>
                <p className="text-xs text-muted-foreground">
                  {dominio.conferidoEm
                    ? `Conferido em ${dateTimeLabel(dominio.conferidoEm)}`
                    : 'Ainda não conferido'}
                </p>
              </div>
              <div className="flex gap-2">
                {noAr ? (
                  <Button variant="outline" size="sm" asChild>
                    <a href={`https://${dominio.nome}`} target="_blank" rel="noreferrer">
                      <ExternalLink />
                      Abrir
                    </a>
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    loading={m.checkDomain.isPending}
                    onClick={() => m.checkDomain.mutate()}
                  >
                    <RefreshCw />
                    Já configurei, conferir
                  </Button>
                )}
              </div>
            </div>

            {noAr ? (
              <p className="flex items-start gap-2 text-sm text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                Tudo certo: o site abre em {dominio.nome}, com cadeado de segurança.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="space-y-1">
                  <p className="text-sm font-medium">
                    Crie estes registros onde você comprou o domínio
                  </p>
                  <p className="text-xs text-muted-foreground">
                    No registro.br: Domínio → DNS → Configurar zona DNS → Nova entrada. Depois de
                    salvar, pode levar algumas horas para funcionar.
                  </p>
                </div>
                <Registros linhas={dominio.dns} />

                {dominio.verificacao?.length ? (
                  <div className="space-y-2">
                    <p className="text-sm font-medium">E este, para provar que o domínio é seu</p>
                    <Registros
                      linhas={dominio.verificacao.map((v) => ({
                        tipo: v.type,
                        nome: v.domain,
                        valor: v.value,
                      }))}
                    />
                  </div>
                ) : null}

                {!dominio.automatico ? (
                  <p className="rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
                    Depois de criar os registros, a nossa equipe liga o domínio na hospedagem em até
                    um dia útil.
                  </p>
                ) : null}
              </div>
            )}

            {trocando ? (
              formulario
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button variant="ghost" size="sm" onClick={() => setTrocando(true)}>
                  Trocar domínio
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive"
                  onClick={() => setConfirmarCancelamento(true)}
                >
                  <Trash2 />
                  Cancelar domínio próprio
                </Button>
              </div>
            )}
          </>
        )}
      </CardContent>

      <Dialog open={confirmarContratacao} onOpenChange={setConfirmarContratacao}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Contratar domínio próprio?</DialogTitle>
            <DialogDescription>
              Sua mensalidade passa a ter mais {preco} por mês, a partir da próxima cobrança. Você
              pode cancelar quando quiser.
            </DialogDescription>
          </DialogHeader>
          <p className="rounded-lg border p-3 text-sm">
            Domínio: <strong>{emConfirmacao}</strong>
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmarContratacao(false)}>
              Voltar
            </Button>
            <Button loading={m.setDomain.isPending} onClick={cadastrar}>
              Contratar por + {preco}/mês
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmarCancelamento} onOpenChange={setConfirmarCancelamento}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cancelar o domínio próprio?</DialogTitle>
            <DialogDescription>
              O site deixa de abrir em {dominio.nome} e volta para o endereço do CliniStudio. A
              mensalidade volta ao valor do plano.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmarCancelamento(false)}>
              Manter
            </Button>
            <Button
              variant="destructive"
              loading={m.removeDomain.isPending}
              onClick={() =>
                m.removeDomain.mutate(undefined, {
                  onSuccess: () => setConfirmarCancelamento(false),
                })
              }
            >
              Cancelar domínio
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
