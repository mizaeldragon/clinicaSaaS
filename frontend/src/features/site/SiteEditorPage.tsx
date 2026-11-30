import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Copy, ExternalLink, Eye, Info, Save, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  useSiteEditor,
  useSiteMutations,
  useSitePreview,
  type PublicSite,
  type SiteConfig,
  type SiteTheme,
} from '@/api/site';
import { ImageUpload } from '@/components/ImageUpload';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/data';
import { ErrorState, PageLoader } from '@/components/ui/feedback';
import { Input, Textarea } from '@/components/ui/input';
import { Label, Switch } from '@/components/ui/primitives';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { AntesDepoisEditor, GaleriaEditor } from './FotosEditor';
import { DepoimentosEditor } from './DepoimentosEditor';
import { DominioCard, DominioEmBreve } from './DominioCard';
import { PreviaDoSite } from './PreviaDoSite';

/** Os campos do rascunho: tudo o que só vale depois de "Salvar". */
const CAMPOS = [
  'theme',
  'headline',
  'subheadline',
  'heroImageUrl',
  'aboutTitle',
  'aboutText',
  'aboutImageUrl',
  'instagram',
  'facebook',
  'tiktok',
  'showServices',
  'showPrices',
  'showTeam',
  'showGallery',
  'showBeforeAfter',
  'showTestimonials',
  'showLocation',
] as const;

type Campo = (typeof CAMPOS)[number];
type Rascunho = Pick<SiteConfig, Campo>;

function rascunhoDe(site: SiteConfig): Rascunho {
  return Object.fromEntries(CAMPOS.map((c) => [c, site[c]])) as Rascunho;
}

const TEMAS: {
  valor: SiteTheme;
  nome: string;
  descricao: string;
  fundo: string;
  texto: string;
  fonte: string;
}[] = [
  {
    valor: 'CLASSICO',
    nome: 'Clássico',
    descricao: 'Creme, letras com serifa e fotos em arco. Elegante e acolhedor.',
    fundo: '#fbf8f3',
    texto: '#2b2420',
    fonte: "'Bodoni Moda', Georgia, serif",
  },
  {
    valor: 'MODERNO',
    nome: 'Moderno',
    descricao: 'Branco, letras firmes e cantos arredondados. Leve e direto.',
    fundo: '#ffffff',
    texto: '#15151b',
    fonte: "'Poppins', system-ui, sans-serif",
  },
  {
    valor: 'ESCURO',
    nome: 'Escuro',
    descricao: 'Fundo escuro com a foto ocupando o topo inteiro. Sofisticado.',
    fundo: '#121013',
    texto: '#f2ece6',
    fonte: "'Newsreader', Georgia, serif",
  },
];

const SECOES: { campo: Campo; nome: string; dica: string }[] = [
  { campo: 'showServices', nome: 'Serviços', dica: 'Do seu catálogo, por categoria' },
  { campo: 'showTeam', nome: 'Equipe', dica: 'Profissionais com agenda online ligada' },
  { campo: 'showGallery', nome: 'Galeria', dica: 'As fotos que você enviar abaixo' },
  { campo: 'showBeforeAfter', nome: 'Antes e depois', dica: 'Comparação com a linha de arrastar' },
  { campo: 'showTestimonials', nome: 'Depoimentos', dica: 'O que as clientes dizem' },
  { campo: 'showLocation', nome: 'Contato e mapa', dica: 'Endereço, horários e redes sociais' },
];

function Bloco({
  titulo,
  descricao,
  children,
}: {
  titulo: string;
  descricao?: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{titulo}</CardTitle>
        {descricao ? <CardDescription>{descricao}</CardDescription> : null}
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}

/**
 * Meu site: o editor do site pronto.
 *
 * Textos, estilo e seções ficam num rascunho que a prévia ao lado mostra na
 * hora e que só vai ao ar ao salvar. Fotos e depoimentos são salvos um a um,
 * no momento em que entram — ninguém perde dez fotos enviadas por esquecer
 * de apertar "Salvar".
 */
export function SiteEditorPage() {
  const editor = useSiteEditor();
  const preview = useSitePreview();
  const m = useSiteMutations();

  const [rascunho, setRascunho] = useState<Rascunho | null>(null);
  const [previaAberta, setPreviaAberta] = useState(false);

  // O rascunho nasce do que está salvo, e volta a ele depois de salvar.
  const salvo = editor.data?.site;
  useEffect(() => {
    if (salvo) setRascunho(rascunhoDe(salvo));
  }, [salvo]);

  const alterado = useMemo(() => {
    if (!salvo || !rascunho) return false;
    return CAMPOS.some((c) => (salvo[c] ?? null) !== (rascunho[c] ?? null));
  }, [salvo, rascunho]);

  // Sair da página com alteração pendente pergunta antes.
  useEffect(() => {
    if (!alterado) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, [alterado]);

  /** O site como ficaria: o que vem do sistema mais o rascunho e as fotos atuais. */
  const montado: PublicSite | null = useMemo(() => {
    if (!preview.data || !editor.data || !rascunho) return null;
    return {
      ...preview.data,
      site: { ...preview.data.site, ...rascunho },
      gallery: editor.data.gallery,
      beforeAfter: editor.data.beforeAfter,
      testimonials: editor.data.testimonials,
    };
  }, [preview.data, editor.data, rascunho]);

  if (editor.isLoading || preview.isLoading || !rascunho) return <PageLoader />;
  if (editor.error || !editor.data || !montado) {
    return (
      <ErrorState
        message="Não foi possível abrir o editor do site."
        onRetry={() => {
          void editor.refetch();
          void preview.refetch();
        }}
      />
    );
  }

  const data = editor.data;
  const site = data.site;
  const mudar = <C extends Campo>(campo: C, valor: Rascunho[C]) =>
    setRascunho((r) => (r ? { ...r, [campo]: valor } : r));

  function salvar() {
    if (!rascunho) return;
    m.save.mutate(rascunho, { onSuccess: () => toast.success('Site atualizado') });
  }

  function publicar(publicado: boolean) {
    m.save.mutate(
      { published: publicado },
      {
        onSuccess: () =>
          toast.success(publicado ? 'Site publicado' : 'Site fora do ar — só você vê a prévia'),
      },
    );
  }

  const endereco = data.siteUrl;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Meu site"
        description="O site do seu espaço, pronto. Serviços, equipe, horários e endereço entram sozinhos do sistema."
        actions={
          <Button variant="outline" className="xl:hidden" onClick={() => setPreviaAberta(true)}>
            <Eye />
            Ver prévia
          </Button>
        }
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        <div className="min-w-0 space-y-4">
          {/* ------------------------------------------------ publicação */}
          <Card className={cn(site.published && 'border-emerald-500/40')}>
            <CardContent className="space-y-4 pt-5">
              <label className="flex items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-medium">Site publicado</p>
                    {site.published ? (
                      <Badge variant="success">No ar</Badge>
                    ) : (
                      <Badge variant="muted">Rascunho</Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {site.published
                      ? 'Qualquer pessoa com o endereço vê o site.'
                      : 'Fora do ar: monte com calma e publique quando estiver pronto.'}
                  </p>
                </div>
                <Switch
                  checked={site.published}
                  disabled={m.save.isPending}
                  onCheckedChange={publicar}
                />
              </label>

              <div className="space-y-1.5">
                <Label>Endereço do site</Label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input readOnly value={endereco} />
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="flex-1 sm:flex-none"
                      onClick={() =>
                        void navigator.clipboard
                          .writeText(endereco)
                          .then(() => toast.success('Endereço copiado'))
                          .catch(() => toast.error('Não foi possível copiar'))
                      }
                    >
                      <Copy />
                      Copiar
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="flex-1 sm:flex-none"
                      disabled={!site.published}
                      asChild={site.published}
                    >
                      {site.published ? (
                        <a href={endereco} target="_blank" rel="noreferrer">
                          <ExternalLink />
                          Abrir
                        </a>
                      ) : (
                        <span>
                          <ExternalLink />
                          Abrir
                        </span>
                      )}
                    </Button>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Coloque na bio do Instagram e no perfil do Google.
                  {data.dominio.disponivel
                    ? ' Quer o seu próprio endereço? Veja “Domínio próprio” no fim da página.'
                    : ' Em breve, você também vai poder usar um endereço só seu.'}
                </p>
              </div>

              {!data.publicBookingEnabled ? (
                <p className="flex items-start gap-2 rounded-lg bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
                  <Info className="mt-0.5 size-4 shrink-0" />
                  <span>
                    O agendamento online está desligado, então os botões “Agendar” do site levam
                    para o seu WhatsApp. Para a cliente marcar direto pelo site, ligue em{' '}
                    <Link to="/app/configuracoes?tab=empresa" className="font-medium underline">
                      Configurações → Link público
                    </Link>
                    .
                  </span>
                </p>
              ) : null}
            </CardContent>
          </Card>

          {/* -------------------------------------------------- estilo */}
          <Bloco
            titulo="Estilo"
            descricao="A cor vem da sua marca, em Configurações → Empresa. O site ajusta o tom para ficar legível em cada estilo."
          >
            <div className="grid gap-3 sm:grid-cols-3">
              {TEMAS.map((tema) => (
                <button
                  key={tema.valor}
                  type="button"
                  onClick={() => mudar('theme', tema.valor)}
                  aria-pressed={rascunho.theme === tema.valor}
                  className={cn(
                    'overflow-hidden rounded-xl border text-left transition-all',
                    rascunho.theme === tema.valor
                      ? 'border-primary ring-2 ring-primary/25'
                      : 'hover:border-primary/40',
                  )}
                >
                  <div
                    className="flex h-20 items-end justify-between px-3 pb-2"
                    style={{ background: tema.fundo, color: tema.texto }}
                  >
                    <span style={{ fontFamily: tema.fonte, fontSize: 30, lineHeight: 1 }}>Aa</span>
                    <span
                      className={cn(
                        'h-6 w-14',
                        tema.valor === 'MODERNO' ? 'rounded-full' : 'rounded-sm',
                      )}
                      style={{ background: 'hsl(var(--primary))' }}
                    />
                  </div>
                  <div className="space-y-0.5 p-3">
                    <p className="text-sm font-medium">{tema.nome}</p>
                    <p className="text-xs text-muted-foreground">{tema.descricao}</p>
                  </div>
                </button>
              ))}
            </div>
          </Bloco>

          {/* ---------------------------------------------------- topo */}
          <Bloco titulo="Topo do site" descricao="A primeira coisa que a cliente vê.">
            <ImageUpload
              label="Foto principal"
              formato="capa"
              value={rascunho.heroImageUrl}
              onChange={(url) => mudar('heroImageUrl', url)}
              hint={
                rascunho.heroImageUrl
                  ? 'JPG, PNG ou WEBP, até 10 MB. Uma foto do espaço ou do seu trabalho, de preferência deitada.'
                  : 'Sem foto aqui, o site usa a capa do link de agendamento. JPG, PNG ou WEBP, até 10 MB.'
              }
            />
            <div className="space-y-1.5">
              <Label htmlFor="titulo">Frase principal</Label>
              <Input
                id="titulo"
                maxLength={90}
                placeholder={montado.company.name}
                value={rascunho.headline ?? ''}
                onChange={(e) => mudar('headline', e.target.value || null)}
              />
              <p className="text-xs text-muted-foreground">
                Curta e com a sua cara: “Sua pele, no seu tempo”, “Unhas impecáveis sem espera”.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="subtitulo">Texto de apoio</Label>
              <Textarea
                id="subtitulo"
                rows={2}
                maxLength={220}
                placeholder={
                  montado.company.publicDescription || 'O que você faz e para quem, numa frase.'
                }
                value={rascunho.subheadline ?? ''}
                onChange={(e) => mudar('subheadline', e.target.value || null)}
              />
            </div>
          </Bloco>

          {/* ---------------------------------------------------- sobre */}
          <Bloco
            titulo="Sobre o espaço"
            descricao="A sua história. Sem texto aqui, a seção não aparece."
          >
            <div className="space-y-1.5">
              <Label htmlFor="sobre-titulo">Título</Label>
              <Input
                id="sobre-titulo"
                maxLength={90}
                placeholder={`Conheça o ${montado.company.name}`}
                value={rascunho.aboutTitle ?? ''}
                onChange={(e) => mudar('aboutTitle', e.target.value || null)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sobre-texto">Texto</Label>
              <Textarea
                id="sobre-texto"
                rows={6}
                maxLength={1500}
                placeholder="Como começou, o que te diferencia, o cuidado com cada cliente..."
                value={rascunho.aboutText ?? ''}
                onChange={(e) => mudar('aboutText', e.target.value || null)}
              />
              <p className="text-xs text-muted-foreground">
                Deixe uma linha em branco para começar outro parágrafo.
              </p>
            </div>
            <ImageUpload
              label="Foto do sobre"
              value={rascunho.aboutImageUrl}
              onChange={(url) => mudar('aboutImageUrl', url)}
              hint="Você, a equipe ou o espaço. Foto em pé fica melhor."
            />
          </Bloco>

          {/* --------------------------------------------------- seções */}
          <Bloco
            titulo="Seções"
            descricao="Serviços, equipe e horários vêm do sistema: para mudar, edite lá e o site acompanha."
          >
            <div className="divide-y rounded-lg border">
              {SECOES.map((secao) => (
                <div key={secao.campo}>
                  <label className="flex items-center justify-between gap-4 p-3">
                    <div>
                      <p className="text-sm font-medium">{secao.nome}</p>
                      <p className="text-xs text-muted-foreground">{secao.dica}</p>
                    </div>
                    <Switch
                      checked={Boolean(rascunho[secao.campo])}
                      onCheckedChange={(v) => mudar(secao.campo, v as never)}
                    />
                  </label>
                  {secao.campo === 'showServices' && rascunho.showServices ? (
                    <label className="flex items-center justify-between gap-4 border-t border-dashed bg-muted/30 p-3 pl-6">
                      <p className="text-sm">Mostrar os preços</p>
                      <Switch
                        checked={rascunho.showPrices}
                        onCheckedChange={(v) => mudar('showPrices', v)}
                      />
                    </label>
                  ) : null}
                </div>
              ))}
            </div>
          </Bloco>

          {/* ---------------------------------------------------- redes */}
          <Bloco titulo="Redes sociais" descricao="Pode colar o link do perfil ou só o @.">
            <div className="grid gap-4 sm:grid-cols-3">
              {(
                [
                  ['instagram', 'Instagram', '@seuespaco'],
                  ['facebook', 'Facebook', 'seuespaco'],
                  ['tiktok', 'TikTok', '@seuespaco'],
                ] as const
              ).map(([campo, rotulo, exemplo]) => (
                <div key={campo} className="space-y-1.5">
                  <Label htmlFor={campo}>{rotulo}</Label>
                  <Input
                    id={campo}
                    maxLength={160}
                    placeholder={exemplo}
                    value={rascunho[campo] ?? ''}
                    onChange={(e) => mudar(campo, e.target.value || null)}
                  />
                </div>
              ))}
            </div>
          </Bloco>

          {/* ---------------------------------------------------- fotos */}
          <Bloco titulo="Galeria" descricao="Salva na hora, sem precisar apertar Salvar.">
            <GaleriaEditor fotos={data.gallery} limite={data.limites.GALLERY} />
          </Bloco>

          <Bloco titulo="Antes e depois" descricao="Salvo na hora, sem precisar apertar Salvar.">
            <AntesDepoisEditor pares={data.beforeAfter} limite={data.limites.BEFORE_AFTER} />
          </Bloco>

          <Bloco titulo="Depoimentos" descricao="Salvos na hora, sem precisar apertar Salvar.">
            <DepoimentosEditor depoimentos={data.testimonials} limite={data.limites.depoimentos} />
          </Bloco>

          {data.dominio.disponivel || data.dominio.nome ? (
            <DominioCard data={data} />
          ) : (
            <DominioEmBreve data={data} />
          )}
        </div>

        {/* ---------------------------------------------- prévia ao lado */}
        <div className="hidden xl:block">
          <div className="sticky top-4 h-[calc(100vh-2rem)]">
            <PreviaDoSite data={montado} className="h-full" />
          </div>
        </div>
      </div>

      {/* Prévia em tela cheia, para quem não tem espaço ao lado. */}
      <Dialog open={previaAberta} onOpenChange={setPreviaAberta}>
        <DialogContent className="flex h-[92vh] max-w-[min(1100px,96vw)] flex-col gap-0 p-0">
          <DialogTitle className="sr-only">Prévia do site</DialogTitle>
          <PreviaDoSite data={montado} className="min-h-0 flex-1 rounded-2xl border-0" />
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------- barra de salvar */}
      {/* Presa ao fim do conteúdo, não à janela: fixa na janela inteira, ela
          passava por baixo do menu lateral e o texto saía cortado. */}
      {alterado ? (
        <div className="sticky bottom-4 z-30 rounded-xl border bg-background/95 shadow-lg backdrop-blur supports-[backdrop-filter]:bg-background/85">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <p className="text-sm text-muted-foreground">
              Alterações não salvas
              {site.published ? ' — o site no ar ainda mostra a versão anterior' : ''}.
            </p>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setRascunho(rascunhoDe(site))}>
                <Undo2 />
                Descartar
              </Button>
              <Button loading={m.save.isPending} onClick={salvar}>
                <Save />
                Salvar
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
