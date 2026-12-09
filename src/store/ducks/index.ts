import { combineReducers } from "redux";

import { appReducer } from "features/app/AppSlice";
import authReducer from "./auth";
import { userReducer } from "features/user/UserSlice";
import { segmentsReducer } from "features/segments/SegmentsSlice";
import interventionReducer from "./intervention";
import prescriptionsReducer from "./prescriptions";
import prescriptionDrugsReducer from "./prescriptionDrugs";
import clinicalNotesReducer from "./clinicalNotes";
import drugUnitConversionSlice from "features/drugs/DrugUnitConversion/DrugUnitConversionSlice";
import { drugFormStatusReducer } from "features/drugs/DrugFormStatus/DrugFormStatusSlice";
import lists from "features/lists/ListsSlice";
import serverActionsSlice from "features/serverActions/ServerActionsSlice";
import summaryReducer from "features/summary/SummarySlice";
import { memoryTextReducer } from "features/memory/MemoryText/MemoryTextSlice";
import memoryDraftSlice from "features/memory/MemoryDraft/MemoryDraftSlice";
import { memoryFilterReducer } from "features/memory/MemoryFilter/MemoryFilterSlice";
import memoryCustomFormsSlice from "features/memory/CustomForms/CustomFormsSlice";
import memoryListSlice from "features/memory/MemoryList/MemoryListSlice";
import scoreWizardSlice from "features/outliers/ScoreWizard/ScoreWizardSlice";
import prescriptionSlice from "features/prescription/PrescriptionSlice";
import preferencesSlice from "features/preferences/PreferencesSlice";
import drugAttributesFormSlice from "features/drugs/DrugAttributesForm/DrugAttributesFormSlice";
import supportSlice from "features/support/SupportSlice";
import interventionOutcomeSlice from "features/intervention/InterventionOutcome/InterventionOutcomeSlice";
import multipleOutcomeSlice from "features/intervention/MultipleOutcome/MultipleOutcomeSlice";
import userAdminSlice from "features/userAdmin/UserAdminSlice";
import examModalSlice from "features/exams/ExamModal/ExamModalSlice";
import examFormSlice from "features/exams/ExamForm/ExamFormSlice";
import { cultureReducer } from "features/culture/CultureSlice";
import switchSchemaSlice from "features/switchSchema/SwitchSchemaSlice";
import drugDashboardSlice from "features/drugs/DrugDashboard/DrugDashboardSlice";
import drugRemoveOutlierSlice from "features/drugs/DrugRemoveOutlier/DrugRemoveOutlierSlice";
import drugGeneratePrescriptionHistorySlice from "features/drugs/DrugGeneratePrescriptionHistory/DrugGeneratePrescriptionHistorySlice";
import drugGenerateScoreSlice from "features/drugs/DrugGenerateScore/DrugGenerateScoreSlice";
import drugSubstanceSlice from "features/drugs/DrugSubstance/DrugSubstanceSlice";
import { userProfileReducer } from "features/user/UserProfile/UserProfileSlice";
import { patientFormReducer } from "features/patients/PatientForm/PatientFormSlice";
import { passwordReducer } from "features/password/PasswordSlice";
import { drugsReducer } from "features/drugs/DrugsSlice";

import adminIntegration from "features/admin/Integration/IntegrationSlice";
import adminExam from "features/admin/Exam/ExamSlice";
import adminSubstanceForm from "features/admin/Substance/SubstanceFormSlice";
import { drugReferenceDrawerReducer } from "features/admin/DrugReferenceDrawer/DrugReferenceDrawerSlice";
import adminTag from "features/admin/Tag/TagSlice";
import adminProtocol from "features/admin/Protocol/ProtocolSlice";
import adminExamForm from "features/admin/Exam/ExamForm/ExamFormSlice";

import { outpatientPrioritizationReducer } from "features/outpatient/OutpatientPrioritization/OutpatientPrioritizationSlice";
import notificationsSlice from "features/notifications/NotificationsSlice";
import trainingCentralSlice from "features/training/TrainingCentralSlice";
import trainingOverviewSlice from "features/training/TrainingOverviewSlice";
import trainingPlayerSlice from "features/training/TrainingPlayerSlice";
import { knowledgeBaseReducer } from "features/knowledgeBase/KnowledgeBaseSlice";
import { helpModeReducer } from "features/knowledgeBase/HelpMode/HelpModeSlice";
import { appVersionReducer } from "features/appVersion/AppVersionSlice";
import { newsReducer } from "features/news/NewsSlice";
import { infectionControlReducer } from "features/infectionControl/InfectionControlSlice";
import { interventionFormReducer } from "features/intervention/InterventionForm/InterventionFormSlice";
import { infectionControlListReducer } from "features/infectionControl/InfectionControlListSlice";
import { infectionControlScreeningStatusReducer } from "features/infectionControl/ScreeningStatus/ScreeningStatusSlice";
import clinicalNotesMultiSlice from "features/clinicalNotes/ClinicalNotesSlice";
import { navigationSoapNoteReducer } from "features/clinicalNotes/NavigationSoapNote/NavigationSoapNoteSlice";
import { digitalSignatureReducer } from "features/clinicalNotes/DigitalSignature/DigitalSignatureSlice";

import regulationPrioritizationSlice from "features/regulation/Prioritization/PrioritizationSlice";
import regulationSlice from "features/regulation/Regulation/RegulationSlice";
import regulationFormSlice from "features/regulation/RegulationForm/RegulationFormSlice";
import regulationAttributeSlice from "features/regulation/RegulationAttribute/RegulationAttributeSlice";
import regulationIndicatorsPanelReportSlice from "src/features/regulation/IndicatorsPanelReport/IndicatorsPanelReportSlice";

import reports from "features/reports/ReportsSlice";
import reportPatientDayReport from "features/reports/PatientDayReport/PatientDayReportSlice";
import reportPatientDayConsolidatedReport from "features/reports/PatientDayConsolidatedReport/PatientDayConsolidatedReportSlice";
import reportPrescriptionConsolidatedReport from "features/reports/PrescriptionConsolidatedReport/PrescriptionConsolidatedReportSlice";
import reportPrescriptionReport from "features/reports/PrescriptionReport/PrescriptionReportSlice";
import reportInterventionReport from "features/reports/InterventionReport/InterventionReportSlice";
import reportPrescriptionAuditReport from "features/reports/PrescriptionAuditReport/PrescriptionAuditReportSlice";
import reportEconomyReport from "features/reports/EconomyReport/EconomyReportSlice";
import reportEconomyConsolidatedReport from "features/reports/EconomyConsolidatedReport/EconomyConsolidatedReportSlice";
import { interventionConsolidatedReportReducer } from "features/reports/InterventionConsolidatedReport/InterventionConsolidatedReportSlice";
import { infectionControlConsolidatedReportReducer } from "features/reports/InfectionControlConsolidatedReport/InfectionControlConsolidatedReportSlice";
import { cultureReportReducer } from "features/reports/CultureReport/CultureReportSlice";
import { drugHistoryReportReducer } from "features/reports/DrugHistoryReport/DrugHistoryReportSlice";
import { prescriptionHistoryReportReducer } from "features/reports/PrescriptionHistoryReport/PrescriptionHistoryReportSlice";
import { alertListReportReducer } from "features/reports/AlertListReport/AlertListReportSlice";
import { examsRawSearchReportReducer } from "features/reports/ExamsRawSearchReport/ExamsRawSearchReportSlice";
import reportPatientObservationReport from "features/reports/PatientObservationReport/PatientObservationReportSlice";
import reportCheckedIndexReport from "features/reports/CheckedIndexReport/CheckedIndexReportSlice";

const adminReducers = combineReducers({
  integration: adminIntegration,
  exam: adminExam,
  examForm: adminExamForm,
  substanceForm: adminSubstanceForm,
  drugReferenceDrawer: drugReferenceDrawerReducer,
  tag: adminTag,
  protocol: adminProtocol,
});

const regulationReducers = combineReducers({
  prioritization: regulationPrioritizationSlice,
  regulation: regulationSlice,
  regulationForm: regulationFormSlice,
  regulationAttribute: regulationAttributeSlice,
  indicatorsPanelReport: regulationIndicatorsPanelReportSlice,
});

const reportReducers = combineReducers({
  patientDay: reportPatientDayReport,
  patientDayConsolidated: reportPatientDayConsolidatedReport,
  prescriptionConsolidated: reportPrescriptionConsolidatedReport,
  prescription: reportPrescriptionReport,
  intervention: reportInterventionReport,
  prescriptionAudit: reportPrescriptionAuditReport,
  economy: reportEconomyReport,
  economyConsolidated: reportEconomyConsolidatedReport,
  interventionConsolidated: interventionConsolidatedReportReducer,
  infectionControlConsolidated: infectionControlConsolidatedReportReducer,
  culture: cultureReportReducer,
  drugHistory: drugHistoryReportReducer,
  prescriptionHistory: prescriptionHistoryReportReducer,
  examsRawSearch: examsRawSearchReportReducer,
  patientObservation: reportPatientObservationReport,
  checkedIndex: reportCheckedIndexReport,
  alertList: alertListReportReducer,
  reports: reports,
});

const rootReducer = combineReducers({
  admin: adminReducers,
  reportsArea: reportReducers,
  regulation: regulationReducers,
  app: appReducer,
  auth: authReducer,
  user: userReducer,
  drugs: drugsReducer,
  segments: segmentsReducer,
  intervention: interventionReducer,
  prescriptions: prescriptionsReducer,
  prescriptionDrugs: prescriptionDrugsReducer,
  memoryText: memoryTextReducer,
  memoryDraft: memoryDraftSlice,
  memoryFilter: memoryFilterReducer,
  memoryCustomForms: memoryCustomFormsSlice,
  memoryList: memoryListSlice,
  clinicalNotes: clinicalNotesReducer,
  clinicalNotesMulti: clinicalNotesMultiSlice,
  navigationSoapNote: navigationSoapNoteReducer,
  digitalSignature: digitalSignatureReducer,
  drugUnitConversion: drugUnitConversionSlice,
  drugFormStatus: drugFormStatusReducer,
  lists: lists,
  serverActions: serverActionsSlice,
  summary: summaryReducer,
  scoreWizard: scoreWizardSlice,
  prescriptionv2: prescriptionSlice,
  preferences: preferencesSlice,
  drugAttributesForm: drugAttributesFormSlice,
  support: supportSlice,
  interventionOutcome: interventionOutcomeSlice,
  multipleInterventionOutcome: multipleOutcomeSlice,
  interventionForm: interventionFormReducer,
  userAdmin: userAdminSlice,
  examsModal: examModalSlice,
  examsForm: examFormSlice,
  cultures: cultureReducer,
  switchSchema: switchSchemaSlice,
  drugDashboard: drugDashboardSlice,
  drugRemoveOutlier: drugRemoveOutlierSlice,
  drugGeneratePrescriptionHistory: drugGeneratePrescriptionHistorySlice,
  drugGenerateScore: drugGenerateScoreSlice,
  drugSubstance: drugSubstanceSlice,
  outpatient: outpatientPrioritizationReducer,
  userProfile: userProfileReducer,
  patientForm: patientFormReducer,
  password: passwordReducer,
  notifications: notificationsSlice,
  trainingCentral: trainingCentralSlice,
  trainingOverview: trainingOverviewSlice,
  trainingPlayer: trainingPlayerSlice,
  knowledgeBase: knowledgeBaseReducer,
  news: newsReducer,
  infectionControl: infectionControlReducer,
  infectionControlList: infectionControlListReducer,
  infectionControlScreeningStatus: infectionControlScreeningStatusReducer,
  helpMode: helpModeReducer,
  appVersion: appVersionReducer,
});

export default rootReducer;
