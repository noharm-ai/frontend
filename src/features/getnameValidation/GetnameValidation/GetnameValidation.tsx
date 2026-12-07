import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert } from "antd";
import {
  CopyOutlined,
  ExportOutlined,
  LoadingOutlined,
  PlayCircleOutlined,
  ReloadOutlined,
} from "@ant-design/icons";

import api from "services/api";
import { useLinkToken } from "hooks/useLinkToken";
import Button from "components/Button";

import {
  CheckId,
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
  Guide,
  PageContainer,
  Resolution,
  ValidationCard,
} from "./GetnameValidation.style";

type Phase = "loading" | "invalid" | "error" | "ready" | "running" | "done";
type SaveState = "idle" | "saving" | "saved" | "error";
type Owner = "you" | "it" | "noharm";

// The page says little: whether the names show up on this computer and, when
// they do not, what the person can do about it - which is nothing, most of
// the time. Why it failed (steps, addresses, codes, timings) is the receipt's,
// and the receipt goes to the NoHarm team with the saved result.
//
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

export function GetnameValidation() {
  const { t, i18n } = useTranslation();
  const addressToken = useLinkToken();
  // the page belongs to the link it was opened with: the plan it shows and
  // the receipt it saves go with that token, whatever the address says later
  const [token] = useState(addressToken);

  // an address with no token is a link copied by half: nothing to load
  const [phase, setPhase] = useState<Phase>(token ? "loading" : "invalid");
  const [plan, setPlan] = useState<IValidationPlan | null>(null);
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
      onProgress: (_checks, step) => setRunning(step),
      onPermissionPrompt: () => setPermissionPrompt(true),
    });

    runningRef.current = false;
    setPermissionPrompt(false);
    setRunning(null);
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

  // "unreachable": the browser hides the reason from the page and shows it in
  // a tab. Two clicks: open the service, say what showed up; the test runs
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
      </Guide>
    );
  };

  // What the person has to do, when the cause is in their own browser.
  const renderOwnSteps = (diagnosis: string) => {
    const steps = t(`getnameValidation.diagnosis.${diagnosis}.steps`, {
      returnObjects: true,
      defaultValue: [],
    }) as string[];

    return (
      <>
        {Array.isArray(steps) && steps.length > 0 && (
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
          <p className="resolution-note">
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
      </>
    );
  };

  // Anything else is for the NoHarm team, which already has the result: the
  // person is told only that, never why it failed nor to go after anyone.
  const renderHandled = (diagnosis: string) => (
    <>
      <p className="resolution-note">
        {saveState === "saved"
          ? t(
              `getnameValidation.handled.${ticket ? "saved" : "savedNoTicket"}`,
              { ticket },
            )
          : saveState === "error"
            ? t("getnameValidation.handled.unsaved")
            : t("getnameValidation.saving")}
      </p>
      {diagnosis === "unreachable_timeout" && (
        <p className="resolution-note">
          {t("getnameValidation.handled.outsideNetwork")}
        </p>
      )}
    </>
  );

  const renderVerdict = () => {
    if (!receipt || !plan) return null;

    const { status, diagnosis } = receipt;
    const owner = OWNERS[diagnosis];
    // one message per outcome, except where the person has something to do
    const message =
      status === "not_applicable"
        ? "verdict.notApplicable"
        : status === "passed"
          ? diagnosis === "ok"
            ? "verdict.passed"
            : "verdict.passedWithNote"
          : owner === "you"
            ? `diagnosis.${diagnosis}`
            : "verdict.failed";
    const type =
      status === "passed"
        ? diagnosis === "ok"
          ? "success"
          : "warning"
        : status === "not_applicable"
          ? "info"
          : owner === "you"
            ? "warning"
            : "error";

    return (
      <Alert
        data-kb="getnameValidation.verdict"
        data-diagnosis={diagnosis}
        type={type}
        showIcon
        title={t(`getnameValidation.${message}.title`)}
        description={
          <Resolution data-owner={status === "failed" ? owner : undefined}>
            {status !== "failed" ? (
              <p className="resolution-note">
                {t(`getnameValidation.${message}.description`)}
              </p>
            ) : owner === "you" ? (
              renderOwnSteps(diagnosis)
            ) : (
              renderHandled(diagnosis)
            )}
          </Resolution>
        }
      />
    );
  };

  // The NoHarm team is told about every run, and the page says so once the
  // result is with them, never before. A failure of theirs says it in the
  // verdict; any other run, the ones the person is fixing included, here.
  const renderSaved = () => {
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

    if (receipt?.status === "failed" && OWNERS[receipt.diagnosis] !== "you") {
      return null;
    }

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

              {phase === "running" && (
                <p className="progress" data-kb="getnameValidation.progress">
                  <LoadingOutlined /> {t("getnameValidation.progress")}
                </p>
              )}

              {phase === "done" && renderVerdict()}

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
                    {/* the receipt is for the NoHarm team, who gets it by
                        itself: by hand only when that failed */}
                    {saveState === "error" && (
                      <Button icon={<CopyOutlined />} onClick={copyReceipt}>
                        {copied
                          ? t("getnameValidation.copied")
                          : t("getnameValidation.copy")}
                      </Button>
                    )}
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
