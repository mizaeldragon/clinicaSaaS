import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { BrandLogo } from '@/components/brand';
import { useAuthStore } from '@/stores/auth.store';
import { usePublicPlans } from '@/features/auth/usePublicPlans';
import type { ModuleKey, Plan } from '@/types';
import { CaminhoPassos } from './CaminhoPassos';
import './landing.css';

/**
 * A vitrine do produto.
 *
 * Tipografia em duas vozes: Newsreader nos títulos, com o trecho em itálico
 * vinho carregando a ideia, e Hanken Grotesk no corpo. As seções se separam por
 * fundo — creme, branco, marinho, areia — em vez de caixas, e fios de 1px fazem
 * o trabalho que bordas de cartão fariam.
 *
 * Os estilos moram em `landing.css`, fora do Tailwind: esta página não divide
 * paleta nem régua de espaçamento com o painel, e traduzi-la para as classes do
 * sistema de design seria perder o desenho no caminho.
 */

const SEGMENTOS = [
  'Salões',
  'Studios',
  'Clínicas de estética',
  'Barbearias',
  'Espaços compartilhados',
];

/**
 * Os segmentos apontados na imagem da hero. `x`/`y` são o canto esquerdo de
 * cima do rótulo, em porcentagem do palco — ou `direita`, para o que fica na
 * ponta e precisa ser medido pela borda direita: preso pela esquerda, o texto
 * comprido dele vazava da tela quando a imagem encolhia. `lado` diz para onde
 * sai a linha até o pontinho:
 * `direita` desce à direita do texto, `esquerda` desce à esquerda e
 * `esquerda-cima` sobe à esquerda (o de baixo, que aponta para cima).
 */
type LadoRotulo = 'direita' | 'esquerda' | 'esquerda-cima';

const ROTULOS_HERO: {
  texto: string[];
  x?: string;
  direita?: string;
  y: string;
  lado: LadoRotulo;
}[] = [
  { texto: ['Clínicas', 'de estética'], x: '0%', y: '-9%', lado: 'direita' },
  { texto: ['Espaços', 'compartilhados'], x: '36%', y: '-17%', lado: 'esquerda' },
  { texto: ['Salões'], x: '80%', y: '-4%', lado: 'esquerda' },
  { texto: ['Studios', 'de beleza e de estética'], direita: '-2%', y: '93%', lado: 'esquerda-cima' },
];

const LINHA_ROTULO: Record<LadoRotulo, string> = {
  direita: 'M2 9 Q 30 9 38 28',
  esquerda: 'M42 9 Q 14 9 6 28',
  'esquerda-cima': 'M42 25 Q 14 25 6 6',
};

const PONTO_ROTULO: Record<LadoRotulo, { cx: number; cy: number }> = {
  direita: { cx: 38, cy: 28 },
  esquerda: { cx: 6, cy: 28 },
  'esquerda-cima': { cx: 6, cy: 6 },
};

const PASSOS = [
  [
    'A cliente marca sozinha',
    'Você coloca o seu link na bio e no WhatsApp. Ela escolhe o serviço e um horário livre pelo celular — a qualquer hora, sem esperar você responder.',
  ],
  [
    'A agenda se protege',
    'Profissional e horário são conferidos juntos — e, no Premium, sala, maca e cadeira também. O sistema simplesmente não deixa marcar duas clientes no mesmo horário.',
  ],
  [
    'O caixa fecha sozinho',
    'Finalizou o atendimento, entrou no caixa. Despesas, comissões e o lucro do mês aparecem prontos — sem calculadora e sem planilha.',
  ],
];

const MODULOS = [
  {
    tag: 'Núcleo',
    nome: 'Agenda inteligente',
    desc: 'Horário e profissional conferidos de uma vez. Marcou, está garantido — nada de duas clientes esperando a mesma pessoa.',
    metrica: '0 choques',
    metricaLabel: 'de horário na agenda',
    plano: 'Todos os planos',
  },
  {
    tag: 'Captação',
    nome: 'Link de agendamento',
    desc: 'Um link para a bio do Instagram e para o WhatsApp. A cliente agenda pelo celular, sem baixar aplicativo e sem depender de você responder.',
    metrica: '24h',
    metricaLabel: 'agenda aberta, até de madrugada',
    plano: 'Todos os planos',
  },
  {
    tag: 'Caixa',
    nome: 'Financeiro organizado',
    desc: 'Entradas, saídas, o que falta receber e o lucro do mês numa tela só. Você sabe quanto ganhou sem abrir planilha.',
    metrica: '1 tela',
    metricaLabel: 'para fechar o mês',
    plano: 'Todos os planos',
  },
  {
    tag: 'Equipe',
    nome: 'Comissões automáticas',
    desc: 'Percentual ou valor fixo por serviço: o acerto de cada profissional sai calculado, sem conta de cabeça e sem discussão no fim do mês.',
    metrica: 'Sem planilha',
    metricaLabel: 'acerto pronto para pagar',
    plano: 'Pro e Premium',
  },
  {
    tag: 'Operação',
    nome: 'Recursos e salas',
    desc: 'Salas, macas, cadeiras e equipamentos com agenda própria: você vê na hora o que está livre, em uso ou em manutenção.',
    metrica: 'Tempo real',
    metricaLabel: 'o que está livre agora',
    plano: 'Premium',
  },
];

/**
 * As três leituras que o sistema faz do próprio histórico da empresa.
 *
 * O texto evita a promessa vazia de "IA" e diz de onde a resposta vem: são os
 * atendimentos da própria casa, contados. É o que sustenta a frase de que nada
 * sai para fora — e é também o que faz a recepção confiar e ligar para a
 * cliente, porque o motivo aparece junto do número.
 */
const INTELIGENCIA = [
  {
    tag: 'Antes de acontecer',
    nome: 'Risco de falta',
    desc: 'Os atendimentos da semana em ordem de quem provavelmente não vem — com o motivo ao lado, para você saber para quem ligar antes da cadeira ficar vazia.',
    exemplo: 'Camila · 47% — faltou 4 das 11 vezes e não confirmou',
  },
  {
    tag: 'Buraco na agenda',
    nome: 'Encaixes possíveis',
    desc: 'Os buracos entre um atendimento e outro, e quem já está marcada nos próximos dias e caberia ali. Horário vazio vira atendimento.',
    exemplo: '45 min livres às 14h · 3 clientes aceitariam antecipar',
  },
  {
    tag: 'Fim do mês',
    nome: 'Resumo em palavras',
    desc: 'O mês contado em frases, não em gráfico: cresceu ou caiu, por causa do quê — e quais clientes fiéis sumiram e merecem uma mensagem.',
    exemplo: '+12% em setembro · 4 clientes frequentes não voltaram',
  },
];

/**
 * O texto de venda de cada plano. Preço, nome, limites e o que está incluso NÃO
 * moram aqui: vêm do banco, que é o que o super admin edita em /admin/planos,
 * o que o Asaas cobra e o que o sistema libera. Escrito à mão, editar o plano
 * deixava a vitrine anunciando o valor — ou o recurso — antigo.
 *
 * Plano criado no painel e ausente daqui aparece com a descrição cadastrada.
 */
interface TextoPlano {
  selo?: string;
  desc: string;
  branco?: boolean;
  navy?: boolean;
}

const TEXTO_PLANOS: Record<string, TextoPlano> = {
  starter: {
    selo: 'Para começar',
    desc: 'Para quem atende sozinha e quer largar o caderno e a planilha de vez.',
  },
  pro: {
    selo: 'Com equipe',
    desc: 'Para o espaço com equipe que quer caixa, comissões e a inteligência rodando sem depender de você.',
    branco: true,
  },
  premium: {
    selo: 'Mais completo',
    desc: 'Para quem atende e também aluga sala, cadeira ou equipamento para outras profissionais.',
    navy: true,
  },
};

/**
 * Tudo o que um plano pode ter, na língua de quem compra, e o módulo que libera
 * cada linha.
 *
 * Todo cartão mostra a lista inteira, na mesma ordem: o que o plano tem vem
 * marcado, o que não tem aparece apagado. Assim a comparação se faz olhando de
 * um cartão para o outro, sem "Tudo do Pro" obrigando a voltar ao anterior para
 * descobrir o que isso quer dizer. E como vem dos módulos do banco, o cartão
 * nunca promete o que o sistema não libera.
 */
const RECURSOS: { modulo: ModuleKey; texto: string }[] = [
  { modulo: 'appointments', texto: 'Agenda online sem choque de horário' },
  { modulo: 'appointments', texto: 'Link para a cliente marcar sozinha' },
  { modulo: 'customers', texto: 'Ficha e histórico de cada cliente' },
  { modulo: 'services', texto: 'Serviços com preço e duração' },
  { modulo: 'financial', texto: 'Caixa do dia, contas a pagar e a receber' },
  { modulo: 'notifications', texto: 'Lembretes de horário' },
  { modulo: 'commissions', texto: 'Comissões da equipe calculadas sozinhas' },
  { modulo: 'reports', texto: 'Relatórios de faturamento e desempenho' },
  { modulo: 'reports', texto: 'Inteligência: risco de falta, encaixes e resumo do mês' },
  { modulo: 'site', texto: 'Site pronto do seu espaço, sempre atualizado' },
  { modulo: 'resources', texto: 'Salas, cadeiras e equipamentos sem conflito' },
  { modulo: 'rentals', texto: 'Aluguel de espaço por turno, diária ou mês' },
  { modulo: 'rentals', texto: 'Contrato, cobrança e login de cada locatária' },
];

/** "1 profissional", "Até 10 profissionais", "Profissionais ilimitados". */
function textoEquipe(limits: Plan['limits']): string {
  const { professionals, users } = limits;
  if (professionals === null && users === null) return 'Profissionais e acessos ilimitados';
  const pessoas =
    professionals === null
      ? 'Profissionais ilimitados'
      : professionals === 1
        ? '1 profissional'
        : `Até ${professionals} profissionais`;
  const acessos =
    users === null ? 'acessos ilimitados' : users === 1 ? '1 acesso' : `${users} acessos`;
  return `${pessoas} · ${acessos}`;
}

/** `199,99` com centavos (em fonte menor, para caber), `300` quando é redondo. */
function formatarPreco(price: number): { valor: string; menor: boolean } {
  const redondo = Number.isInteger(price);
  return {
    valor: price.toLocaleString('pt-BR', {
      minimumFractionDigits: redondo ? 0 : 2,
      maximumFractionDigits: 2,
    }),
    menor: !redondo,
  };
}

function montarVitrine(plans: Plan[]) {
  return plans.map((plan) => {
    const texto = TEXTO_PLANOS[plan.slug] ?? { desc: plan.description ?? '' };
    return {
      ...texto,
      slug: plan.slug,
      nome: plan.name,
      preco: formatarPreco(plan.price),
      equipe: textoEquipe(plan.limits),
      recursos: RECURSOS.map((r) => ({ texto: r.texto, incluso: plan.modules.includes(r.modulo) })),
    };
  });
}

const DUVIDAS = [
  [
    'Preciso instalar alguma coisa?',
    'Não. O CliniStudio abre no navegador do computador, do tablet ou do celular. Você assina, entra e já começa a montar a agenda.',
  ],
  [
    'Como eu pago? Tem fidelidade?',
    'Mensalidade no PIX, boleto ou cartão, sem fidelidade. Se cancelar, o acesso continua até o fim do período que você já pagou.',
  ],
  [
    'As clientes precisam instalar um aplicativo?',
    'Não. Elas agendam pelo seu link no navegador, em poucos toques, direto do Instagram ou do WhatsApp.',
  ],
  [
    'Quem aluga o espaço precisa pagar o sistema?',
    'Não. O acesso dos profissionais que alugam está incluído no plano Premium do espaço — cada um entra com o próprio login.',
  ],
  [
    'Eu vejo a agenda e o faturamento de quem aluga?',
    'Você vê o uso do espaço e a cobrança do aluguel. O atendimento e o financeiro de cada profissional ficam privados.',
  ],
  [
    'O sistema evita conflito na mesma sala?',
    'Sim, no Premium. Salas, cadeiras e equipamentos são recursos com disponibilidade própria: se estiver ocupado — por um atendimento ou por quem alugou —, o horário não aparece.',
  ],
  [
    'Essa inteligência manda meus dados para algum lugar?',
    'Não. As três leituras são calculadas aqui dentro, sobre os seus próprios atendimentos — nada é enviado para serviço externo e nada alimenta o treino de modelo nenhum.',
  ],
  [
    'A inteligência vem em qual plano?',
    'No Pro e no Premium. O Starter tem agenda, clientes, serviços e caixa; risco de falta, encaixes e resumo do mês entram junto com os relatórios, a partir do Pro.',
  ],
  [
    'Como funciona o site do espaço?',
    'No Pro e no Premium você ganha um site pronto: escolhe o estilo, sobe as fotos da galeria e do antes e depois, e publica. Serviços, preços, equipe e horários vêm do sistema, sempre atualizados. Ele abre no endereço do CliniStudio sem custo; para usar um domínio seu, como studiodalu.com.br, há um adicional na mensalidade.',
  ],
];

/**
 * Fica colado no topo e só vira barra quando a página sai do lugar.
 *
 * Parado no início, sem fundo e sem fio embaixo, ele some dentro do creme e o
 * hero começa na borda da tela. Depois de rolar, precisa se destacar do que
 * passa por baixo — e aí vira uma barra solta, com fundo e sombra.
 */
function useRolou(limite = 24) {
  const [rolou, setRolou] = useState(false);

  useEffect(() => {
    const aoRolar = () => setRolou(window.scrollY > limite);
    aoRolar();
    window.addEventListener('scroll', aoRolar, { passive: true });
    return () => window.removeEventListener('scroll', aoRolar);
  }, [limite]);

  return rolou;
}

/*
 * O que entra em cena ao rolar. Os blocos de abertura de cada seção sobem
 * sozinhos; os cartões de uma mesma grade entram em cascata, um depois do
 * outro, para o olho percorrer a fileira em vez de recebê-la de uma vez.
 */
const REVELA = [
  '.lp-metodo-cabeca',
  '.lp-sistema-cabeca',
  '.lp-agenda-grid > *',
  '.lp-ia-cabeca',
  '.lp-ia-nota',
  '.lp-planos .lp-eyebrow',
  '.lp-planos .lp-h2',
  '.lp-planos-teste',
  '.lp-duvidas-grid > .lp-h2',
  '.lp-cta',
].join(',');

const CASCATA = [
  '.lp-modulo',
  '.lp-modulo-destaque',
  '.lp-ia-cartao',
  '.lp-plano',
  '.lp-faq-item',
].join(',');

/**
 * Revela os blocos da landing conforme entram na tela.
 *
 * Quem esconde é o JavaScript (a classe `lp-motion` na raiz), não o CSS
 * sozinho: se o script falhar, ou o navegador não tiver IntersectionObserver,
 * a página aparece inteira e parada — nunca em branco. Quem pede menos
 * movimento no sistema também recebe a página parada.
 *
 * `refazer` muda quando chega conteúdo novo (os planos vêm da API depois da
 * primeira pintura); cada elemento só é marcado uma vez.
 */
function useRevelar(refazer: unknown) {
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = raiz.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    el.classList.add('lp-motion');

    const observador = new IntersectionObserver(
      (entradas) => {
        for (const entrada of entradas) {
          if (!entrada.isIntersecting) continue;
          entrada.target.classList.add('is-visivel');
          observador.unobserve(entrada.target);
        }
      },
      // Dispara um pouco antes da borda de baixo, para a subida terminar
      // enquanto o bloco ainda está entrando, e não depois de já estar lido.
      { rootMargin: '0px 0px -8% 0px', threshold: 0.12 },
    );

    // Marca uma vez, mas observa de novo a cada rodada: a rodada anterior
    // desligou o observador dela, e um bloco marcado que ainda não apareceu
    // ficaria escondido para sempre se fosse pulado aqui.
    const marcar = (alvo: Element, atraso: number) => {
      if (!alvo.hasAttribute('data-reveal')) {
        alvo.setAttribute('data-reveal', '');
        (alvo as HTMLElement).style.setProperty('--atraso', `${atraso}ms`);
      }
      if (!alvo.classList.contains('is-visivel')) observador.observe(alvo);
    };

    el.querySelectorAll(REVELA).forEach((alvo) => marcar(alvo, 0));
    el.querySelectorAll(CASCATA).forEach((alvo) => {
      const irmaos = Array.from(alvo.parentElement?.children ?? []);
      // Teto de 4 passos: numa lista longa o último esperaria demais.
      marcar(alvo, Math.min(irmaos.indexOf(alvo), 4) * 90);
    });

    return () => observador.disconnect();
  }, [refazer]);

  return raiz;
}

export function LandingPage() {
  const token = useAuthStore((state) => state.accessToken);
  const [aberta, setAberta] = useState<number>(0);
  const rolou = useRolou();
  const { data: planos } = usePublicPlans();
  const raiz = useRevelar(planos);
  const [params] = useSearchParams();

  // Temporário, enquanto a tipografia não está fechada: `?fonte=newsreader` e
  // `?fonte=bodoni` devolvem as serifadas para comparar na própria página. Sai
  // daqui junto com as regras `[data-fonte]` do CSS quando a escolha for feita.
  const pedida = params.get('fonte');
  const fonte = pedida === 'newsreader' || pedida === 'bodoni' ? pedida : undefined;

  if (token) return <Navigate to="/app" replace />;

  return (
    <div className="lp" data-fonte={fonte} ref={raiz}>
      {/* ------------------------------------------------------- barra topo */}
      <div className={rolou ? 'lp-topo lp-topo--flutuante' : 'lp-topo'} id="top">
        <div className="lp-wrap lp-pad lp-topo-linha">
          <a href="#top" className="lp-marca" aria-label="CliniStudio, início">
            <BrandLogo className="lp-logo" />
          </a>

          <nav className="lp-nav" aria-label="Navegação principal">
            <a href="#metodo">Como funciona</a>
            <a href="#sistema">Sistema</a>
            <a href="#inteligencia">Inteligência</a>
            <a href="#planos">Planos</a>
            <a href="#duvidas">Dúvidas</a>
          </nav>

          <div className="lp-acoes">
            <Link to="/login" className="lp-link lp-entrar">
              Entrar
            </Link>
            <a href="#planos" className="lp-btn-topo">
              Assinar<span className="lp-topo-extra"> agora</span>
            </a>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------ hero */}
      <div className="lp-hero">
        <div className="lp-wrap lp-pad lp-hero-grid">
          <div className="lp-hero-texto">
            <p className="lp-eyebrow">
              <i />
              <span>Sistema de gestão para beleza</span>
              <span className="calado">· Salões · Estética · Barbearias</span>
            </p>

            {/* Quebra escolhida, não calculada: "com as clientes" partido em
                duas linhas separava o que a frase quer dizer junto. */}
            <h1 className="lp-h1 lp-h1-linhas">
              <span>Seu tempo</span>
              <span>com as clientes.</span>
              <span>
                <span className="lp-it">A ordem</span> com
              </span>
              <span>o CliniStudio.</span>
            </h1>

            <p className="lp-hero-sub">
              Agenda online, ficha das clientes, caixa e comissões num sistema só. A cliente marca
              sozinha pelo seu link, a agenda não deixa marcar duas no mesmo horário e o mês fecha
              sem planilha.
            </p>

            <div className="lp-hero-cta">
              <a href="#planos" className="lp-btn lp-btn-cheio">
                Assinar agora <span aria-hidden>→</span>
              </a>
              {/* Todo convite da landing termina nos planos: é lá que a pessoa
                  escolhe entre assinar e testar. Só o "Entrar" leva ao login. */}
              <a href="#planos" className="lp-btn lp-btn-vazio">
                Ver os planos
              </a>
            </div>

            <p className="lp-hero-nota">
              <i />Pagamento mensal · sem fidelidade · cancele quando quiser
            </p>
          </div>

          <div className="lp-hero-img">
            {/* O palco tem o tamanho da imagem, e os rótulos são posicionados
                em porcentagem dele: crescendo ou encolhendo com a tela, cada
                pontinho continua apontando para o mesmo móvel. */}
            <div className="lp-hero-palco">
              <img
                src="/landing/hero-espacos.webp"
                alt="Maca de estética, cadeira de salão, bancada de maquiagem e itens de spa reunidos num espaço de beleza"
                width={1440}
                height={748}
              />
              {ROTULOS_HERO.map((rotulo, i) => (
                <span
                  key={rotulo.texto.join(' ')}
                  className={`lp-rotulo lp-rotulo-${rotulo.lado}`}
                  style={
                    {
                      left: rotulo.x,
                      right: rotulo.direita,
                      top: rotulo.y,
                      '--atraso-rotulo': `${1.1 + i * 0.18}s`,
                    } as React.CSSProperties
                  }
                >
                  <svg viewBox="0 0 44 34" aria-hidden>
                    <path d={LINHA_ROTULO[rotulo.lado]} />
                    <circle {...PONTO_ROTULO[rotulo.lado]} r="3" />
                  </svg>
                  <span className="lp-rotulo-texto">
                    {rotulo.texto.map((linha, j) => (
                      <span key={linha} className={j ? 'menor' : undefined}>
                        {linha}
                      </span>
                    ))}
                  </span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ---------------------------------------------------------- ticker */}
      <div className="lp-ticker">
        <div className="lp-ticker-trilho">
          {/* Duas cópias: a animação desliza metade da largura e recomeça sem
              emenda visível. */}
          {[0, 1].map((copia) => (
            <div className="lp-ticker-grupo" key={copia} aria-hidden={copia === 1}>
              {SEGMENTOS.map((nome) => (
                <span className="lp-ticker-par" key={nome}>
                  <b>{nome}</b>
                  <s>/</s>
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* ---------------------------------------------------------- método */}
      <div className="lp-wrap lp-pad lp-metodo" id="metodo">
        <div className="lp-metodo-cabeca">
          <h2 className="lp-h2">
            Chega de agenda no caderno e <span className="lp-it">cliente perdida no WhatsApp.</span>
          </h2>
          <p className="lp-lead">
            O CliniStudio cuida da parte chata da rotina para o seu tempo ficar com quem paga as
            contas: a cliente na cadeira.
          </p>
        </div>

        <CaminhoPassos passos={PASSOS} />
      </div>

      {/* --------------------------------------------------------- sistema */}
      <div className="lp-sistema" id="sistema">
        <div className="lp-wrap lp-pad">
          <div className="lp-sistema-cabeca">
            <div>
              <p className="lp-eyebrow">
                <i />
                <span>O que você ganha</span>
              </p>
              <h2 className="lp-h2">
                Tudo que o seu espaço precisa, <span className="lp-it">num sistema só.</span>
              </h2>
            </div>
            <p className="lp-sistema-lead">
              Cada parte resolve um problema que hoje toma o seu tempo — e todas conversam entre
              si: o que entra na agenda já aparece no caixa.
            </p>
          </div>

          <div className="lp-modulos">
            {MODULOS.map((modulo, i) => (
              <article className="lp-modulo" key={modulo.nome}>
                <span className="lp-modulo-halo" aria-hidden />
                <div className="lp-modulo-topo">
                  <span className="lp-modulo-tag">{modulo.tag}</span>
                  <span className="lp-modulo-num">{String(i + 1).padStart(2, '0')}</span>
                </div>
                <h3>{modulo.nome}</h3>
                <p>{modulo.desc}</p>
                <span className="lp-modulo-plano">{modulo.plano}</span>
                <div className="lp-modulo-rodape">
                  <b>{modulo.metrica}</b>
                  <span>{modulo.metricaLabel}</span>
                </div>
              </article>
            ))}

            <article className="lp-modulo-destaque">
              <span className="lp-modulo-grade" aria-hidden />
              <div className="lp-modulo-topo">
                <span className="lp-modulo-tag">Espaço compartilhado</span>
                <span className="lp-modulo-num">06</span>
              </div>
              <h3>Aluguel sob controle</h3>
              <p>
                Aluga sala ou cadeira? Contrato, cobrança e login de cada profissional por turno,
                diária ou mês — sem você virar cobradora.
              </p>
              <a href="#planos" className="lp-btn-mini">
                Ver plano Premium
              </a>
            </article>

            {/* Ocupa a fileira inteira: a grade de cima fica fechada em 3×2 em
                qualquer largura, e o site — o que o cliente da dona vê — ganha
                espaço para mostrar como fica. */}
            <article className="lp-modulo lp-modulo-site">
              <span className="lp-modulo-halo" aria-hidden />
              <div className="lp-modulo-topo">
                <span className="lp-modulo-tag">Vitrine</span>
                <span className="lp-modulo-num">07</span>
              </div>
              <div className="lp-modulo-site-grade">
                <div className="lp-modulo-site-texto">
                  <h3>O site do seu espaço, pronto</h3>
                  <p>
                    Escolha o estilo, suba as fotos e publique. Serviços, preços, equipe e horários
                    saem do sistema e se atualizam sozinhos — e cada botão leva a cliente direto
                    para agendar. Quer o seu próprio endereço, como studiodalu.com.br? É um
                    adicional na mesma mensalidade.
                  </p>
                  <span className="lp-modulo-plano">Pro e Premium</span>
                  <div className="lp-modulo-rodape">
                    <b>Sem programador</b>
                    <span>você só escolhe as fotos</span>
                  </div>
                </div>
                <div className="lp-site-mock" aria-hidden>
                  <div className="lp-site-mock-barra">
                    <i />
                    <i />
                    <i />
                    <span>studiodalu.com.br</span>
                  </div>
                  <div className="lp-site-mock-corpo">
                    <div className="lp-site-mock-hero">
                      <div>
                        <b />
                        <b />
                        <em />
                        <u>Agendar horário</u>
                      </div>
                      <figure />
                    </div>
                    <div className="lp-site-mock-fotos">
                      <figure />
                      <figure />
                      <figure />
                    </div>
                  </div>
                </div>
              </div>
            </article>
          </div>
        </div>
      </div>

      {/* --------------------------------------------------- agenda online */}
      <div className="lp-wrap lp-pad lp-agenda">
        <div className="lp-agenda-grid">
          <div>
            <p className="lp-eyebrow">
              <i />
              <span>Agendamento online</span>
            </p>
            <h2 className="lp-h2">
              A cliente marca sozinha. <span className="lp-it">Você só atende.</span>
            </h2>
            <p className="lp-agenda-sub">
              Cada profissional ganha um link próprio, com a cara da sua marca. A cliente vê só os
              horários realmente livres e agenda em poucos toques — enquanto você atende, ou dorme.
            </p>

            <div className="lp-lista">
              {[
                ['I', 'Link próprio para a bio e o WhatsApp'],
                ['II', 'Só aparecem horários realmente livres'],
                ['III', 'Sem aplicativo para a cliente instalar'],
              ].map(([numero, texto]) => (
                <div key={texto}>
                  <i>{numero}</i>
                  <span>{texto}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="lp-agenda-img">
            <img
              src="/landing/agenda.jpg"
              alt="Agenda do CliniStudio no notebook e no celular"
              width={1536}
              height={1024}
            />
          </div>
        </div>
      </div>

      {/* --------------------------------------------------- inteligência */}
      {/* Depois da agenda e antes dos planos de propósito: a seção existe para
          justificar o degrau do Starter para o Pro, e só convence quem já
          entendeu o que o sistema faz no dia a dia. */}
      <div className="lp-ia" id="inteligencia">
        <div className="lp-wrap lp-pad">
          <div className="lp-ia-cabeca">
            <div>
              <p className="lp-eyebrow">
                <i />
                <span>Inteligência</span>
              </p>
              <h2 className="lp-h2">
                Saiba quem vai faltar <span className="lp-it">antes da cadeira ficar vazia.</span>
              </h2>
            </div>
            <p className="lp-ia-lead">
              O CliniStudio lê o histórico do seu próprio espaço e avisa o que nenhuma agenda de
              papel avisa: quem tende a faltar, onde cabe um encaixe e como foi o seu mês.
            </p>
          </div>

          <div className="lp-ia-grid">
            {INTELIGENCIA.map((item, i) => (
              <article className="lp-ia-cartao" key={item.nome}>
                <div className="lp-ia-topo">
                  <span className="lp-modulo-tag">{item.tag}</span>
                  <span className="lp-ia-num">{String(i + 1).padStart(2, '0')}</span>
                </div>
                <h3>{item.nome}</h3>
                <p>{item.desc}</p>
                <div className="lp-ia-exemplo">
                  <i aria-hidden />
                  <span>{item.exemplo}</span>
                </div>
              </article>
            ))}
          </div>

          <div className="lp-ia-nota">
            <p>
              <b>Incluído no Pro e no Premium.</b> Nada sai do sistema: a conta é feita sobre os
              seus próprios atendimentos, e cada número aparece com o motivo do lado — para você
              conferir antes de pegar o telefone.
            </p>
            <a href="#planos" className="lp-btn-mini">
              Ver os planos
            </a>
          </div>
        </div>
      </div>

      {/* ---------------------------------------------------------- planos */}
      <div className="lp-planos" id="planos">
        <div className="lp-wrap lp-pad">
          <p className="lp-eyebrow">
            <i />
            <span>Planos</span>
          </p>
          <h2 className="lp-h2">
            Um plano para cada <span className="lp-it">fase do seu espaço.</span>
          </h2>

          <div className="lp-planos-grid">
            {montarVitrine(planos ?? []).map((plano) => (
              <article
                key={plano.slug}
                className={[
                  'lp-plano',
                  plano.branco ? 'lp-plano-branco' : '',
                  plano.navy ? 'lp-plano-navy' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                {plano.navy ? <span className="lp-plano-halo" aria-hidden /> : null}

                <div className="lp-plano-topo">
                  <h3>{plano.nome}</h3>
                  {plano.selo ? <span className="lp-plano-selo">{plano.selo}</span> : null}
                </div>

                <p className="lp-plano-desc">{plano.desc}</p>

                <div className="lp-plano-preco">
                  <span className="moeda">R$</span>
                  <span className={plano.preco.menor ? 'valor menor' : 'valor'}>
                    {plano.preco.valor}
                  </span>
                  <span className="mes">/ mês</span>
                </div>

                <p className="lp-plano-equipe">{plano.equipe}</p>

                <ul className="lp-plano-itens">
                  {plano.recursos.map((item) => (
                    <li key={item.texto} className={item.incluso ? undefined : 'fora'}>
                      <i aria-hidden>{item.incluso ? '✓' : '—'}</i>
                      <span>
                        {item.texto}
                        {item.incluso ? null : <span className="sr-only"> (não incluso)</span>}
                      </span>
                    </li>
                  ))}
                </ul>

                {/* O plano escolhido viaja na URL: a decisão acontece aqui, na
                    comparação, e não no meio do formulário de cadastro.
                    `assinar=1` diz que esta pessoa veio pagar — o cadastro
                    termina na tela de cobrança, não no painel. */}
                <Link to={`/cadastro?plano=${plano.slug}&assinar=1`} className="lp-plano-btn">
                  Assinar {plano.nome}
                </Link>

                <p className="lp-plano-rodape">Mensal · sem fidelidade · PIX, boleto ou cartão</p>
              </article>
            ))}
          </div>

          {/* O teste fica fora dos cartões de propósito.
              Dentro de cada um, ele competia com a assinatura e ganhava sempre:
              ninguém escolhe pagar quando "grátis" está no mesmo botão. Aqui
              embaixo ele vira o que é — a saída para quem ainda não se decidiu,
              depois de ter lido os três preços. */}
          <div className="lp-planos-teste">
            <p>
              Ainda em dúvida? Teste por <b>5 dias grátis</b>, com todos os recursos e sem cartão de
              crédito.
            </p>
            <Link to="/cadastro" className="lp-planos-teste-btn">
              Começar teste grátis →
            </Link>
          </div>
        </div>
      </div>

      {/* --------------------------------------------------------- dúvidas */}
      <div className="lp-duvidas" id="duvidas">
        <div className="lp-wrap lp-pad lp-duvidas-grid">
          <h2 className="lp-h2">
            Perguntas antes de <span className="lp-it">começar.</span>
          </h2>

          <div className="lp-faq">
            {DUVIDAS.map(([pergunta, resposta], i) => {
              const estaAberta = aberta === i;
              return (
                <div className="lp-faq-item" key={pergunta}>
                  <button
                    type="button"
                    className="lp-faq-botao"
                    aria-expanded={estaAberta}
                    onClick={() => setAberta(estaAberta ? -1 : i)}
                  >
                    <span className="lp-faq-num">{String(i + 1).padStart(2, '0')}</span>
                    <span className="lp-faq-pergunta">{pergunta}</span>
                    <span className="lp-faq-sinal" aria-hidden>
                      {estaAberta ? '−' : '+'}
                    </span>
                  </button>
                  {estaAberta ? <p className="lp-faq-resposta">{resposta}</p> : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------- CTA */}
      {/* Dentro de `lp-wrap`/`lp-pad` como o resto: antes tinha largura própria
          de 1060px e ficava mais estreito que a seção logo acima. */}
      <div className="lp-wrap lp-pad lp-cta-caixa">
        <div className="lp-cta">
        <img
          src="/landing/cta.jpg"
          alt="CliniStudio no notebook e no celular"
          width={2067}
          height={761}
        />
        <div className="lp-cta-veu" aria-hidden />
        <div className="lp-cta-conteudo">
          <div>
            <span className="lp-cta-eyebrow">Comece hoje</span>
            <h2>
              Menos tempo organizando. <em>Mais tempo atendendo — e faturando.</em>
            </h2>
            <p>
              Assine em poucos minutos e pague como preferir: PIX, boleto ou cartão. Sem fidelidade.
            </p>
            <a href="#planos" className="lp-btn lp-btn-branco">
              Escolher meu plano <span aria-hidden>→</span>
            </a>
            </div>
          </div>
        </div>
      </div>

      {/* ---------------------------------------------------------- rodapé */}
      <footer className="lp-rodape">
        <div className="lp-wrap lp-pad">
          <div className="lp-rodape-grid">
            <div className="lp-rodape-marca">
              <BrandLogo className="lp-logo" />
              <p>
                O sistema de gestão para salões, clínicas de estética, studios e barbearias: agenda
                online, clientes, caixa, comissões e aluguel de espaços num lugar só.
              </p>
            </div>

            <div className="lp-rodape-coluna">
              <h3>Produto</h3>
              <a href="#metodo">Como funciona</a>
              <a href="#sistema">Sistema</a>
              <a href="#inteligencia">Inteligência</a>
              <a href="#planos">Planos</a>
              <a href="#duvidas">Dúvidas</a>
            </div>

            <div className="lp-rodape-coluna">
              <h3>Conta</h3>
              <Link to="/login">Entrar</Link>
              <a href="#planos">Criar conta</a>
              <Link to="/esqueci-a-senha">Esqueci a senha</Link>
            </div>

            <div className="lp-rodape-coluna">
              <h3>Legal</h3>
              <Link to="/termos">Termos de uso</Link>
              <Link to="/privacidade">Política de privacidade</Link>
              <a href="mailto:contato@clinistudio.app">Falar com a gente</a>
            </div>
          </div>

          <div className="lp-rodape-fim">
            <span className="lp-rodape-copy">
              © {new Date().getFullYear()} CliniStudio · Gestão para espaços de beleza
            </span>
            <span className="lp-rodape-copy">Feito no Brasil · dados hospedados no Brasil</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
