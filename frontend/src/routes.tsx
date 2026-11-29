import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { ProtectedRoute, ModuleRoute, SuperAdminRoute } from '@/components/layout/guards';

import { AuthSwitch } from '@/features/auth/AuthSwitch';
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage';
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage';
import { OnboardingPage } from '@/features/onboarding/OnboardingPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { AgendaPage } from '@/features/agenda/AgendaPage';
import { CustomersPage } from '@/features/customers/CustomersPage';
import { CustomerDetailPage } from '@/features/customers/CustomerDetailPage';
import { ServicesPage } from '@/features/services/ServicesPage';
import { ProfessionalsPage } from '@/features/professionals/ProfessionalsPage';
import { ProfessionalDetailPage } from '@/features/professionals/ProfessionalDetailPage';
import { ResourcesPage } from '@/features/resources/ResourcesPage';
import { RentalsPage } from '@/features/rentals/RentalsPage';
import { MyShiftsPage } from '@/features/rentals/MyShiftsPage';
import { FinancialPage } from '@/features/financial/FinancialPage';
import { CommissionsPage } from '@/features/commissions/CommissionsPage';
import { ReportsPage } from '@/features/reports/ReportsPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { AdminOverviewPage } from '@/features/admin/AdminOverviewPage';
import { AdminCompaniesPage } from '@/features/admin/AdminCompaniesPage';
import { AdminPlansPage } from '@/features/admin/AdminPlansPage';
import { NotFoundPage } from '@/features/misc/NotFoundPage';
import { PublicBookingPage } from '@/features/public/PublicBookingPage';
import { PublicAppointmentPage } from '@/features/public/PublicAppointmentPage';
import { LandingPage } from '@/features/landing/LandingPage';
import { PrivacidadePage, TermosPage } from '@/features/landing/LegalPage';
import { DomainSitePage, PublicSitePage } from '@/features/site/PublicSitePage';
import { SiteEditorPage } from '@/features/site/SiteEditorPage';
import { ehDominioProprio } from '@/features/site/dominio';

/** Lido uma vez: o endereço não muda enquanto a página está aberta. */
const DOMINIO_PROPRIO = ehDominioProprio();

/** Leva um link antigo (/e/…, /s/…) para o formato de hoje. */
function EnderecoAntigo({ para }: { para: 'site' | 'agendar' | 'horario' }) {
  const { slug = '', professionalSlug, token } = useParams();
  const destino =
    para === 'site'
      ? `/${slug}`
      : para === 'horario'
        ? `/${slug}/agendamento/${token}`
        : professionalSlug
          ? `/${slug}/agendar/${professionalSlug}`
          : `/${slug}/agendar`;
  return <Navigate to={`${destino}${window.location.search}`} replace />;
}

export function AppRoutes() {
  // No domínio de uma dona só existe o site dela. Login, painel e landing
  // continuam no endereço do CliniStudio.
  if (DOMINIO_PROPRIO) {
    return (
      <Routes>
        <Route path="*" element={<DomainSitePage />} />
      </Routes>
    );
  }

  return (
    <Routes>
      {/* Vitrine do produto. Quem já está logado cai direto no painel. */}
      <Route path="/" element={<LandingPage />} />
      {/* Uma tela só, com o interruptor entre Entrar e Criar conta. Os dois
          endereços continuam existindo para o botão voltar e para os links da
          landing; é o caminho que decide qual metade abre. */}
      <Route path="/login" element={<AuthSwitch />} />
      <Route path="/cadastro" element={<AuthSwitch />} />
      <Route path="/esqueci-a-senha" element={<ForgotPasswordPage />} />

      {/* Documentos do rodapé. Abertos, sem login: quem está decidindo se
          assina precisa ler antes de criar conta. */}
      <Route path="/termos" element={<TermosPage />} />
      <Route path="/privacidade" element={<PrivacidadePage />} />
      {/* O endereço que vai no e-mail: /redefinir-senha?token=... */}
      <Route path="/redefinir-senha" element={<ResetPasswordPage />} />

      {/* Os endereços públicos da empresa, sem login. Ficam no mesmo nível das
          páginas acima, mas o React Router sempre prefere o caminho fixo
          (/login) ao com parâmetro (/:slug) — e o cadastro nunca gera slug
          com nome de página (SLUGS_RESERVADOS, no backend). */}
      {/* O site do espaço; sem site no ar, leva ao agendamento. */}
      <Route path="/:slug" element={<PublicSitePage />} />
      {/* Página de agendamento do espaço inteiro. */}
      <Route path="/:slug/agendar" element={<PublicBookingPage />} />
      {/* Link individual: cada profissional divulga o seu. */}
      <Route path="/:slug/agendar/:professionalSlug" element={<PublicBookingPage />} />
      {/* O horário da própria cliente, pelo link que ela recebeu. */}
      <Route path="/:slug/agendamento/:token" element={<PublicAppointmentPage />} />

      {/* Endereços antigos (/e/ e /s/), que já circulam no Instagram e no
          WhatsApp. Na Vercel o vercel.json já redireciona antes de o app
          carregar; estes cobrem o resto. */}
      <Route path="/s/:slug" element={<EnderecoAntigo para="site" />} />
      <Route path="/e/:slug" element={<EnderecoAntigo para="agendar" />} />
      <Route path="/e/:slug/agendamento/:token" element={<EnderecoAntigo para="horario" />} />
      <Route path="/e/:slug/:professionalSlug" element={<EnderecoAntigo para="agendar" />} />

      <Route element={<ProtectedRoute />}>
        <Route path="/onboarding" element={<OnboardingPage />} />

        <Route path="/app" element={<AppLayout />}>
          <Route index element={<DashboardPage />} />

          <Route element={<ModuleRoute module="appointments" permission="appointments:view" />}>
            <Route path="agenda" element={<AgendaPage />} />
          </Route>

          <Route element={<ModuleRoute module="customers" permission="customers:view" />}>
            <Route path="clientes" element={<CustomersPage />} />
            <Route path="clientes/:id" element={<CustomerDetailPage />} />
          </Route>

          <Route element={<ModuleRoute module="services" permission="services:view" />}>
            <Route path="servicos" element={<ServicesPage />} />
          </Route>

          <Route element={<ModuleRoute module="professionals" permission="professionals:view" />}>
            <Route path="profissionais" element={<ProfessionalsPage />} />
            <Route path="profissionais/:id" element={<ProfessionalDetailPage />} />
          </Route>

          <Route element={<ModuleRoute module="resources" permission="resources:view" />}>
            <Route path="recursos" element={<ResourcesPage />} />
          </Route>

          {/* As duas telas do aluguel têm donos diferentes: a visão do espaço é
              de quem administra, e "meus turnos" é o extrato da locatária. */}
          <Route element={<ModuleRoute module="rentals" permission="rentals:view" />}>
            <Route path="alugueis" element={<RentalsPage />} />
          </Route>

          <Route element={<ModuleRoute module="rentals" permission="rentals:view_own" />}>
            <Route path="meus-turnos" element={<MyShiftsPage />} />
          </Route>

          <Route element={<ModuleRoute module="financial" permission="financial:view" />}>
            <Route path="financeiro" element={<FinancialPage />} />
          </Route>

          <Route element={<ModuleRoute module="commissions" permission="commissions:view" />}>
            <Route path="comissoes" element={<CommissionsPage />} />
          </Route>

          <Route element={<ModuleRoute module="reports" permission="reports:view" />}>
            <Route path="relatorios" element={<ReportsPage />} />
          </Route>

          <Route element={<ModuleRoute module="site" permission="settings:manage" />}>
            <Route path="site" element={<SiteEditorPage />} />
          </Route>

          <Route path="configuracoes" element={<SettingsPage />} />
        </Route>

        <Route element={<SuperAdminRoute />}>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminOverviewPage />} />
            <Route path="empresas" element={<AdminCompaniesPage />} />
            <Route path="planos" element={<AdminPlansPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
