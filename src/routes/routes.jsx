/**
 * Auth verification
 */
import WithAuth from "lib/withAuth";
import JourneySwitch from "lib/chooseJourney";

/**
 * Pages
 */
import Login from "pages/Login";
import LoginCallback from "pages/Login/LoginCallback";
import ScreeningList from "pages/ScreeningList";
import Screening from "pages/Screening";
import DrugDashboard from "pages/DrugDashboard";
import Reports from "pages/Reports";
import InterventionList from "pages/InterventionList";
import UserProfilePage from "pages/UserProfile/UserProfilePage";
import { PasswordPage } from "pages/Password/PasswordPage";
import Conciliation from "pages/Conciliation";
import UserAdmin from "pages/UserAdmin";
import { OutpatientPrioritizationPage } from "pages/OutpatientPrioritization/OutpatientPrioritizationPage";
import Prioritization from "pages/Prioritization";
import ClinicalNotes from "pages/Screening/ClinicalNotes";
import { AdmissionPrescriptionPage } from "pages/AdmissionPrescription/AdmissionPrescription";
import { PrescriptionTestCasePage } from "pages/PrescriptionTestCase/PrescriptionTestCase";
import Summary from "pages/Summary";
import SummarySearch from "pages/Summary/SummarySearch";
import SupportCenter from "pages/SupportCenter";
import SwitchSchema from "pages/SwitchSchema";
import CustomForms from "pages/CustomForms/CustomForms";
import CustomFormEditorPage from "pages/CustomForms/CustomFormEditorPage";
import MemoryListPage from "pages/Memory/MemoryListPage";
import MemoryEditorPage from "pages/Memory/MemoryEditorPage";
import TrainingCentral from "pages/TrainingCentral";
import { CertificateValidationPage } from "pages/CertificateValidation/CertificateValidationPage";
import { GetnameValidationPage } from "pages/GetnameValidation/GetnameValidationPage";
import { SegmentDraftPage } from "pages/SegmentDraft/SegmentDraftPage";
import TrainingPlayer from "pages/TrainingPlayer";
import { KnowledgeBasePage } from "pages/KnowledgeBase/KnowledgeBasePage";
import { KnowledgeBaseArticlePage } from "pages/KnowledgeBase/KnowledgeBaseArticlePage";
import { NewsPage } from "pages/News/NewsPage";
import { InfectionControlPage } from "pages/InfectionControl/InfectionControl";
import { InfectionControlListPage } from "pages/InfectionControlList/InfectionControlList";

import AdminTag from "pages/Admin/Tag";

import AdminExam from "pages/Admin/Exam";
import AdminProtocol from "pages/Admin/Protocol";
import AdminProtocolEditor from "pages/Admin/Protocol/ProtocolEditor";

import PatientDayReport from "pages/Reports/PatientDayReport";
import PrescriptionReport from "pages/Reports/PrescriptionReport";
import InterventionReport from "pages/Reports/InterventionReport";
import PrescriptionAuditReport from "pages/Reports/PrescriptionAuditReport";
import EconomyReport from "pages/Reports/EconomyReport";
import EconomyConsolidatedReport from "pages/Reports/EconomyConsolidatedReport";
import { InterventionConsolidatedReportPage } from "pages/Reports/InterventionConsolidatedReport/InterventionConsolidatedReport";
import { InfectionControlConsolidatedReportPage } from "pages/Reports/InfectionControlConsolidatedReport/InfectionControlConsolidatedReport";
import FileReport from "pages/Reports/FileReport";
import PatientDayConsolidatedReport from "pages/Reports/PatientDayConsolidatedReport";
import PrescriptionConsolidatedReport from "pages/Reports/PrescriptionConsolidatedReport";

import RegulationPrioritization from "pages/Regulation/Prioritization";
import Regulation from "pages/Regulation/Regulation";
import RegulationIndicatorsPanelReport from "pages/Regulation/IndicatorsPanelReport";

const routes = [
  {
    exact: true,
    path: "/login",
    element: <WithAuth component={Login} isLoginPage={true} />,
  },
  {
    exact: true,
    path: "/login/noharm",
    element: (
      <WithAuth component={Login} isLoginPage={true} forceSchema="hsc_test" />
    ),
  },
  {
    exact: true,
    path: "/login/:schema",
    element: <WithAuth component={Login} isLoginPage={true} />,
  },

  {
    exact: true,
    path: "/reset/:token",
    element: <WithAuth component={PasswordPage} isLogoutPage={true} />,
  },
  {
    exact: true,
    path: "/login-callback/:schema",
    element: <WithAuth component={LoginCallback} isLoginPage={true} />,
  },

  // public: printed on every training certificate, so this path is frozen -
  // renaming it strands the certificates already issued
  {
    exact: true,
    path: "/validar-certificado",
    element: (
      <WithAuth component={CertificateValidationPage} isPublicPage={true} />
    ),
  },
  {
    exact: true,
    path: "/validar-certificado/:code",
    element: (
      <WithAuth component={CertificateValidationPage} isPublicPage={true} />
    ),
  },
  // public: the link generated in the admin (Integration Config > Getname)
  // points here (/validar-getname#<token>), so this path is a contract with
  // noharm-ai/admin. The token is in the fragment: see hooks/useLinkToken
  {
    exact: true,
    path: "/validar-getname",
    element: (
      <WithAuth component={GetnameValidationPage} isPublicPage={true} />
    ),
  },
  // links handed out before the token moved to the fragment
  {
    exact: true,
    path: "/validar-getname/:token",
    element: (
      <WithAuth component={GetnameValidationPage} isPublicPage={true} />
    ),
  },
  // public: the link generated in the admin (Segmentos > Link para o hospital)
  // points here (/configurar-segmentos#<token>), so this path is a contract
  // with noharm-ai/admin
  {
    exact: true,
    path: "/configurar-segmentos",
    element: <WithAuth component={SegmentDraftPage} isPublicPage={true} />,
  },
  {
    exact: true,
    path: "/",
    element: <WithAuth component={JourneySwitch} />,
  },
  {
    exact: true,
    path: "/priorizacao/prescricoes",
    element: (
      <WithAuth component={ScreeningList} prioritizationType={"prescription"} />
    ),
  },
  {
    exact: true,
    path: "/priorizacao/pacientes",
    element: (
      <WithAuth component={ScreeningList} prioritizationType={"patient"} />
    ),
  },
  {
    exact: true,
    path: "/priorizacao/conciliacoes",
    element: (
      <WithAuth component={ScreeningList} prioritizationType={"conciliation"} />
    ),
  },
  {
    exact: true,
    path: "/prescricao/:slug",
    element: <WithAuth component={Screening} />,
  },
  {
    exact: true,
    path: "/conciliacao/:slug",
    element: <WithAuth component={Conciliation} />,
  },
  {
    exact: true,
    path: "/prescricao/evolucao/:admissionNumber",
    element: <WithAuth component={ClinicalNotes} />,
  },
  {
    exact: true,
    path: "/prescricao/atendimento/:admissionNumber",
    element: <WithAuth component={AdmissionPrescriptionPage} />,
  },
  {
    exact: true,
    path: "/medicamentos",
    element: <WithAuth component={DrugDashboard} />,
  },
  {
    exact: true,
    path: "/medicamentos/:idSegment",
    element: <WithAuth component={DrugDashboard} />,
  },
  {
    exact: true,
    path: "/medicamentos/:idSegment/:idDrug/:slug",
    element: <WithAuth component={DrugDashboard} />,
  },
  {
    exact: true,
    path: "/medicamentos/:idSegment/:idDrug/:slug/:dose/:frequency",
    element: <WithAuth component={DrugDashboard} />,
  },
  {
    exact: true,
    path: "/painel-medicamentos",
    element: <WithAuth component={DrugDashboard} />,
  },
  {
    exact: true,
    path: "/painel-medicamentos/:idSegment",
    element: <WithAuth component={DrugDashboard} />,
  },
  {
    exact: true,
    path: "/painel-medicamentos/:idSegment/:idDrug/:slug",
    element: <WithAuth component={DrugDashboard} />,
  },
  {
    exact: true,
    path: "/painel-medicamentos/:idSegment/:idDrug/:slug/:dose/:frequency",
    element: <WithAuth component={DrugDashboard} />,
  },
  {
    exact: true,
    path: "/relatorios",
    element: <WithAuth component={Reports} />,
  },
  {
    exact: true,
    path: "/intervencoes",
    element: <WithAuth component={InterventionList} />,
  },
  {
    exact: true,
    path: "/configuracoes/usuario",
    element: <WithAuth component={UserProfilePage} />,
  },
  {
    exact: true,
    path: "/configuracoes/administracao",
    element: <WithAuth component={UserAdmin} />,
  },
  {
    exact: true,
    path: "/configuracoes/forms-personalizados",
    element: <WithAuth component={CustomForms} />,
  },
  {
    exact: true,
    path: "/configuracoes/forms-personalizados/:id",
    element: <WithAuth component={CustomFormEditorPage} />,
  },
  {
    exact: true,
    path: "/configuracoes/memoria",
    element: <WithAuth component={MemoryListPage} />,
  },
  {
    exact: true,
    path: "/configuracoes/memoria/:id",
    element: <WithAuth component={MemoryEditorPage} />,
  },
  {
    exact: true,
    path: "/priorizacao/pacientes/cards",
    element: (
      <WithAuth component={Prioritization} prioritizationType={"patient"} />
    ),
  },
  {
    exact: true,
    path: "/priorizacao/pacientes/cards/:startDate",
    element: (
      <WithAuth component={Prioritization} prioritizationType={"patient"} />
    ),
  },
  {
    exact: true,
    path: "/priorizacao/pacientes/:startDate",
    element: (
      <WithAuth component={ScreeningList} prioritizationType={"patient"} />
    ),
  },
  {
    exact: true,
    path: "/priorizacao/prescricoes/:startDate",
    element: (
      <WithAuth component={ScreeningList} prioritizationType={"prescription"} />
    ),
  },
  {
    exact: true,
    path: "/priorizacao/conciliacoes/:startDate",
    element: (
      <WithAuth component={ScreeningList} prioritizationType={"conciliation"} />
    ),
  },
  {
    exact: true,
    path: "/pacientes",
    element: <WithAuth component={OutpatientPrioritizationPage} />,
  },
  {
    exact: true,
    path: "/pacientes-ambulatoriais",
    element: <WithAuth component={OutpatientPrioritizationPage} />,
  },
  {
    exact: true,
    path: "/sumario-alta",
    element: <WithAuth component={SummarySearch} />,
  },
  {
    exact: true,
    path: "/switch-schema",
    element: <WithAuth component={SwitchSchema} />,
  },
  {
    exact: true,
    path: "/sumario-alta/:admissionNumber",
    element: <WithAuth component={Summary} />,
  },
  {
    exact: true,
    path: "/sumario-alta/:admissionNumber/mock",
    element: <WithAuth component={Summary} mock={true} />,
  },
  {
    exact: true,
    path: "/suporte",
    element: <WithAuth component={SupportCenter} />,
  },
  {
    exact: true,
    path: "/treinamento",
    element: <WithAuth component={TrainingCentral} />,
  },
  {
    exact: true,
    path: "/treinamento/:id",
    element: <WithAuth component={TrainingPlayer} />,
  },
  {
    exact: true,
    path: "/treinamento/:id/aula/:lessonId",
    element: <WithAuth component={TrainingPlayer} />,
  },
  {
    exact: true,
    path: "/base-de-conhecimento",
    element: <WithAuth component={KnowledgeBasePage} />,
  },
  {
    exact: true,
    path: "/base-de-conhecimento/:id",
    element: <WithAuth component={KnowledgeBaseArticlePage} />,
  },
  {
    exact: true,
    path: "/novidades",
    element: <WithAuth component={NewsPage} />,
  },
  {
    exact: true,
    path: "/controle-infeccao",
    element: <WithAuth component={InfectionControlListPage} />,
  },
  {
    exact: true,
    path: "/controle-infeccao/:admissionNumber",
    element: <WithAuth component={InfectionControlPage} />,
  },
  {
    exact: true,
    path: "/admin/exames",
    element: <WithAuth component={AdminExam} />,
  },
  {
    exact: true,
    path: "/admin/tags",
    element: <WithAuth component={AdminTag} />,
  },
  {
    exact: true,
    path: "/admin/protocolos",
    element: <WithAuth component={AdminProtocol} />,
  },
  {
    exact: true,
    path: "/admin/protocolos/:id",
    element: <WithAuth component={AdminProtocolEditor} />,
  },
  {
    exact: true,
    path: "/prescricao-teste",
    element: <WithAuth component={PrescriptionTestCasePage} />,
  },
  {
    exact: true,
    path: "/relatorios/pacientes-dia",
    element: <WithAuth component={PatientDayReport} />,
  },
  {
    exact: true,
    path: "/relatorios/consolidado/pacientes-dia",
    element: <WithAuth component={PatientDayConsolidatedReport} />,
  },
  {
    exact: true,
    path: "/relatorios/consolidado/prescricoes",
    element: <WithAuth component={PrescriptionConsolidatedReport} />,
  },
  {
    exact: true,
    path: "/relatorios/prescricoes",
    element: <WithAuth component={PrescriptionReport} />,
  },
  {
    exact: true,
    path: "/relatorios/intervencoes",
    element: <WithAuth component={InterventionReport} />,
  },
  {
    exact: true,
    path: "/relatorios/audit",
    element: <WithAuth component={PrescriptionAuditReport} />,
  },
  {
    exact: true,
    path: "/relatorios/economia",
    element: <WithAuth component={EconomyReport} />,
  },
  {
    exact: true,
    path: "/relatorios/consolidado/economia",
    element: <WithAuth component={EconomyConsolidatedReport} />,
  },
  {
    exact: true,
    path: "/relatorios/consolidado/intervencoes",
    element: <WithAuth component={InterventionConsolidatedReportPage} />,
  },
  {
    exact: true,
    path: "/relatorios/consolidado/controle-infeccao",
    element: <WithAuth component={InfectionControlConsolidatedReportPage} />,
  },

  {
    exact: true,
    path: "/relatorios/regulacao/painel-indicadores",
    element: <WithAuth component={RegulationIndicatorsPanelReport} />,
  },
  {
    exact: true,
    path: "/relatorios/arquivo/:type/:id_report/:filename",
    element: <WithAuth component={FileReport} />,
  },
  {
    exact: true,
    path: "/regulacao",
    element: <WithAuth component={RegulationPrioritization} />,
  },
  {
    exact: true,
    path: "/regulacao/:id",
    element: <WithAuth component={Regulation} />,
  },
];

export default routes;
