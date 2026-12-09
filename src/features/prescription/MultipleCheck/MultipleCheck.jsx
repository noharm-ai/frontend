import React, { useState, useRef, useEffect, useMemo } from "react";
import { useSelector, useDispatch, useStore } from "react-redux";
import { useTranslation } from "react-i18next";
import { CheckCircleOutlined, CheckOutlined } from "@ant-design/icons";
import { Result, Alert } from "antd";

import DefaultModal from "components/Modal";
import { CardTable } from "components/Table";
import Heading from "components/Heading";
import DrugAlertLevelTag from "components/DrugAlertLevelTag";
import Tooltip from "components/Tooltip";
import Progress from "components/Progress";
import {
  fastCheckPrescription,
  setSelectedRows,
  setSelectedRowsActive,
} from "../PrescriptionSlice";
import { getErrorMessage } from "utils/errorHandler";
import notification from "components/notification";
import { getStorageItem } from "utils/storage";
import { multipleCheckUpdateStatusThunk } from "store/ducks/prescriptions/thunk";

import { Form } from "styles/Form.style";

export default function MultipleCheck({ open, setOpen, skippedCount = 0 }) {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const store = useStore();
  const fullList = useSelector(
    (state) => state.prescriptionv2.multipleCheck.list,
  );
  // second guard: a prescription already checked is refused by the API
  const list = useMemo(
    () => fullList.filter((item) => item.status !== "s"),
    [fullList],
  );
  const [checkStatus, setCheckStatus] = useState("idle");
  const [checkErrorMessage, setCheckErrorMessage] = useState([]);
  const [progressPercentage, setProgressPercentage] = useState(0);
  // seconds of the wait on the request limit in course, null when not waiting
  const [waitSeconds, setWaitSeconds] = useState(null);

  // each run owns a token; closing the modal or unmounting bumps it, so a
  // run that no longer holds the current token is cancelled for good and can
  // never be revived by a newer run
  const runRef = useRef(0);
  // ends the run's wait on the request limit (never a request already sent)
  const waitAbortRef = useRef(null);

  useEffect(() => {
    if (!open) {
      runRef.current += 1;
      waitAbortRef.current?.abort();
    }
  }, [open]);
  useEffect(
    () => () => {
      runRef.current += 1;
      waitAbortRef.current?.abort();
    },
    [],
  );

  const resetState = () => {
    setCheckStatus("idle");
    setProgressPercentage(0);
    setCheckErrorMessage([]);
    setWaitSeconds(null);
  };

  const columns = [
    {
      title: "Atendimento",
      align: "center",
      render: (entry, record) => {
        return (
          <Tooltip title="Clique para visualizar a Prescrição-Dia do paciente">
            <a
              href={`/prescricao/${record.idPrescription}`}
              rel="noreferrer"
              target="_blank"
            >
              {record.admissionNumber}
            </a>
          </Tooltip>
        );
      },
    },
    {
      title: "Idade",
      align: "center",
      render: (entry, record) => record.age,
    },
    {
      title: "Exames Alterados",
      align: "center",
      render: (entry, record) => record.alertExams,
    },
    {
      title: "Intervenções Pendentes",
      align: "center",
      render: (entry, record) => record.interventions,
    },
    {
      title: "Diferentes",
      align: "center",
      render: (entry, record) => record.diff,
    },
    {
      title: "Alertas",
      align: "center",
      render: (entry, record) => record.alerts,
    },
    {
      title: (
        <Tooltip
          title="Exibe o maior nível entre os alertas do paciente"
          underline
        >
          Alertas: Maior Nível
        </Tooltip>
      ),
      align: "center",
      render: (entry, record) => {
        if (record.alerts === 0) {
          return "-";
        }

        return (
          <DrugAlertLevelTag
            levels={[record.alertLevel]}
            count={record.alerts}
            allergy={record.allergy}
            showDescription
            showTooltip={false}
          />
        );
      },
    },
    {
      title: "Escore Global",
      align: "center",
      render: (entry, record) => record.globalScore,
    },
  ];

  const checkAll = async () => {
    setCheckStatus("loading");

    const runId = ++runRef.current;
    const isCancelled = () => runRef.current !== runId;
    const progressStep = 100 / list.length;
    let progressTotal = 0;
    const errors = [];
    const checkedPrescriptions = [];
    let stopReason = null; // "session" | "network" | "rateLimit"
    let processed = 0;
    const waitAbort = new AbortController();
    waitAbortRef.current = waitAbort;

    for (let i = 0; i < list.length; i++) {
      // stop when the modal was closed or the session is gone
      if (isCancelled()) break;
      if (!getStorageItem("ac1")) {
        stopReason = "session";
        break;
      }

      const idPrescription = list[i].idPrescription;

      const response = await dispatch(
        fastCheckPrescription({
          idPrescription,
          rateLimit: {
            rateLimitSignal: waitAbort.signal,
            onRateLimitWait: (seconds) => {
              if (!isCancelled()) setWaitSeconds(seconds);
            },
          },
        }),
      );

      if (!isCancelled()) setWaitSeconds(null);

      // the request in flight when the modal closed still counts if it worked
      if (response.payload?.status === "success") {
        checkedPrescriptions.push(idPrescription);
      }
      if (isCancelled()) {
        processed = i + 1;
        break;
      }

      // 401 or a failed refresh: the autoRefreshToken middleware then answers
      // with a non-thunk result (no `meta`) instead of the thunk's own
      if (!response.meta || response.payload?.httpStatus === 401) {
        stopReason = "session";
        break;
      }

      // the user left during a wait on the request limit: the api client
      // does not resend for a session that is gone
      if (response.payload?.cancelled) {
        stopReason = "session";
        break;
      }

      // no response at all (dropped connection, timeout, CORS): the session
      // may still be valid, but every next request would fail the same way
      if (response.payload?.httpStatus === 0) {
        stopReason = "network";
        break;
      }

      // still over the request limit after waiting (the api client waits and
      // resends on 429): the next ones would be refused too
      if (response.payload?.httpStatus === 429) {
        stopReason = "rateLimit";
        break;
      }

      processed = i + 1;

      if (response.payload?.status !== "success") {
        errors.push(
          `Prescrição ${idPrescription}: ${getErrorMessage(response, t)}`,
        );
      }

      if (i === list.length - 1) {
        progressTotal = 100;
      } else {
        progressTotal += progressStep;
      }

      setProgressPercentage(progressTotal);
    }

    if (checkedPrescriptions.length > 0) {
      dispatch(multipleCheckUpdateStatusThunk(checkedPrescriptions, "s"));
    }

    const notChecked = list.length - checkedPrescriptions.length;

    if (isCancelled()) {
      // the modal is gone (or a newer run owns it): tell the user what
      // happened and drop only the rows that were really checked
      const current = store.getState().prescriptionv2.selectedRows.list;
      dispatch(
        setSelectedRows(
          current.filter((id) => checkedPrescriptions.indexOf(id) === -1),
        ),
      );
      notification.warning({
        message: t("errors.multipleCheckCancelled", {
          checked: checkedPrescriptions.length,
          count: notChecked,
        }),
      });
      return;
    }

    if (stopReason) {
      const stopMessages = {
        session: "errors.multipleCheckSessionExpired",
        network: "errors.multipleCheckNetwork",
        rateLimit: "errors.multipleCheckRateLimit",
      };

      errors.push(
        t(stopMessages[stopReason], { count: list.length - processed }),
      );
    }

    dispatch(setSelectedRows([]));
    dispatch(setSelectedRowsActive(false));

    if (errors.length === 0) {
      setTimeout(() => {
        setCheckStatus("succeeded");
        setCheckErrorMessage([]);
      }, 1000);
    } else {
      setCheckStatus("error");
      setCheckErrorMessage(errors);

      notification.error({
        message: "Não foi possível checar todas as prescrições.",
      });
    }
  };

  return (
    <DefaultModal
      afterClose={resetState}
      open={open}
      width={1000}
      centered
      destroyOnHidden
      onCancel={() => setOpen(false)}
      onOk={checkAll}
      okText="Checar selecionados"
      cancelText={
        checkStatus === "succeeded" || checkStatus === "error"
          ? t("actions.close")
          : t("actions.cancel")
      }
      okButtonProps={{
        disabled: checkStatus === "succeeded" || checkStatus === "error",
        // not `confirmLoading`: the modal then ignores the cancel button, and
        // a run (above all one waiting on the request limit) must be stoppable
        loading: checkStatus === "loading",
        icon: <CheckOutlined />,
      }}
      maskClosable={false}
    >
      <Heading $margin="0 0 20px" style={{ fontSize: "1.2rem" }}>
        <CheckCircleOutlined
          style={{
            marginRight: "5px",
            color: "#7ebe9a",
            fontSize: "1.2rem",
          }}
        />{" "}
        Checagem Rápida
      </Heading>

      {checkStatus === "idle" && (
        <>
          {skippedCount > 0 && (
            <Alert
              type="info"
              showIcon
              data-kb="prioritization.multipleCheck.skipped"
              style={{ marginBottom: "15px" }}
              title={t("messages.multipleCheckSkipped", {
                count: skippedCount,
              })}
            />
          )}
          <p>Os registros abaixo serão checados:</p>

          <CardTable
            bordered
            columns={columns}
            rowKey="idPrescription"
            dataSource={list}
            pagination={false}
            size="small"
            scroll={{
              y: 400,
            }}
          />
          <Form>
            <div className={`form-row`}>
              <div
                className="form-input-checkbox-single"
                style={{ padding: "0.5rem 1rem", marginTop: "20px" }}
              >
                *Ao confirmar, você declara ciência da ação de checagem rápida,
                sem análise detalhada da situação atual do paciente.
              </div>
            </div>
          </Form>
        </>
      )}

      {(checkStatus === "loading" || checkStatus === "succeeded") && (
        <>
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <Progress
              type="circle"
              percent={Math.round(progressPercentage)}
              strokeColor={{
                "0%": "rgb(112, 189, 196)",
                "100%": "rgb(126, 190, 154)",
              }}
            />
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              flexDirection: "column",
              marginTop: "15px",
              marginBottom: "20px",
            }}
          >
            <Heading $size="16px">
              {checkStatus === "loading"
                ? "Efetuando checagem..."
                : "Checagem finalizada com sucesso"}
            </Heading>
            {checkStatus === "loading" && waitSeconds !== null && (
              <Alert
                type="info"
                showIcon
                style={{ marginTop: "15px" }}
                title={t("messages.rateLimitWaiting", {
                  seconds: Math.ceil(waitSeconds),
                })}
              />
            )}
          </div>
        </>
      )}

      {checkStatus === "error" && (
        <Result
          status="error"
          title="Não foi possível checar todas as prescrições."
          subTitle="Abaixo a lista de prescrições em que a checagem não foi efetuada:"
        >
          {checkErrorMessage.map((e, i) => (
            <Alert
              message={e}
              type="error"
              key={i}
              style={{ marginTop: "10px" }}
            />
          ))}
        </Result>
      )}
    </DefaultModal>
  );
}
