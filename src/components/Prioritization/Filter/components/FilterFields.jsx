import React, { useEffect } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useTranslation } from "react-i18next";
import { Row, Col, Card, Spin } from "antd";
import { isEmpty } from "lodash";
import { debounce } from "lodash";

import {
  Select,
  SelectCustom,
  Checkbox,
  Input,
  InputNumber,
  Radio,
} from "components/Inputs";
import Switch from "components/Switch";
import Tooltip from "components/Tooltip";
import LoadBox from "components/LoadBox";
import { FieldSubstanceAutocomplete } from "features/fields/FieldSubstanceAutocomplete/FieldSubstanceAutocomplete";
import { FieldSubstanceClassAutocomplete } from "features/fields/FieldSubstanceClassAutocomplete/FieldSubstanceClassAutocomplete";
import { FieldProtocol } from "features/fields/FieldProtocol/FieldProtocol";
import { FieldTag } from "features/fields/FieldTag/FieldTag";
import { getSegmentDepartments } from "features/lists/ListsSlice";
import { getUniqBy } from "utils/report";
import DrugAlertTypeEnum from "models/DrugAlertTypeEnum";
import { TagTypeEnum } from "models/TagTypeEnum";
import { ProtocolTypeEnum } from "models/ProtocolTypeEnum";
import { FieldNameAutocomplete } from "features/fields/FieldNameAutocomplete/FieldNameAutocomplete";
import { FieldIcd } from "src/features/fields/FieldIcd/FieldIcd";
import PermissionService from "src/services/PermissionService";
import Permission from "src/models/Permission";
import { FeatureService } from "src/services/FeatureService";
import Feature from "src/models/Feature";
import { InfectionControlStatusEnum } from "models/InfectionControlEnum";
import { HelpTextIcon } from "src/components/HelpTextIcon/HelpTextIcon";

import { Form } from "styles/Form.style";

export default function FilterFields({
  featureService,
  prioritizationType,
  setScreeningListFilter,
  fetchFrequencies,
  frequencies,
  filter,
  drugs,
  segments,
  searchDrugs,
  open,
}) {
  const dispatch = useDispatch();
  //eslint disabled because of incorrect error msg

  const { t } = useTranslation();

  const departments = useSelector(
    (state) => state.lists.getSegmentDepartments.list,
  );

  const departmentsStatus = useSelector(
    (state) => state.lists.getSegmentDepartments.status,
  );

  useEffect(() => {
    if (open && isEmpty(departments)) {
      dispatch(getSegmentDepartments());
    }
  }, [dispatch, open, departments]);

  const loadFrequencies = () => {
    if (isEmpty(frequencies.list)) {
      fetchFrequencies();
    }
  };

  const onDepartmentChange = (idDept) => {
    setScreeningListFilter({ idDepartment: idDept });
  };

  const onIndicatorsChange = (indicators) => {
    setScreeningListFilter({ indicators: indicators });
  };

  const onDrugAttributesChange = (drugAttributes) => {
    setScreeningListFilter({ drugAttributes });
  };

  const onPatientStatusChange = (status) => {
    setScreeningListFilter({ patientStatus: status });
  };

  const onPatientReviewTypeChange = (type) => {
    setScreeningListFilter({ patientReviewType: type });
  };

  const onInfectionControlStatusChange = (statuses) => {
    setScreeningListFilter({ infectionControlStatus: statuses });
  };

  const onCurrentDepartmentChange = (e) => {
    setScreeningListFilter({ currentDepartment: e.target.checked ? 1 : 0 });
  };

  const onAllDrugsChange = (e) => {
    setScreeningListFilter({ allDrugs: e.target.checked ? 1 : 0 });
  };

  const onDrugChange = (idDrug) => {
    setScreeningListFilter({ idDrug });
  };

  const onFrequenciesChange = (id) => {
    setScreeningListFilter({ frequencies: id });
  };

  const onPendingChange = (pending) => {
    setScreeningListFilter({ pending: pending ? 1 : 0 });
  };

  const onInsuranceChange = (value) => {
    setScreeningListFilter({ insurance: value });
  };

  const searchDrugsAutocomplete = debounce((value) => {
    if (value.length < 3) return;
    searchDrugs(null, { q: value, group: 0 });
  }, 800);

  const drugAttributesList = [
    "antimicro",
    "mav",
    "controlled",
    "dialyzable",
    "notdefault",
    "elderly",
    "fallRisk",
    "tube",
    "whiteList",
    "chemo",
  ];

  const intervals = [];
  for (let i = 0; i < 25; i++) {
    intervals.push(
      i.toLocaleString("pt-BR", {
        minimumIntegerDigits: 2,
      }),
    );
  }
  intervals.push("SN");

  const firstAdministrationHours = [];
  for (let i = 0; i < 24; i++) {
    firstAdministrationHours.push(
      i.toLocaleString("pt-BR", {
        minimumIntegerDigits: 2,
      }),
    );
  }

  const filterDepartments = (idSegmentList, list) => {
    const deps = list.filter((d) => {
      if (!idSegmentList || idSegmentList.length === 0) {
        return true;
      }

      if (Array.isArray(idSegmentList)) {
        return idSegmentList.indexOf(d.idSegment) !== -1;
      }

      // keep compatibility
      return idSegmentList === d.idSegment;
    });

    return getUniqBy(deps, "idDepartment");
  };

  const yesNoOptionsNullable = [
    { label: "Sim", value: 1 },
    { label: "Não", value: 0 },
    { label: "Todos", value: null },
  ];

  const alertLevelsOptions = [
    { label: "Baixo", value: "low" },
    { label: "Médio", value: "medium" },
    { label: "Alto", value: "high" },
    { label: "Todos", value: null },
  ];

  const icdGroups = [
    {
      value: "CARDIOVASCULAR",
      label: "Cardiovascular",
    },
    {
      value: "CEREBROVASCULAR",
      label: "Cerebrovascular",
    },
    {
      value: "DIABETES",
      label: "Diabetes",
    },
    {
      value: "ONCO",
      label: "Oncológico",
    },
    {
      value: "PULMONAR",
      label: "Pulmonar",
    },
    {
      value: "TUBERCULOSE",
      label: "Tuberculose",
    },
  ];

  return (
    <Row gutter={[20, 20]} style={{ marginTop: "15px", padding: "10px 0" }}>
      <Col md={12}>
        <Card
          title="Prescrição"
          size="small"
          type="inner"
          style={{ background: "#fafafa" }}
        >
          <Form>
            <div className="form-row">
              <div className="form-label-actions">
                <label>{t("screeningList.labelDepartment")}:</label>{" "}
                <HelpTextIcon pageKey="priorizacao-setores" />
              </div>
              <div className="form-input">
                <Spin spinning={departmentsStatus === "loading"}>
                  <SelectCustom
                    id="departments"
                    mode="multiple"
                    optionFilterProp="children"
                    placeholder={t("screeningList.labelDepartmentPlaceholder")}
                    loading={departmentsStatus === "loading"}
                    value={filter.idDepartment}
                    onChange={onDepartmentChange}
                    autoClearSearchValue={false}
                    className={filter.idDepartment?.length ? "warning" : null}
                    allowClear
                    maxTagCount="responsive"
                  >
                    {filterDepartments(filter.idSegment, departments).map(
                      ({ idDepartment, idSegment, label }) => (
                        <Select.Option
                          key={`${idSegment}-${idDepartment}`}
                          value={idDepartment}
                        >
                          {label}
                        </Select.Option>
                      ),
                    )}
                  </SelectCustom>
                </Spin>
                {(prioritizationType === "patient" ||
                  prioritizationType === "cards") && (
                  <div className="form-input">
                    <Checkbox
                      style={{ marginTop: "5px", fontWeight: 400 }}
                      checked={filter.currentDepartment}
                      onChange={onCurrentDepartmentChange}
                      id="gtm-currentDepartment-filter"
                    >
                      <Tooltip
                        title={t("screeningList.labelCurrentDepartmentHint")}
                        underline
                      >
                        {t("screeningList.labelCurrentDepartment")}
                      </Tooltip>
                    </Checkbox>
                  </div>
                )}
              </div>
            </div>

            <div className="form-row">
              <div className="form-row">
                <div className="form-label-actions">
                  <label>{t("tableHeader.alerts")}:</label>{" "}
                  <HelpTextIcon pageKey="priorizacao-alertas" />
                </div>
                <div className="form-input">
                  <Select
                    id="indicators"
                    mode="multiple"
                    optionFilterProp="children"
                    className={filter.indicators?.length ? "warning" : null}
                    placeholder={t("screeningList.labelAlertsPlaceholder")}
                    loading={segments.single.isFetching}
                    value={filter.indicators}
                    onChange={onIndicatorsChange}
                    autoClearSearchValue={false}
                    allowClear
                  >
                    {DrugAlertTypeEnum.getAlertTypes(t).map((a) => (
                      <Select.Option key={a.id} value={a.id}>
                        {a.label}
                      </Select.Option>
                    ))}
                  </Select>
                </div>
              </div>
            </div>

            <div className="form-row">
              <div className="form-row">
                <div className="form-label-actions">
                  <label>
                    <Tooltip title="Maior nível de alerta presente" underline>
                      Nível do alerta:
                    </Tooltip>
                  </label>{" "}
                  <HelpTextIcon pageKey="priorizacao-nivel-alerta" />
                </div>
                <div className="form-input">
                  <Radio.Group
                    options={alertLevelsOptions}
                    optionType="button"
                    onChange={({ target: { value } }) =>
                      setScreeningListFilter({ alertLevel: value })
                    }
                    value={filter.alertLevel}
                  />
                </div>
              </div>
            </div>

            <div className="form-row">
              <div className="form-row">
                <div className="form-label-actions">
                  <label>{t("labels.protocolAlerts")}:</label>{" "}
                  <HelpTextIcon pageKey="priorizacao-alertas-protocolo" />
                </div>
                <div className="form-input">
                  <FieldProtocol
                    protocolType={[
                      ProtocolTypeEnum.PRESCRIPTION_AGG,
                      ProtocolTypeEnum.PRESCRIPTION_INDIVIDUAL,
                      ProtocolTypeEnum.PRESCRIPTION_ALL,
                    ]}
                    value={filter.protocols}
                    onChange={(value) =>
                      setScreeningListFilter({ protocols: value })
                    }
                  />
                </div>
              </div>
            </div>

            <div className="form-row">
              <div className="form-row">
                <div className="form-label-actions">
                  <label>Convênio:</label>{" "}
                  <HelpTextIcon pageKey="priorizacao-convenio" />
                </div>
                <div className="form-input">
                  <Input
                    className={filter.insurance ? "warning" : null}
                    value={filter.insurance}
                    onChange={({ target }) => onInsuranceChange(target.value)}
                  ></Input>
                </div>
              </div>
            </div>

            <div className="form-row">
              <div className="form-row">
                <div className="form-label-actions">
                  <label>Leitos:</label>{" "}
                  <HelpTextIcon pageKey="priorizacao-leitos" />
                </div>
                <div className="form-input">
                  <Select
                    mode="tags"
                    tokenSeparators={[","]}
                    className={filter.bedList?.length ? "warning" : null}
                    value={filter.bedList}
                    onChange={(value) =>
                      setScreeningListFilter({ bedList: value })
                    }
                    allowClear
                    notFoundContent="Digite o leito e pressione enter. Mais de um leito pode ser informado."
                  />
                </div>
              </div>
            </div>

            {FeatureService.has(Feature.PRIORITIZATION_FIELD_SPECIALTY) && (
              <div className="form-row">
                <div className="form-row">
                  <div className="form-label-actions">
                    <label>Especialidades:</label>{" "}
                    <HelpTextIcon pageKey="priorizacao-especialidades" />
                  </div>
                  <div className="form-input">
                    <Select
                      mode="tags"
                      tokenSeparators={[","]}
                      className={
                        filter.specialtyList?.length ? "warning" : null
                      }
                      value={filter.specialtyList}
                      onChange={(value) =>
                        setScreeningListFilter({ specialtyList: value })
                      }
                      allowClear
                      notFoundContent="Digite a especialidade e pressione enter. Mais de uma especialidade pode ser informada."
                    />
                  </div>
                </div>
              </div>
            )}

            {FeatureService.has(
              Feature.PRIORITIZATION_FIELD_RESPONSIBLE_PHYSICIAN,
            ) && (
              <div className="form-row">
                <div className="form-row">
                  <div className="form-label-actions">
                    <label>Médico Responsável:</label>{" "}
                    <HelpTextIcon pageKey="priorizacao-medico-responsavel" />
                  </div>
                  <div className="form-input">
                    <Select
                      mode="tags"
                      tokenSeparators={[","]}
                      className={
                        filter.responsiblePhysicianList?.length
                          ? "warning"
                          : null
                      }
                      value={filter.responsiblePhysicianList}
                      onChange={(value) =>
                        setScreeningListFilter({
                          responsiblePhysicianList: value,
                        })
                      }
                      allowClear
                      notFoundContent="Digite o nome do médico e pressione enter. Mais de um médico pode ser informado."
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="form-row">
              <div className="form-row">
                <div className="form-label-actions">
                  <label>Possui evolução:</label>{" "}
                  <HelpTextIcon pageKey="priorizacao-possui-evolucao" />
                </div>
                <div className="form-input">
                  <Radio.Group
                    options={yesNoOptionsNullable}
                    optionType="button"
                    onChange={({ target: { value } }) =>
                      setScreeningListFilter({ hasClinicalNotes: value })
                    }
                    value={filter.hasClinicalNotes}
                  />
                </div>
              </div>
            </div>

            <div className="form-row">
              <div className="form-row">
                <div className="form-label-actions">
                  <label>Possui diferentes:</label>{" "}
                  <HelpTextIcon pageKey="priorizacao-possui-diferentes" />
                </div>
                <div className="form-input">
                  <Radio.Group
                    options={yesNoOptionsNullable}
                    optionType="button"
                    onChange={({ target: { value } }) =>
                      setScreeningListFilter({ diff: value })
                    }
                    value={filter.diff}
                  />
                </div>
              </div>
            </div>

            <div className="form-row">
              <div className="form-row">
                <div className="form-label-actions">
                  <label>Possui intervenções pendentes:</label>{" "}
                  <HelpTextIcon pageKey="priorizacao-intervencoes-pendentes" />
                </div>
                <div className="form-input">
                  <Radio.Group
                    options={yesNoOptionsNullable}
                    optionType="button"
                    onChange={({ target: { value } }) =>
                      setScreeningListFilter({ pendingInterventions: value })
                    }
                    value={filter.pendingInterventions}
                  />
                </div>
              </div>
            </div>

            <div className="form-row">
              <div className="form-row">
                <div className="form-label-actions">
                  <label>Escore global:</label>{" "}
                  <HelpTextIcon pageKey="priorizacao-escore-global" />
                </div>
                <div className="form-input">
                  <InputNumber
                    style={{ width: "150px" }}
                    className={filter.globalScoreMin ? "warning" : null}
                    value={filter.globalScoreMin}
                    onChange={(value) =>
                      setScreeningListFilter({ globalScoreMin: value })
                    }
                    min={0}
                  ></InputNumber>
                  <span style={{ padding: "0 15px" }}>até</span>
                  <InputNumber
                    style={{ width: "150px" }}
                    className={filter.globalScoreMax ? "warning" : null}
                    value={filter.globalScoreMax}
                    onChange={(value) =>
                      setScreeningListFilter({ globalScoreMax: value })
                    }
                    min={0}
                  ></InputNumber>
                </div>
              </div>
            </div>

            {(prioritizationType === "conciliation" ||
              prioritizationType === "prescription") && (
              <div className="form-row">
                <div className="form-row">
                  <div className="form-label-actions">
                    <label>
                      {prioritizationType === "conciliation"
                        ? t("labels.responsible")
                        : t("labels.prescriber")}
                      :
                    </label>{" "}
                    <HelpTextIcon pageKey="priorizacao-prescritor" />
                  </div>
                  <div className="form-input">
                    <Input
                      className={filter.prescriber ? "warning" : null}
                      value={filter.prescriber}
                      onChange={({ target }) =>
                        setScreeningListFilter({ prescriber: target.value })
                      }
                    ></Input>
                  </div>
                </div>
              </div>
            )}

            <div className="form-row">
              <div className="form-row">
                <div className="form-label-actions">
                  <label>{t("screeningList.labelPendingPrescription")}</label>{" "}
                  <HelpTextIcon pageKey="priorizacao-prescricoes-pendentes" />
                </div>
                <div className="form-input">
                  <Switch
                    onChange={onPendingChange}
                    checked={filter.pending === 1}
                    id="gtm-pending-filter"
                  />
                </div>
              </div>
            </div>
          </Form>
        </Card>
      </Col>

      <Col md={12}>
        <Card
          title="Medicamentos"
          size="small"
          type="inner"
          style={{ background: "#fafafa" }}
        >
          <Form>
            <div className="form-row">
              <div className="form-label-actions">
                <label>{t("screeningList.labelDrug")}:</label>{" "}
                <HelpTextIcon pageKey="priorizacao-medicamentos" />
              </div>
              <div className="form-input">
                <Select
                  id="drugs-filter"
                  mode="multiple"
                  className={filter.idDrug?.length ? "warning" : null}
                  placeholder={t("screeningList.labelDrugPlaceholder")}
                  onChange={onDrugChange}
                  value={filter.idDrug}
                  notFoundContent={drugs.isFetching ? <LoadBox /> : null}
                  allowClear
                  showSearch={{
                    onSearch: (value) => searchDrugsAutocomplete(value),
                    filterOption: false,
                    optionFilterProp: ["children"],
                    autoClearSearchValue: false,
                  }}
                >
                  {drugs.list.map(({ idDrug, name }) => (
                    <Select.Option key={idDrug} value={idDrug}>
                      {name}
                    </Select.Option>
                  ))}
                </Select>
              </div>
              <div className="form-input">
                <Checkbox
                  style={{ marginTop: "5px" }}
                  checked={filter.allDrugs}
                  onChange={onAllDrugsChange}
                  id="gtm-allDrugs-filter"
                >
                  <Tooltip
                    title={t("screeningList.labelAllDrugsHint")}
                    underline
                  >
                    {t("screeningList.labelAllDrugs")}
                  </Tooltip>
                </Checkbox>
              </div>
            </div>

            <div className="form-row">
              <div className="form-row">
                <div className="form-label-actions">
                  <label> {t("labels.drugAttributes")}:</label>{" "}
                  <HelpTextIcon pageKey="priorizacao-atributos-medicamento" />
                </div>
                <div className="form-input">
                  <Select
                    mode="multiple"
                    optionFilterProp="children"
                    className={filter.drugAttributes?.length ? "warning" : null}
                    loading={segments.single.isFetching}
                    value={filter.drugAttributes}
                    onChange={onDrugAttributesChange}
                    autoClearSearchValue={false}
                    allowClear
                  >
                    {drugAttributesList.map((a) => (
                      <Select.Option key={a} value={a}>
                        {t(`drugAttributes.${a}`)}
                      </Select.Option>
                    ))}
                  </Select>
                </div>
              </div>
            </div>

            <div className="form-row">
              <div className="form-row">
                <div className="form-label-actions">
                  <label>{t("labels.frequencies")}:</label>{" "}
                  <HelpTextIcon pageKey="priorizacao-frequencias" />
                </div>
                <div className="form-input">
                  <Select
                    id="frequencies-filter"
                    mode="multiple"
                    optionFilterProp="children"
                    className={filter.frequencies?.length ? "warning" : null}
                    placeholder={t("screeningList.labelFrequenciesPlaceholder")}
                    value={filter.frequencies}
                    notFoundContent={
                      frequencies.isFetching ? <LoadBox /> : null
                    }
                    loading={frequencies.isFetching}
                    allowClear
                    autoClearSearchValue={false}
                    onClick={() => loadFrequencies()}
                    onChange={onFrequenciesChange}
                  >
                    {frequencies.list.map(({ id, description }) => (
                      <Select.Option key={id} value={id}>
                        {description} ({id})
                      </Select.Option>
                    ))}
                  </Select>
                </div>
              </div>
            </div>

            <div className="form-row">
              <div className="form-row">
                <div className="form-label-actions">
                  <label>Horários:</label>{" "}
                  <HelpTextIcon pageKey="priorizacao-horarios" />
                </div>
                <div className="form-input">
                  <Select
                    id="intervals"
                    mode="multiple"
                    optionFilterProp="children"
                    className={filter.intervals?.length ? "warning" : null}
                    value={filter.intervals}
                    onChange={(value) =>
                      setScreeningListFilter({ intervals: value })
                    }
                    autoClearSearchValue={false}
                    allowClear
                  >
                    {intervals.map((i) => (
                      <Select.Option key={i} value={i}>
                        {i}
                      </Select.Option>
                    ))}
                  </Select>
                </div>
              </div>
            </div>

            <div className="form-row">
              <div className="form-row">
                <div className="form-label-actions">
                  <label>
                    Primeiro horário de administração do medicamento:
                  </label>{" "}
                  <HelpTextIcon pageKey="priorizacao-primeiro-horario-administracao" />
                </div>
                <div className="form-input">
                  <Select
                    id="first_administration_hour"
                    mode="multiple"
                    optionFilterProp="children"
                    className={
                      filter.first_administration_hour?.length
                        ? "warning"
                        : null
                    }
                    value={filter.first_administration_hour}
                    onChange={(value) =>
                      setScreeningListFilter({
                        first_administration_hour: value,
                      })
                    }
                    autoClearSearchValue={false}
                    allowClear
                  >
                    {firstAdministrationHours.map((i) => (
                      <Select.Option key={i} value={i}>
                        {i}
                      </Select.Option>
                    ))}
                  </Select>
                </div>
              </div>
            </div>

            <div className="form-row">
              <div className="form-row">
                <div className="form-label-actions">
                  <label>{t("labels.substance")}:</label>{" "}
                  <HelpTextIcon pageKey="priorizacao-substancia" />
                </div>
                <div className="form-input">
                  <FieldSubstanceAutocomplete
                    value={filter.substances}
                    onChange={(value) =>
                      setScreeningListFilter({ substances: value })
                    }
                    className={filter.substances?.length ? "warning" : null}
                  ></FieldSubstanceAutocomplete>
                </div>
              </div>
            </div>

            <div className="form-row">
              <div className="form-row">
                <div className="form-label-actions">
                  <label>{t("labels.substanceClass")}:</label>{" "}
                  <HelpTextIcon pageKey="priorizacao-classe-substancia" />
                </div>
                <div className="form-input">
                  <FieldSubstanceClassAutocomplete
                    value={filter.substanceClasses}
                    onChange={(value) =>
                      setScreeningListFilter({ substanceClasses: value })
                    }
                    className={
                      filter.substanceClasses?.length ? "warning" : null
                    }
                  ></FieldSubstanceClassAutocomplete>
                </div>
              </div>
            </div>
          </Form>
        </Card>
      </Col>

      <Col md={12}>
        <Card
          title="Paciente"
          size="small"
          type="inner"
          style={{ background: "#fafafa" }}
        >
          <Form>
            {featureService.hasPatientRevision() &&
              (prioritizationType === "patient" ||
                prioritizationType === "cards") && (
                <div className="form-row">
                  <div className="form-row">
                    <div className="form-label-actions">
                      <label>
                        {t("screeningList.labelPatientReviewType")}:
                      </label>{" "}
                      <HelpTextIcon pageKey="priorizacao-tipo-revisao-paciente" />
                    </div>
                    <div className="form-input">
                      <Select
                        id="patientReviewType"
                        optionFilterProp="children"
                        className={
                          filter.patientReviewType !== null &&
                          filter.patientReviewType !== undefined
                            ? "warning"
                            : null
                        }
                        placeholder={t(
                          "screeningList.labelPatientReviewTypePlaceholder",
                        )}
                        loading={segments.single.isFetching}
                        value={filter.patientReviewType}
                        onChange={onPatientReviewTypeChange}
                        autoClearSearchValue={false}
                        allowClear
                      >
                        <Select.Option value={0}>
                          {t("tableHeader.pending")}
                        </Select.Option>

                        <Select.Option value={1}>
                          {t("labels.reviewed")}
                        </Select.Option>
                      </Select>
                    </div>
                  </div>
                </div>
              )}

            {FeatureService.has(Feature.INFECTION_CONTROL) &&
              (prioritizationType === "patient" ||
                prioritizationType === "cards") && (
                <div className="form-row">
                  <div className="form-row">
                    <div className="form-label-actions">
                      <label>
                        {t("infectionControl.screeningStatus.column")}:
                      </label>{" "}
                      <HelpTextIcon pageKey="priorizacao-status-controle-infeccao" />
                    </div>
                    <div className="form-input">
                      <Select
                        id="infectionControlStatus"
                        mode="multiple"
                        optionFilterProp="children"
                        className={
                          filter.infectionControlStatus?.length
                            ? "warning"
                            : null
                        }
                        placeholder={t(
                          "infectionControl.screeningStatus.filterPlaceholder",
                        )}
                        value={filter.infectionControlStatus ?? []}
                        onChange={onInfectionControlStatusChange}
                        allowClear
                      >
                        {[
                          InfectionControlStatusEnum.PENDING,
                          InfectionControlStatusEnum.REVISED,
                          InfectionControlStatusEnum.CLOSED,
                        ].map((status) => (
                          <Select.Option key={status} value={status}>
                            {t(`infectionControl.followUp.status.${status}`)}
                          </Select.Option>
                        ))}
                        <Select.Option value={0}>
                          {t("infectionControl.followUp.notFollowed")}
                        </Select.Option>
                      </Select>
                    </div>
                  </div>
                </div>
              )}

            <div className="form-row">
              <div className="form-row">
                <div className="form-label-actions">
                  <label>{t("tableHeader.patientStatus")}:</label>{" "}
                  <HelpTextIcon pageKey="priorizacao-status-paciente" />
                </div>
                <div className="form-input">
                  <Select
                    id="patientStatus"
                    optionFilterProp="children"
                    className={filter.patientStatus ? "warning" : null}
                    placeholder={t(
                      "screeningList.labelPatientStatusPlaceholder",
                    )}
                    loading={segments.single.isFetching}
                    value={filter.patientStatus}
                    onChange={onPatientStatusChange}
                    autoClearSearchValue={false}
                    allowClear
                  >
                    <Select.Option value="DISCHARGED">
                      Paciente com alta
                    </Select.Option>

                    <Select.Option value="ACTIVE">
                      Paciente internado
                    </Select.Option>
                  </Select>
                </div>
              </div>
            </div>

            <div className="form-row">
              <div className="form-row">
                <div className="form-label-actions">
                  <label>ID Paciente:</label>{" "}
                  <HelpTextIcon pageKey="priorizacao-id-paciente" />
                </div>
                <div className="form-input">
                  <Select
                    id="idPatient"
                    mode="tags"
                    placeholder="Digite o ID do paciente e pressione enter"
                    tokenSeparators={[","]}
                    className={filter.idPatient?.length ? "warning" : null}
                    value={filter.idPatient}
                    onChange={(value) =>
                      setScreeningListFilter({ idPatient: value })
                    }
                    notFoundContent="Digite o ID do paciente e pressione enter. Mais de um ID pode ser informado."
                    allowClear
                  ></Select>
                </div>
              </div>
            </div>

            <div className="form-row">
              <div className="form-row">
                <div className="form-label-actions">
                  <label>Prontuário:</label>{" "}
                  <HelpTextIcon pageKey="priorizacao-prontuario" />
                </div>
                <div className="form-input">
                  <InputNumber
                    className={filter.medical_record ? "warning" : null}
                    value={filter.medical_record}
                    onChange={(value) =>
                      setScreeningListFilter({ medical_record: value })
                    }
                    placeholder="Digite o número do prontuário"
                  ></InputNumber>
                </div>
              </div>
            </div>

            <div className="form-row">
              <div className="form-row">
                <div className="form-label-actions">
                  <label>Lista de Prontuários:</label>{" "}
                  <HelpTextIcon pageKey="priorizacao-lista-prontuarios" />
                </div>
                <div className="form-input">
                  <Select
                    id="medicalRecordList"
                    mode="tags"
                    placeholder="Digite o número do prontuário e pressione enter"
                    tokenSeparators={[","]}
                    className={
                      filter.medicalRecordList?.length ? "warning" : null
                    }
                    value={filter.medicalRecordList}
                    onChange={(value) =>
                      setScreeningListFilter({
                        medicalRecordList: value.filter((v) => /^\d+$/.test(v)),
                      })
                    }
                    notFoundContent="Digite o número do prontuário e pressione enter. Mais de um prontuário pode ser informado."
                    allowClear
                  ></Select>
                </div>
              </div>
            </div>

            {featureService.hasPEC() && (
              <div className="form-row">
                <div className="form-row">
                  <div className="form-label-actions">
                    <label>Nome Paciente:</label>{" "}
                    <HelpTextIcon pageKey="priorizacao-nome-paciente" />
                  </div>
                  <div className="form-input">
                    <FieldNameAutocomplete
                      onChange={(val) =>
                        setScreeningListFilter({ idPatientByNameList: val })
                      }
                    />
                  </div>
                </div>
              </div>
            )}

            {(featureService.hasPEC() ||
              PermissionService().has(Permission.READ_NAV) ||
              FeatureService.has(Feature.PRIORITIZATION_FIELD_CID)) && (
              <>
                <div className="form-row">
                  <div className="form-label-actions">
                    <label>CID:</label>{" "}
                    <HelpTextIcon pageKey="priorizacao-cid" />
                  </div>
                  <div className="form-input">
                    <FieldIcd
                      value={filter.idIcdList}
                      onChange={(val) =>
                        setScreeningListFilter({ idIcdList: val })
                      }
                    />
                  </div>
                </div>
                <div className="form-row">
                  <div className="form-label-actions">
                    <label>Grupos de CID:</label>{" "}
                    <HelpTextIcon pageKey="priorizacao-grupos-cid" />
                  </div>
                  <div className="form-input">
                    <Select
                      style={{ width: "100%" }}
                      value={filter.idIcdGroupList}
                      onChange={(val) =>
                        setScreeningListFilter({ idIcdGroupList: val })
                      }
                      showSearch
                      optionFilterProp="children"
                      allowClear
                      maxTagCount="responsive"
                      mode="multiple"
                      options={icdGroups}
                    />
                  </div>
                </div>
              </>
            )}

            <div className="form-row">
              <div className="form-row">
                <div className="form-label-actions">
                  <label>Marcadores:</label>{" "}
                  <HelpTextIcon pageKey="priorizacao-marcadores" />
                </div>
                <div className="form-input">
                  <FieldTag
                    tagType={TagTypeEnum.PATIENT}
                    value={filter.tags}
                    onChange={(value) =>
                      setScreeningListFilter({ tags: value })
                    }
                  ></FieldTag>
                </div>
              </div>
            </div>

            {featureService.hasConciliation() &&
              (prioritizationType === "patient" ||
                prioritizationType === "cards") && (
                <div className="form-row">
                  <div className="form-row">
                    <div className="form-label-actions">
                      <label>Possui conciliação:</label>{" "}
                      <HelpTextIcon pageKey="priorizacao-possui-conciliacao" />
                    </div>
                    <div className="form-input">
                      <Radio.Group
                        options={yesNoOptionsNullable}
                        optionType="button"
                        onChange={({ target: { value } }) =>
                          setScreeningListFilter({ hasConciliation: value })
                        }
                        value={filter.hasConciliation}
                      />
                    </div>
                  </div>
                </div>
              )}

            <div className="form-row">
              <div className="form-row">
                <div className="form-label-actions">
                  <label>Idade:</label>{" "}
                  <HelpTextIcon pageKey="priorizacao-idade" />
                </div>
                <div className="form-input">
                  <InputNumber
                    style={{ width: "150px" }}
                    className={filter.ageMin ? "warning" : null}
                    value={filter.ageMin}
                    onChange={(value) =>
                      setScreeningListFilter({ ageMin: value })
                    }
                    min={0}
                  ></InputNumber>
                  <span style={{ padding: "0 15px" }}>até</span>
                  <InputNumber
                    style={{ width: "150px" }}
                    className={filter.ageMax ? "warning" : null}
                    value={filter.ageMax}
                    onChange={(value) =>
                      setScreeningListFilter({ ageMax: value })
                    }
                    min={0}
                  ></InputNumber>
                </div>
              </div>
            </div>

            {PermissionService().has(Permission.READ_NAV) && (
              <div className="form-row">
                <div className="form-row">
                  <div className="form-label-actions">
                    <label>Cidade:</label>{" "}
                    <HelpTextIcon pageKey="priorizacao-cidade" />
                  </div>
                  <div className="form-input">
                    <Input
                      className={filter.city ? "warning" : null}
                      value={filter.city}
                      onChange={({ target }) =>
                        setScreeningListFilter({ city: target.value })
                      }
                    ></Input>
                  </div>
                </div>
              </div>
            )}
          </Form>
        </Card>
      </Col>
    </Row>
  );
}
