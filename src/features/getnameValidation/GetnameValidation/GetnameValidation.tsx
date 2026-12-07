import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Tag } from "antd";
import {
  CheckCircleFilled,
  ClockCircleOutlined,
  CloseCircleFilled,
  CopyOutlined,
  ExclamationCircleFilled,
  ExportOutlined,
  LoadingOutlined,
  MinusCircleOutlined,
  PlayCircleOutlined,
  ReloadOutlined,
} from "@ant-design/icons";

import api from "services/api";
import { useLinkToken } from "hooks/useLinkToken";
import Button from "components/Button";

import {
  CheckId,
  ICheck,
  IReceipt,
  IValidationPlan,
  Observation,
  observationOptions,
  receiptToText,
  runGetnameValidation,
  serverOf,
  watchPermissions,
} from "../getnameDiagnostics";
import {
  Brand,
  BrandEN,
  CheckIcon,
  CheckList,
  Guide,
  PageContainer,
  Resolution,
  ValidationCard,
} from "./GetnameValidation.style";

type Phase = "loading" | "invalid" | "error" | "ready" | "running" | "done";
type SaveState = "idle" | "saving" | "saved" | "error";
type Owner = "you" | "it" | "noharm";

// every step the test can run, in the order it runs them
const CHECK_ORDER: CheckId[] = [
  "config",
  "environment",
  "manual",
  "permission",
  "reachability",
  "health",
  "database",
  "auth_config",
  "lookup",
  "lookup_multiple",
];

// Who has to act on each diagnosis. The person in front of the page only runs
// the test: they are asked for something only when it is in their own browser
// ("you"). Everything else already reached the NoHarm team with the saved
// result, and when the hospital's IT has to act ("it") it is the NoHarm team
// that contacts it - the ticket carries the message to send (backend).
const OWNERS: Record<string, Owner> = {
  legacy_version: "noharm",
  certificate_accepted: "noharm",
  not_configured: "noharm",
  mixed_content: "noharm",
  local_network_denied: "you",
  permission_pending: "you",
  unreachable_timeout: "it",
  unreachable: "you",
  certificate: "noharm",
  connection_refused: "noharm",
  dns: "it",
  blocked_by_browser: "you",
  cors: "noharm",
  http_error: "noharm",
  unhealthy_database: "noharm",
  auth_mismatch: "noharm",
  auth_secret_mismatch: "noharm",
  lookup_error: "noharm",
};

const OWNER_COLORS: Record<Owner, string> = {
  you: "gold",
  it: "blue",
  noharm: "green",
};

const STATUS_ICONS: Record<string, React.ReactNode> = {
  passed: <CheckCircleFilled />,
  failed: <CloseCircleFilled />,
  warning: <ExclamationCircleFilled />,
  skipped: <MinusCircleOutlined />,
  running: <LoadingOutlined />,
  pending: <ClockCircleOutlined />,
};

export function GetnameValidation() {
  const { t, i18n } = useTranslation();
  const addressToken = useLinkToken();
  // the page belongs to the link it was opened with: the plan it shows and
  // the receipt it saves go with that token, whatever the address says later
  const [token] = useState(addressToken);

  // an address with no token is a link copied by half: nothing to load
  const [phase, setPhase] = useState<Phase>(token ? "loading" : "invalid");
  const [plan, setPlan] = useState<IValidationPlan | null>(null);
  const [checks, setChecks] = useState<ICheck[]>([]);
  const [running, setRunning] = useState<CheckId | null>(null);
  const [receipt, setReceipt] = useState<IReceipt | null>(null);
  const [permissionPrompt, setPermissionPrompt] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [ticket, setTicket] = useState<string | null>(null);
  const [runs, setRuns] = useState(0);
  const [copied, setCopied] = useState(false);
  // the getname was opened in a tab of its own (guided step of "unreachable")
  const [opened, setOpened] = useState(false);

  // another link pasted in this tab changes only the fragment: open it as a
  // page of its own
  useEffect(() => {
    if (addressToken && addressToken !== token) window.location.reload();
  }, [addressToken, token]);

  useEffect(() => {
    if (!token) return;

    // an answer that arrives after the page moved on is ignored
    let current = true;

    api.getnameValidation
      .getPlan(token)
      .then((response: any) => {
        if (!current) return;
        const data: IValidationPlan = response.data.data;

        setPlan(data);
        setRuns(data.runs ?? 0);
        setPhase(data.valid ? "ready" : "invalid");
      })
      .catch(() => {
        // an unknown link comes back as valid:false; only a transport or
        // server fault lands here
        if (current) setPhase("error");
      });

    return () => {
      current = false;
    };
  }, [token]);

  const save = useCallback(
    (result: IReceipt) => {
      setSaveState("saving");

      api.getnameValidation
        .saveResult(token, result)
        .then((response: any) => {
          setTicket(response.data.data.ticket ?? null);
          // a run was saved either way: never count backwards
          setRuns((previous) => response.data.data.runs ?? previous + 1);
          setSaveState("saved");
        })
        .catch(() => {
          setSaveState("error");
        });
    },
    [token],
  );

  // Set and read synchronously: two triggers in the same tick (the browser
  // reports a permission change once per alias of the permission) must not
  // start two runs before React has re-rendered.
  const runningRef = useRef(false);
  // The person said the browser asks nothing: from then on the runs of this
  // page do not wait for a permission prompt again. Said, never guessed: a
  // prompt left unanswered and a getname that is silent look the same here.
  const skipPermissionRef = useRef(false);

  const start = async (
    observation?: Observation,
    { skipPermission = false } = {},
  ) => {
    if (!plan || !token || runningRef.current) return;

    skipPermissionRef.current ||= skipPermission;

    runningRef.current = true;
    setPhase("running");
    setChecks([]);
    setReceipt(null);
    setPermissionPrompt(false);
    setSaveState("idle");
    setCopied(false);
    setOpened(false);

    const result = await runGetnameValidation(plan, {
      observation,
      skipPermissionWait: skipPermissionRef.current,
      getAuthToken: async () => {
        const response: any = await api.getnameValidation.getAuthToken(token);

        return response.data.data.token;
      },
      onProgress: (current, step) => {
        setChecks(current);
        setRunning(step);
      },
      onPermissionPrompt: () => setPermissionPrompt(true),
    });

    runningRef.current = false;
    setPermissionPrompt(false);
    setRunning(null);
    setChecks(result.checks);
    setReceipt(result);
    setPhase("done");
    save(result);
  };

  const spent = plan?.maxRuns !== undefined && runs >= plan.maxRuns;
  const canRetest = phase === "done" && !spent && saveState !== "saving";

  // the person was told to allow the local network in the site settings: the
  // test starts again by itself when the browser reports the change
  const retest = useRef<() => void>(() => {});
  useEffect(() => {
    retest.current = () => {
      if (canRetest) start();
    };
  });
  const blockedByPermission =
    phase === "done" &&
    (receipt?.diagnosis === "local_network_denied" ||
      receipt?.diagnosis === "permission_pending");
  useEffect(() => {
    if (!blockedByPermission) return;

    return watchPermissions(() => retest.current());
  }, [blockedByPermission]);

  const copyReceipt = () => {
    if (!plan || !receipt) return;

    navigator.clipboard
      ?.writeText(receiptToText(plan, receipt, ticket))
      .then(() => setCopied(true))
      .catch(() => setCopied(false));
  };

  // host, port and origin, for the texts that name them
  const context = () => ({
    origin: window.location.origin,
    host: (plan && serverOf(plan)?.host) ?? "",
    port: (plan && serverOf(plan)?.port) ?? "",
    protocol: (plan && serverOf(plan)?.protocol) ?? "",
  });

  const checkMessage = (check: ICheck) => {
    const parts = [];

    if (check.code) {
      parts.push(
        t(`getnameValidation.codes.${check.code}`, {
          defaultValue: check.code,
        }),
      );
    }
    if (check.httpStatus !== undefined && check.status !== "passed") {
      parts.push(`HTTP ${check.httpStatus}`);
    }
    if (check.detail) {
      parts.push(check.detail);
    }

    return parts.join(" · ");
  };

  const renderChecks = () => {
    const done = new Map(checks.map((check) => [check.id, check]));
    const visible = CHECK_ORDER.filter(
      (id) => done.has(id) || (phase === "running" && id !== "manual"),
    );

    return (
      <CheckList data-kb="getnameValidation.checks">
        {visible.map((id) => {
          const check = done.get(id);
          const status =
            check?.status ?? (running === id ? "running" : "pending");

          return (
            <li key={id} data-check={id} data-status={status}>
              <CheckIcon $status={status}>{STATUS_ICONS[status]}</CheckIcon>
              <span className="check-label">
                {t(`getnameValidation.checks.${id}`)}
              </span>
              <span className="check-time">
                {check?.durationMs !== undefined
                  ? `${check.durationMs} ms`
                  : ""}
              </span>
              {check && checkMessage(check) && (
                <span className="check-message">{checkMessage(check)}</span>
              )}
            </li>
          );
        })}
      </CheckList>
    );
  };

  // "unreachable": the browser hides the reason from the page and shows it in
  // a tab. Two clicks: open the getname, say what showed up; the test runs
  // again with the answer, which names the cause and goes with the receipt
  const renderGuide = () => {
    // serverOf only answers for a http(s) address: the link below opens it
    if (!plan?.baseUrl || !serverOf(plan)) return null;

    return (
      <Guide data-kb="getnameValidation.guide">
        <div className="guide-step">
          <span className="guide-number">1</span>
          {t("getnameValidation.guide.step1")}
        </div>
        <Button
          type="primary"
          icon={<ExportOutlined />}
          href={plan.baseUrl}
          target="_blank"
          rel="noreferrer"
          onClick={() => setOpened(true)}
        >
          {t("getnameValidation.guide.open")}
        </Button>

        <div className="guide-step">
          <span className="guide-number">2</span>
          {t("getnameValidation.guide.step2")}
        </div>
        <div className="guide-options">
          {observationOptions(plan).map((option) => (
            <button
              key={option}
              type="button"
              className="guide-option"
              data-observation={option}
              disabled={!opened || !canRetest}
              onClick={() => start(option)}
            >
              <span className="guide-option-label">
                {t(`getnameValidation.guide.options.${option}.label`)}
              </span>
              <span className="guide-option-hint">
                {t(`getnameValidation.guide.options.${option}.hint`)}
              </span>
            </button>
          ))}
        </div>
        <p className="guide-note">{t("getnameValidation.guide.afterAnswer")}</p>
      </Guide>
    );
  };

  const renderResolution = (diagnosis: string) => {
    const owner = OWNERS[diagnosis];
    const steps = t(`getnameValidation.diagnosis.${diagnosis}.steps`, {
      ...context(),
      returnObjects: true,
      defaultValue: [],
    }) as string[];

    if (!owner) return null;

    // the texts of what the NoHarm team takes from here, alone or with IT
    const handled = owner === "it" ? "withIt" : "noharm";

    return (
      <Resolution data-owner={owner}>
        <div className="owner">
          {t("getnameValidation.owner.label")}:
          <Tag color={OWNER_COLORS[owner]}>
            {t(`getnameValidation.owner.${owner}`)}
          </Tag>
        </div>

        {owner !== "you" && (
          <p className="owner-notice">
            {saveState === "saved"
              ? t(
                  `getnameValidation.${handled}.${ticket ? "saved" : "savedNoTicket"}`,
                  { ticket },
                )
              : saveState === "error"
                ? t(`getnameValidation.${handled}.unsaved`)
                : t("getnameValidation.saving")}
          </p>
        )}

        {/* a single step is a remark, not a sequence */}
        {Array.isArray(steps) && steps.length === 1 && (
          <p className="owner-notice">{steps[0]}</p>
        )}
        {Array.isArray(steps) && steps.length > 1 && (
          <ol>
            {steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        )}

        {diagnosis === "unreachable" && renderGuide()}

        {/* a browser that reports the permission as unanswered and never
            asks: the way out is the person saying so */}
        {diagnosis === "permission_pending" && (
          <p className="owner-notice">
            {t("getnameValidation.permissionSkip.question")}{" "}
            <Button
              type="link"
              size="small"
              data-kb="getnameValidation.permissionSkip"
              disabled={!canRetest}
              onClick={() => start(undefined, { skipPermission: true })}
            >
              {t("getnameValidation.permissionSkip.action")}
            </Button>
          </p>
        )}

      </Resolution>
    );
  };

  const renderVerdict = () => {
    if (!receipt || !plan) return null;

    const type =
      receipt.status === "passed"
        ? receipt.diagnosis === "ok"
          ? "success"
          : "warning"
        : receipt.status === "not_applicable"
          ? "info"
          : "error";

    return (
      <Alert
        data-kb="getnameValidation.verdict"
        data-diagnosis={receipt.diagnosis}
        type={type}
        showIcon
        title={t(`getnameValidation.diagnosis.${receipt.diagnosis}.title`, {
          ...context(),
          defaultValue: receipt.diagnosis,
        })}
        description={
          <>
            <div>
              {t(
                `getnameValidation.diagnosis.${receipt.diagnosis}.description`,
                { ...context(), defaultValue: "" },
              )}
            </div>
            {renderResolution(receipt.diagnosis)}
          </>
        }
      />
    );
  };

  const renderSaved = () => {
    if (saveState === "saving") {
      return <p className="saved">{t("getnameValidation.saving")}</p>;
    }

    if (saveState === "saved") {
      return (
        <p className="saved" data-kb="getnameValidation.saved">
          {ticket
            ? t("getnameValidation.savedWithTicket", { ticket })
            : t("getnameValidation.savedWithoutTicket")}
        </p>
      );
    }

    if (saveState === "error") {
      return (
        <Alert
          className="notice"
          style={{ marginTop: 16 }}
          type="warning"
          showIcon
          title={t("getnameValidation.saveError")}
          action={
            <Button size="small" onClick={() => receipt && save(receipt)}>
              {t("getnameValidation.saveRetry")}
            </Button>
          }
        />
      );
    }

    return null;
  };

  return (
    <PageContainer>
      {i18n.language?.startsWith("en") ? (
        <BrandEN title="noHarm.ai" />
      ) : (
        <Brand title="noHarm.ai" />
      )}

      <ValidationCard>
        <h1 data-kb="getnameValidation.title">
          {t("getnameValidation.pageTitle")}
        </h1>

        {phase === "loading" && (
          <p className="subtitle">
            <LoadingOutlined /> {t("getnameValidation.loading")}
          </p>
        )}

        {phase === "invalid" && (
          <Alert
            type="error"
            showIcon
            title={t("getnameValidation.invalid.title")}
            description={t(
              `getnameValidation.invalid.${plan?.reason ?? "unknown"}`,
            )}
          />
        )}

        {phase === "error" && (
          <Alert
            type="error"
            showIcon
            title={t("getnameValidation.loadError.title")}
            description={t("getnameValidation.loadError.description")}
          />
        )}

        {(phase === "ready" || phase === "running" || phase === "done") &&
          plan && (
            <>
              <p className="subtitle">{t("getnameValidation.subtitle")}</p>

              <dl className="target">
                <dt>{t("getnameValidation.hospital")}</dt>
                <dd>{plan.schema}</dd>
                {plan.baseUrl && (
                  <>
                    <dt>{t("getnameValidation.address")}</dt>
                    <dd>{plan.baseUrl}</dd>
                  </>
                )}
                {plan.expiresAt && (
                  <>
                    <dt>{t("getnameValidation.expiresAt")}</dt>
                    <dd>
                      {new Date(plan.expiresAt).toLocaleString(i18n.language)}
                    </dd>
                  </>
                )}
              </dl>

              {phase === "ready" && (
                <Alert
                  className="notice"
                  type="info"
                  showIcon
                  title={t("getnameValidation.before.title")}
                  description={t("getnameValidation.before.description")}
                />
              )}

              {/* only while the answer is awaited: once the permission is
                  settled the test is the getname's again */}
              {permissionPrompt && running === "permission" && (
                <Alert
                  className="notice"
                  data-kb="getnameValidation.permissionPrompt"
                  type="warning"
                  showIcon
                  title={t("getnameValidation.permissionPrompt.title")}
                  description={t(
                    "getnameValidation.permissionPrompt.description",
                  )}
                />
              )}

              {phase === "done" && renderVerdict()}

              {phase !== "ready" && renderChecks()}

              {phase === "done" && renderSaved()}

              <div className="actions">
                {phase === "ready" && (
                  <Button
                    type="primary"
                    icon={<PlayCircleOutlined />}
                    onClick={() => start()}
                  >
                    {t("getnameValidation.start")}
                  </Button>
                )}

                {phase === "running" && (
                  <Button type="primary" loading>
                    {t("getnameValidation.running")}
                  </Button>
                )}

                {phase === "done" && (
                  <>
                    <Button
                      type={
                        receipt?.diagnosis === "unreachable"
                          ? "default"
                          : "primary"
                      }
                      icon={<ReloadOutlined />}
                      onClick={() => start()}
                      disabled={!canRetest}
                    >
                      {t("getnameValidation.again")}
                    </Button>
                    <Button icon={<CopyOutlined />} onClick={copyReceipt}>
                      {copied
                        ? t("getnameValidation.copied")
                        : t("getnameValidation.copy")}
                    </Button>
                  </>
                )}
              </div>

              {phase === "done" && spent && (
                <p className="saved">{t("getnameValidation.spent")}</p>
              )}
            </>
          )}
      </ValidationCard>
    </PageContainer>
  );
}
