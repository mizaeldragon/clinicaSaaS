import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  CalendarCheck,
  Clock,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  Star,
  X,
} from 'lucide-react';
import type { PublicSite } from '@/api/site';
import { currency, weekdayName } from '@/lib/format';
import { AntesDepois } from './AntesDepois';
import { Galeria } from './Galeria';
import {
  acaoPrincipal,
  coresDaMarca,
  duracao,
  iniciais,
  linkAgendar,
  linkFacebook,
  linkInstagram,
  linkTiktok,
  linkWhatsapp,
  paragrafos,
} from './site-utils';
import './site.css';

/* Ícones de rede social: o lucide não traz marcas. Traço simples, na cor do texto. */
function IconeInstagram() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.4" cy="6.6" r="0.6" fill="currentColor" />
    </svg>
  );
}
function IconeFacebook() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M14 8.5h2.5V5H14a4 4 0 0 0-4 4v2.5H7.5V15H10v6h3.5v-6H16l.5-3.5h-3V9.2c0-.4.3-.7.7-.7z" />
    </svg>
  );
}
function IconeTiktok() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5" />
      <path d="M14 3c.4 2.6 2.2 4.4 5 4.6" />
    </svg>
  );
}

/** Aparece suave ao entrar na tela. Sem movimento para quem pediu menos. */
function useRevelar(raiz: React.RefObject<HTMLElement>, ativo: boolean) {
  useEffect(() => {
    const el = raiz.current;
    if (!el || !ativo) return;
    const alvos = Array.from(el.querySelectorAll<HTMLElement>('[data-revelar]'));
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    el.classList.add('is-animado');
    const observador = new IntersectionObserver(
      (entradas) => {
        for (const entrada of entradas) {
          if (entrada.isIntersecting) {
            entrada.target.classList.add('is-visivel');
            observador.unobserve(entrada.target);
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
    );
    alvos.forEach((alvo) => observador.observe(alvo));
    return () => observador.disconnect();
  }, [raiz, ativo]);
}

interface Secao {
  id: string;
  rotulo: string;
}

/**
 * O site do espaço, desenhado a partir dos dados.
 *
 * O mesmo componente serve a página pública e a prévia do editor. As medidas
 * respondem à largura do próprio site (container queries), não à da tela: na
 * prévia de celular dentro do editor, ele se arruma como num celular de verdade.
 */
export function SiteView({ data, previa = false }: { data: PublicSite; previa?: boolean }) {
  const { company, site } = data;
  const raiz = useRef<HTMLDivElement>(null);
  const [menuAberto, setMenuAberto] = useState(false);

  useRevelar(raiz, !previa);

  const cores = useMemo(
    () => coresDaMarca(company.primaryColor, site.theme),
    [company.primaryColor, site.theme],
  );

  const acao = acaoPrincipal(data);
  const zap = linkWhatsapp(company.whatsapp, 'Olá! Vim pelo site e gostaria de mais informações.');
  const fotoTopo = site.heroImageUrl || company.publicCoverUrl;
  const titulo = site.headline || company.name;
  const subtitulo =
    site.subheadline ||
    company.publicDescription ||
    'Agende seu horário online, em poucos cliques.';
  const textoSobre = paragrafos(site.aboutText);

  const endereco = [
    [company.addressStreet, company.addressNumber].filter(Boolean).join(', '),
    [company.addressCity, company.addressState].filter(Boolean).join(' - '),
  ]
    .filter(Boolean)
    .join(' · ');

  const mostra = {
    sobre: textoSobre.length > 0,
    servicos: site.showServices && data.services.length > 0,
    equipe: site.showTeam && data.professionals.length > 0,
    galeria: site.showGallery && data.gallery.length > 0,
    antesDepois: site.showBeforeAfter && data.beforeAfter.length > 0,
    depoimentos: site.showTestimonials && data.testimonials.length > 0,
    contato: site.showLocation,
  };

  const secoes: Secao[] = [
    mostra.sobre && { id: 'sobre', rotulo: 'Sobre' },
    mostra.servicos && { id: 'servicos', rotulo: 'Serviços' },
    mostra.equipe && { id: 'equipe', rotulo: 'Equipe' },
    (mostra.galeria || mostra.antesDepois) && {
      id: mostra.galeria ? 'galeria' : 'antes-e-depois',
      rotulo: 'Galeria',
    },
    mostra.depoimentos && { id: 'depoimentos', rotulo: 'Depoimentos' },
    mostra.contato && { id: 'contato', rotulo: 'Contato' },
  ].filter(Boolean) as Secao[];

  /** Rola até a seção sem mexer no endereço — na prévia, o endereço é do painel. */
  function irPara(evento: MouseEvent, id: string) {
    evento.preventDefault();
    setMenuAberto(false);
    raiz.current
      ?.querySelector(`#sv-${id}`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // Serviços por categoria, na ordem do cadastro. O que não tem categoria fica no fim.
  const grupos = useMemo(() => {
    const porCategoria = data.categories
      .map((c) => ({ ...c, servicos: data.services.filter((s) => s.categoryId === c.id) }))
      .filter((g) => g.servicos.length > 0);
    const soltos = data.services.filter(
      (s) => !s.categoryId || !data.categories.some((c) => c.id === s.categoryId),
    );
    if (soltos.length) {
      porCategoria.push({
        id: 'outros',
        name: porCategoria.length ? 'Outros serviços' : 'Serviços',
        color: '',
        servicos: soltos,
      });
    }
    return porCategoria;
  }, [data.categories, data.services]);

  const redes = [
    { href: linkInstagram(site.instagram), rotulo: 'Instagram', Icone: IconeInstagram },
    { href: linkFacebook(site.facebook), rotulo: 'Facebook', Icone: IconeFacebook },
    { href: linkTiktok(site.tiktok), rotulo: 'TikTok', Icone: IconeTiktok },
  ].filter((r) => r.href);

  const estilo = {
    '--sv-marca': cores.marca,
    '--sv-sobre-marca': cores.sobreMarca,
  } as CSSProperties;

  // Na prévia ele ficaria flutuando sobre o editor inteiro; lá não aparece.
  const botaoFlutuante =
    zap && !previa ? (
      <a
        className="sv-zap"
        href={zap}
        target="_blank"
        rel="noreferrer"
        aria-label="Conversar no WhatsApp"
      >
        <MessageCircle />
      </a>
    ) : null;

  return (
    <div
      ref={raiz}
      className={botaoFlutuante ? 'sv tem-zap' : 'sv'}
      data-tema={site.theme.toLowerCase()}
      style={estilo}
    >
      {/* ------------------------------------------------------- topo fixo */}
      <header className="sv-cabeca">
        <div className="sv-cabeca-faixa sv-largura">
          <a href="#sv-inicio" className="sv-marca" onClick={(e) => irPara(e, 'inicio')}>
            {company.logoUrl ? (
              <img src={company.logoUrl} alt="" className="sv-marca-logo" />
            ) : (
              <span className="sv-marca-inicial" aria-hidden="true">
                {iniciais(company.name)}
              </span>
            )}
            <span className="sv-marca-nome">{company.name}</span>
          </a>

          <nav className="sv-nav" aria-label="Seções do site">
            {secoes.map((s) => (
              <a key={s.id} href={`#sv-${s.id}`} onClick={(e) => irPara(e, s.id)}>
                {s.rotulo}
              </a>
            ))}
          </nav>

          <div className="sv-cabeca-acoes">
            {acao ? (
              <a
                className="sv-botao is-pequeno"
                href={acao.href}
                target={previa ? '_blank' : undefined}
                rel="noreferrer"
              >
                Agendar
              </a>
            ) : null}
            {secoes.length ? (
              <button
                type="button"
                className="sv-menu-botao"
                aria-label={menuAberto ? 'Fechar menu' : 'Abrir menu'}
                aria-expanded={menuAberto}
                onClick={() => setMenuAberto((v) => !v)}
              >
                {menuAberto ? <X /> : <Menu />}
              </button>
            ) : null}
          </div>
        </div>

        {menuAberto ? (
          <nav className="sv-menu" aria-label="Seções do site">
            {secoes.map((s) => (
              <a key={s.id} href={`#sv-${s.id}`} onClick={(e) => irPara(e, s.id)}>
                {s.rotulo}
              </a>
            ))}
          </nav>
        ) : null}
      </header>

      {company.publicNoticeEnabled && company.publicNotice ? (
        <p className="sv-recado">{company.publicNotice}</p>
      ) : null}

      {/* ----------------------------------------------------------- topo */}
      <section id="sv-inicio" className={fotoTopo ? 'sv-topo' : 'sv-topo is-sem-foto'}>
        {fotoTopo ? (
          <div className="sv-topo-foto">
            <img src={fotoTopo} alt="" />
          </div>
        ) : (
          <div className="sv-topo-enfeite" aria-hidden="true" />
        )}
        <div className="sv-topo-texto sv-largura">
          <div className="sv-topo-caixa">
            <p className="sv-sobretitulo">{company.name}</p>
            <h1 className="sv-topo-titulo">{titulo}</h1>
            <p className="sv-topo-sub">{subtitulo}</p>
            <div className="sv-topo-acoes">
              {acao ? (
                <a
                  className="sv-botao"
                  href={acao.href}
                  target={previa ? '_blank' : undefined}
                  rel="noreferrer"
                >
                  <CalendarCheck />
                  {acao.rotulo}
                </a>
              ) : null}
              {zap && data.bookingUrl ? (
                <a className="sv-botao is-contorno" href={zap} target="_blank" rel="noreferrer">
                  <MessageCircle />
                  WhatsApp
                </a>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {/* ----------------------------------------------------------- sobre */}
      {mostra.sobre ? (
        <section id="sv-sobre" className="sv-secao sv-sobre">
          <div className="sv-largura sv-sobre-grade">
            {site.aboutImageUrl ? (
              <div className="sv-sobre-foto" data-revelar>
                <img src={site.aboutImageUrl} alt="" loading="lazy" />
              </div>
            ) : null}
            <div className="sv-sobre-texto" data-revelar>
              <p className="sv-sobretitulo">Sobre</p>
              <h2 className="sv-titulo">{site.aboutTitle || `Conheça o ${company.name}`}</h2>
              {textoSobre.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* -------------------------------------------------------- serviços */}
      {mostra.servicos ? (
        <section id="sv-servicos" className="sv-secao sv-servicos">
          <div className="sv-largura">
            <header className="sv-secao-cabeca" data-revelar>
              <p className="sv-sobretitulo">Serviços</p>
              <h2 className="sv-titulo">O que fazemos por você</h2>
            </header>

            <div className="sv-grupos">
              {grupos.map((grupo) => (
                <div key={grupo.id} className="sv-grupo" data-revelar>
                  {grupos.length > 1 ? <h3 className="sv-grupo-nome">{grupo.name}</h3> : null}
                  <ul className="sv-servicos-lista">
                    {grupo.servicos.map((s) => {
                      const agendar = linkAgendar(data, s.id);
                      return (
                        <li key={s.id} className="sv-servico">
                          <div className="sv-servico-info">
                            <p className="sv-servico-nome">{s.name}</p>
                            {s.description ? (
                              <p className="sv-servico-desc">{s.description}</p>
                            ) : null}
                            <p className="sv-servico-meta">
                              <Clock aria-hidden="true" />
                              {duracao(s.durationMinutes)}
                            </p>
                          </div>
                          <div className="sv-servico-lado">
                            {site.showPrices && Number(s.price) > 0 ? (
                              <span className="sv-servico-preco">{currency(s.price)}</span>
                            ) : null}
                            {agendar ? (
                              <a
                                className="sv-link-agendar"
                                href={agendar}
                                target={previa ? '_blank' : undefined}
                                rel="noreferrer"
                              >
                                Agendar
                              </a>
                            ) : null}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* ---------------------------------------------------------- equipe */}
      {mostra.equipe ? (
        <section id="sv-equipe" className="sv-secao sv-equipe">
          <div className="sv-largura">
            <header className="sv-secao-cabeca" data-revelar>
              <p className="sv-sobretitulo">Equipe</p>
              <h2 className="sv-titulo">Quem cuida de você</h2>
            </header>
            <div className="sv-equipe-grade">
              {data.professionals.map((p) => (
                <article key={p.id} className="sv-pessoa" data-revelar>
                  <div
                    className="sv-pessoa-foto"
                    style={{ '--sv-cor-pessoa': p.color } as CSSProperties}
                  >
                    {p.avatarUrl ? (
                      <img src={p.avatarUrl} alt="" loading="lazy" />
                    ) : (
                      <span aria-hidden="true">{iniciais(p.name)}</span>
                    )}
                  </div>
                  <h3 className="sv-pessoa-nome">{p.name}</h3>
                  {p.specialties.length ? (
                    <p className="sv-pessoa-esp">{p.specialties.slice(0, 3).join(' · ')}</p>
                  ) : null}
                  {p.bio ? <p className="sv-pessoa-bio">{p.bio}</p> : null}
                  {p.bookingUrl ? (
                    <a
                      className="sv-link-agendar"
                      href={p.bookingUrl}
                      target={previa ? '_blank' : undefined}
                      rel="noreferrer"
                    >
                      Agendar com {p.name.split(' ')[0]}
                    </a>
                  ) : null}
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* --------------------------------------------------------- galeria */}
      {mostra.galeria ? (
        <section id="sv-galeria" className="sv-secao sv-secao-galeria">
          <div className="sv-largura">
            <header className="sv-secao-cabeca" data-revelar>
              <p className="sv-sobretitulo">Galeria</p>
              <h2 className="sv-titulo">Nosso espaço e nosso trabalho</h2>
            </header>
            <div data-revelar>
              <Galeria fotos={data.gallery} />
            </div>
          </div>
        </section>
      ) : null}

      {mostra.antesDepois ? (
        <section id="sv-antes-e-depois" className="sv-secao sv-secao-ad">
          <div className="sv-largura">
            <header className="sv-secao-cabeca" data-revelar>
              <p className="sv-sobretitulo">Resultados</p>
              <h2 className="sv-titulo">Antes e depois</h2>
              <p className="sv-secao-dica">Arraste a linha para comparar.</p>
            </header>
            <div className="sv-ad-grade">
              {data.beforeAfter.map((f) => (
                <div key={f.id} data-revelar>
                  <AntesDepois antes={f.beforeUrl ?? f.url} depois={f.url} legenda={f.caption} />
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* ----------------------------------------------------- depoimentos */}
      {mostra.depoimentos ? (
        <section id="sv-depoimentos" className="sv-secao sv-depoimentos">
          <div className="sv-largura">
            <header className="sv-secao-cabeca" data-revelar>
              <p className="sv-sobretitulo">Depoimentos</p>
              <h2 className="sv-titulo">Quem já veio, conta</h2>
            </header>
            <div className="sv-depoimentos-grade">
              {data.testimonials.map((d) => (
                <figure key={d.id} className="sv-depoimento" data-revelar>
                  <div className="sv-estrelas" aria-label={`${d.rating} de 5 estrelas`}>
                    {Array.from({ length: 5 }, (_, i) => (
                      <Star key={i} className={i < d.rating ? 'is-cheia' : ''} aria-hidden="true" />
                    ))}
                  </div>
                  <blockquote>{d.text}</blockquote>
                  <figcaption>{d.authorName}</figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* ------------------------------------------------------- contato */}
      {mostra.contato ? (
        <section id="sv-contato" className="sv-secao sv-contato">
          <div className="sv-largura sv-contato-grade">
            <div className="sv-contato-info" data-revelar>
              <p className="sv-sobretitulo">Contato</p>
              <h2 className="sv-titulo">Venha nos visitar</h2>

              {endereco ? (
                <p className="sv-contato-linha">
                  <MapPin aria-hidden="true" />
                  <span>{endereco}</span>
                </p>
              ) : null}
              {company.phone ? (
                <a className="sv-contato-linha" href={`tel:${company.phone.replace(/\D/g, '')}`}>
                  <Phone aria-hidden="true" />
                  <span>{company.phone}</span>
                </a>
              ) : null}
              {zap ? (
                <a className="sv-contato-linha" href={zap} target="_blank" rel="noreferrer">
                  <MessageCircle aria-hidden="true" />
                  <span>{company.whatsapp}</span>
                </a>
              ) : null}
              {company.email ? (
                <a className="sv-contato-linha" href={`mailto:${company.email}`}>
                  <Mail aria-hidden="true" />
                  <span>{company.email}</span>
                </a>
              ) : null}

              {data.businessHours.length ? (
                <div className="sv-horarios">
                  <p className="sv-horarios-titulo">Horário de atendimento</p>
                  <dl>
                    {/* Segunda primeiro, domingo no fim: é como a semana do salão é lida. */}
                    {[...data.businessHours]
                      .sort((a, b) => ((a.weekday + 6) % 7) - ((b.weekday + 6) % 7))
                      .map((h) => (
                        <div key={h.weekday} className={h.isClosed ? 'is-fechado' : undefined}>
                          <dt>{weekdayName(h.weekday)}</dt>
                          <dd>{h.isClosed ? 'Fechado' : `${h.opensAt} às ${h.closesAt}`}</dd>
                        </div>
                      ))}
                  </dl>
                </div>
              ) : null}

              {redes.length ? (
                <div className="sv-redes">
                  {redes.map(({ href, rotulo, Icone }) => (
                    <a
                      key={rotulo}
                      href={href as string}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={rotulo}
                    >
                      <Icone />
                    </a>
                  ))}
                </div>
              ) : null}
            </div>

            {endereco ? (
              <div className="sv-mapa" data-revelar>
                <iframe
                  title={`Mapa — ${company.name}`}
                  src={`https://www.google.com/maps?q=${encodeURIComponent(
                    [endereco, company.addressZip].filter(Boolean).join(' '),
                  )}&output=embed`}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* --------------------------------------------------- chamada final */}
      {acao ? (
        <section className="sv-final">
          <div className="sv-largura sv-final-caixa" data-revelar>
            <h2 className="sv-titulo">Reserve o seu momento</h2>
            <p>Escolha o serviço, o dia e o horário. Leva menos de um minuto.</p>
            <a
              className="sv-botao is-claro"
              href={acao.href}
              target={previa ? '_blank' : undefined}
              rel="noreferrer"
            >
              <CalendarCheck />
              {acao.rotulo}
            </a>
          </div>
        </section>
      ) : null}

      <footer className="sv-rodape">
        <div className="sv-largura sv-rodape-faixa">
          <p>
            © {new Date().getFullYear()} {company.name}
          </p>
          <a
            href="https://www.clinistudio.com.br"
            target="_blank"
            rel="noreferrer"
            className="sv-feito"
          >
            Site feito com <strong>CliniStudio</strong>
          </a>
        </div>
      </footer>

      {/* Fora do site, no `body`: dentro do contêiner o botão rolaria junto. */}
      {botaoFlutuante ? createPortal(botaoFlutuante, document.body) : null}
    </div>
  );
}
