export const trackReport = (
  trackedReport: TrackedReport,
  details: any = {},
) => {
  track(CustomEvent.REPORT_ACCESS, {
    custom_event: trackedReport,
    ...details,
  });
};

export const trackPrescriptionAction = (
  trackedAction: TrackedPrescriptionAction,
  details: any = {},
) => {
  track(CustomEvent.PRESCRIPTION_ACTION, {
    custom_event: trackedAction,
    ...details,
  });
};

export const trackInterventionAction = (
  trackedAction: TrackedInterventionAction,
  details: any = {},
) => {
  track(CustomEvent.INTERVENTION_ACTION, {
    custom_event: trackedAction,
    ...details,
  });
};

export const trackInterventionOutcomeAction = (
  trackedAction: TrackedInterventionOutcomeAction,
  details: any = {},
) => {
  track(CustomEvent.INTERVENTION_OUTCOME_ACTION, {
    custom_event: trackedAction,
    ...details,
  });
};

export const trackPrescriptionPrioritizationAction = (
  trackedAction: TrackedPrescriptionPrioritizationAction,
  details: any = {},
) => {
  track(CustomEvent.PRESCRIPTION_PRIORITIZATION_ACTION, {
    custom_event: trackedAction,
    ...details,
  });
};

export const trackCustomReportAction = (
  trackedAction: TrackedCustomReportAction,
  details: any = {},
) => {
  track(CustomEvent.CUSTOM_REPORT_ACTION, {
    custom_event: trackedAction,
    ...details,
  });
};

export const trackSupportAction = (
  trackedAction: TrackedSupportAction,
  details: any = {},
) => {
  track(CustomEvent.SUPPORT_ACTION, {
    custom_event: trackedAction,
    ...details,
  });
};

export const trackKnowledgeBaseAction = (
  trackedAction: TrackedKnowledgeBaseAction,
  details: any = {},
) => {
  track(CustomEvent.KNOWLEDGE_BASE_ACTION, {
    custom_event: trackedAction,
    ...details,
  });
};

export const trackInfectionControlAction = (
  trackedAction: TrackedInfectionControlAction,
  details: any = {},
) => {
  track(CustomEvent.INFECTION_CONTROL_ACTION, {
    custom_event: trackedAction,
    ...details,
  });
};

const track = (customEvent: CustomEvent, details: any = {}) => {
  if (!(window as any).cwr) {
    console.log("tracking error: cwr undefined");
    return;
  }

  console.debug(`track: ${customEvent}`, details);

  (window as any).cwr("recordEvent", {
    type: customEvent,
    data: details,
  });
};

enum CustomEvent {
  REPORT_ACCESS = "ReportAccess", // access to a report
  PRESCRIPTION_ACTION = "PrescriptionAction", // ex. action in screening prescription
  PRESCRIPTION_PRIORITIZATION_ACTION = "PrescriptionPrioritizationAction", // ex. action in prescription prioritization
  INTERVENTION_ACTION = "InterventionAction", // action in intervention form
  INTERVENTION_OUTCOME_ACTION = "InterventionOutcomeAction", // action in intervention outcome form
  CUSTOM_REPORT_ACTION = "CustomReportAction", // action in custom report
  SUPPORT_ACTION = "SupportAction", // action in support drawer
  KNOWLEDGE_BASE_ACTION = "KnowledgeBaseAction", // knowledge base and help mode
  INFECTION_CONTROL_ACTION = "InfectionControlAction", // infection control worklist and patient page
}

export enum TrackedReport {
  CULTURES = "culturas",
  PRESCRIPTION_EVENT_HISTORY = "historico-eventos-prescricao",
  PATIENT_OBSERVATION_HISTORY = "historico-anotacoes-paciente",
  ANTIMICROBIAL_HISTORY = "historico-antimicrobiano",
  CUSTOM = "customizado",

  PATIENT_DAY = "paciente-dia",
  PATIENT_DAY_YEARLY = "paciente-dia-anual",
  PRESCRIPTIONS = "prescricoes",
  PRESCRIPTIONS_YEARLY = "prescricoes-anual",
  INTERVENTIONS = "intervencoes",
  INTERVENTIONS_YEARLY = "intervencoes-anual",
  PRESCRIPTION_AUDIT = "auditoria-prescricoes",
  ECONOMY = "farmacoeconomia",
  ECONOMY_YEARLY = "farmacoeconomia-anual",
  INFECTION_CONTROL = "controle-infeccao",
  PEC_INDICATORS_PANEL = "pec-painel-indicadores",
}

export enum TrackedPrescriptionAction {
  TAB_ADMISSION = "aba-atendimento",
  TAB_NOTES = "aba-anotacoes",
  TAB_MARKER = "aba-marcadores",
  TAB_PROTOCOL = "aba-protocolos",
  TAB_REPORTS = "aba-relatorios",
  TAB_DRUGS = "aba-medicamentos",
  TAB_PROCEDURES = "aba-procedimentos",
  TAB_SOLUTIONS = "aba-solucoes",
  TAB_DIET = "aba-dietas",
  TAB_INTERVENTIONS = "aba-intervencoes",
  SHOW_EXAMS = "abrir-exames",
  SHOW_CLINICAL_NOTES = "abrir-evolucoes",
  SHOW_ALERTS_MODAL = "abrir-modal-alertas",
  SHOW_EXTRA_INFO = "abrir-ver-mais",
  RECALCULATE_PRESCRIPTION = "recalcular-prescricao",
  EDIT_PATIENT = "editar-paciente",
  OPEN_CONCILIATION = "abrir-conciliacao",
  OPEN_PEP = "abrir_pep",
  OPEN_AGG_PRESCRIPTION = "abrir-prescricao-paciente-dia",
  ORDER_PRESCRIPTIONS = "ordernar-prescricoes",
  ORDER_DRUGS = "ordenar-medicamentos",
  COMPARE_DAYS = "comparar-vigencias",
  CONDENSED_LIST = "lista-condensada",
  ALERT_PERSPECTIVE = "perspectiva-alertas",
  MULTIPLE_SELECTION = "ativar-selecao-multipla",
  MULTIPLE_INTERVENTION = "enviar-intervencao-multipla",
  FILTER = "filtrar-medicamentos",
  EXPAND_ROW = "expandir-linha-medicamento",
  EXPAND_ALL = "expandir-todos",
  EXPAND_DATE_GROUP = "expandir-vigencia",
  EXPAND_PRESCRIPTION = "expandir-prescricao",
  EXPAND_SOLUTION_CALCULATOR = "expandir-calculadora-solucao",
  KEYBOARD_NAVIGATION = "navegacao-teclado",
  SHOW_LEAFLET = "abrir-bulario",
  SHOW_PERIOD = "abrir-periodo-uso",
  ADD_DRUG = "adicionar-medicamento",
  ADD_DRUG_INDIVIDUAL = "adicionar-medicamento-individual",
  COPY_CONCILIATION = "copiar-conciliacao",
  CLICK_CHECK = "checar",
  CLICK_CHECK_INDIVIDUAL = "checar-individual",
  CLICK_UNCHECK_INDIVIDUAL = "deschecar-individual",
  CLICK_SHOW_INDIVIDUAL = "abrir-prescricao-individual",
  CLICK_COPY_DRUGS_INDIVIDUAL = "copiar-medicamentos-prescricao-individual",
  CLICK_REVIEW = "revisar",
  CLICK_CLINICAL_NOTES_FORM = "abrir-form-evolucao",
  CLICK_ALERT_FORM = "abrir-form-alerta",
  CLICK_CLOSE = "fechar-prescricao",
  CLICK_FLOAT_MENU = "click-menu-flutuante",
  CLICK_INTERVENTION = "abrir-intervencao",
  CLICK_PATIENT_INTERVENTION = "abrir-intervencao-paciente",
  CLICK_DRUG_NOTES = "abrir-anotacao-medicamento",
  CLICK_INTERVENTION_OUTCOME = "desfecho-intervencao",
  CLICK_ALERT_HANDLING = "abrir-manejo",
  OPEN_DISCHARGE_SUMMARY = "abrir-sumario-alta",
  CLICK_CHECK_HISTORY = "abrir-historico-checagem",
  CLICK_DRUG_UNIT_CONVERSION = "abrir-conversao-unidade",
  NAVIGATE_PATIENT = "navegar-paciente",
  OPEN_INFECTION_CONTROL = "abrir-controle-infeccao",
  OPEN_INFECTION_CONTROL_STATUS = "abrir-status-controle-infeccao",
}

export enum TrackedInterventionAction {
  ENABLE_RAM = "ativar-ram",
  ENABLE_TRANSCRIPTION = "ativar-transcricao",
  CLICK_NARANJO = "click-naranjo",
  SAVE_DEFAULT_TEXT = "salvar-texto-padrao",
  LOAD_DEFAULT_TEXT = "aplicar-texto-padrao",
  DEFAULT_TEXT_VARIABLE = "variavel-texto-padrao",
  CLICK_SAVE = "click-salvar",
}

export enum TrackedInterventionOutcomeAction {
  MULTIPLE_SELECTION_ACTIVATE = "ativar-selecao-multipla",
  CLICK_INTERVENTION_DETAILS = "ver-detalhes-intervencao",
  CLICK_PRESCRIPTION = "abrir-prescricao",
  CLICK_VALUE_DETAILS = "abrir-detalhes-custo",
  EDIT_CONVERSION = "editar-conversao",
  CLICK_MANUAL_ECONOMY = "click-economia-manual",
  CLICK_MANUAL_ECONOMY_DAYS = "click-dias-economia-manual",
}

export enum TrackedCustomReportAction {
  ADD_FILTER = "add-filter",
  REMOVE_FILTER = "remove-filter",
  CLEAR_FILTERS = "clear-filters",
  COPY_CHARTS = "copy-charts",
  LOAD_PATIENT_NAMES = "load-patient-names",
}

export enum TrackedPrescriptionPrioritizationAction {
  CLICK_SEE_MORE = "click-ver-mais",
  CLICK_SEARCH = "click-pesquisar",
  CLICK_RESET = "click-limpar",
  SAVE_FILTER = "salvar-filtro",
  APPLY_FILTER = "aplicar-filtro",
  MANAGE_FILTERS = "gerenciar-filtros",
  CHANGE_ORDER = "alterar-ordem",
  CHANGE_PRIORITIZATION_KEY = "alterar-priorizacao",
  FILTER_STATUS = "filtrar-status",
  FILTER_KEYWORD = "filtrar-atend_nome",
  CHANGE_PAGE = "trocar-pagina",
  CLICK_CARD_TAB = "click-aba-card",
  USE_FILTER = "usar-filtro",
  MULTIPLE_SELECTION_ACTIVATE = "ativar-selecao-multipla",
  MULTIPLE_OPEN_PRESCRIPTION = "abrir-multiplas-prescricoes",
  MULTIPLE_CHECK_PRESCRIPTION = "checar-multiplas-prescricoes",
}

export enum TrackedSupportAction {
  OPEN_SUPPORT_DRAWER = "abrir-suporte",
  OPEN_ARTICLE = "abrir-artigo",
  OPEN_KNOWLEDGE_BASE = "abrir-base-conhecimento",
  OPEN_AI_AGENT = "abrir-agente-ia",
  OPEN_TICKET_FORM = "abrir-formulario-ticket",
  ASK_AI = "perguntar-ia",
  AI_RESPONSE_POSITIVE = "resposta-ia-positiva",
  AI_RESPONSE_NEGATIVE = "resposta-ia-negativa",
}

export enum TrackedKnowledgeBaseAction {
  ACCESS_HOME = "acessar-base-conhecimento",
  VIEW_ARTICLE = "ver-artigo",
  ACTIVATE_HELP_MODE = "ativar-modo-ajuda",
}

export enum TrackedInfectionControlAction {
  // worklist
  FILTER_LIST = "filtrar-lista",
  CHANGE_PAGE = "trocar-pagina",
  OPEN_PATIENT = "abrir-paciente",
  CHANGE_ORDER = "ordenar-lista",
  CHANGE_COLUMNS = "alterar-colunas",
  // patient page
  OPEN_REVIEW = "abrir-revisao",
  SAVE_REVIEW = "salvar-revisao",
  OPEN_CLINICAL_NOTES = "abrir-evolucoes",
  OPEN_REPORT = "abrir-relatorio",
  PRINT_REPORT = "imprimir-relatorio",
  FOLLOW_ADMISSION = "iniciar-acompanhamento",
  NEXT_PENDING = "proximo-pendente",
  OPEN_REVIEW_HISTORY = "abrir-historico-revisoes",
  OPEN_PENDINGS = "abrir-pendencias",
  OPEN_PATIENT_DATA = "abrir-dados-paciente",
  OPEN_COURSE = "abrir-curso",
  SHOW_SUPERSEDED = "mostrar-substituidos",
  CHANGE_COURSES_VIEW = "alterar-visualizacao-cursos",
  ADD_TIMELINE_EXAM = "adicionar-exame-timeline",
  REMOVE_TIMELINE_EXAM = "remover-exame-timeline",
  SHOW_EXAMS = "abrir-exames",
  OPEN_CULTURE_HISTORY = "abrir-historico-cultura",
  OPEN_ALERT_HANDLING = "abrir-manejo",
  OPEN_DRUG_DETAILS = "abrir-detalhes-medicamento",
  OPEN_INTERVENTIONS = "abrir-intervencoes",
  OPEN_INTERVENTION_FORM = "abrir-registro-intervencao",
  OPEN_INTERVENTION_OUTCOME = "abrir-desfecho-intervencao",
  FILTER_INTERVENTIONS = "filtrar-intervencoes",
}
