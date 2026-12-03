import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Input, Popconfirm, Progress, Result, Steps } from "antd";
import {
  LoadingOutlined,
  ReloadOutlined,
  SendOutlined,
} from "@ant-design/icons";

import api from "services/api";
import { useLinkToken } from "hooks/useLinkToken";
import Button from "components/Button";

import {
  FILTER_ALL,
  IDraftState,
  ISegmentDraftLink,
  MAX_NOTE_LENGTH,
  SegmentFilter,
  addSegment,
  availableSegments,
  assign,
  buildPayload,
  countBySegment,
  draftSignature,
  initialState,
  optionalSegmentsInUse,
  progress,
  removeSegment,
  setNote,
  validateDraft,
} from "../segmentDraftState";
import { SegmentExplanation } from "../SegmentExplanation/SegmentExplanation";
import { SegmentList } from "../SegmentList/SegmentList";
import { DepartmentTable } from "../DepartmentTable/DepartmentTable";
import {
  Brand,
  BrandEN,
  DraftCard,
  NoteField,
  PageContainer,
  ProgressRow,
  SaveBar,
  SaveFeedback,
  StepsRow,
  Workspace,
} from "./SegmentDraft.style";

// "sent": the link sent its draft, and a link sends one: nothing to edit
type Phase = "loading" | "invalid" | "error" | "ready" | "sent";

// first what a segment is, then the segments themselves
const STEP_EXPLANATION = 0;
const STEP_SEGMENTS = 1;

// in this tab, the explanation was read: a reload (as after a conflict)
// goes back to the segments instead of making the person read it again
const EXPLANATION_READ_KEY = "segmentDraft.explanationRead";

/** Whether the explanation was already read in this tab. */
const explanationRead = () => {
  try {
    return sessionStorage.getItem(EXPLANATION_READ_KEY) === "1";
  } catch {
    return false;
  }
};

/** Remembers, for this tab, that the explanation was read. */
const markExplanationRead = () => {
  try {
    sessionStorage.setItem(EXPLANATION_READ_KEY, "1");
  } catch {
    // storage blocked: the explanation simply shows again on a reload
  }
};

type SaveError =
  | { kind: "invalid"; message?: string }
  | { kind: "conflict" }
  | { kind: "generic" };

/** The public page where a hospital groups its departments into segments and saves a draft for the NoHarm team. */
export function SegmentDraft() {
  const { t, i18n } = useTranslation();
  const token = useLinkToken();

  // an address with no token is a link copied by half: nothing to load
  const [phase, setPhase] = useState<Phase>(token ? "loading" : "invalid");
  const [link, setLink] = useState<ISegmentDraftLink | null>(null);
  const [draft, setDraft] = useState<IDraftState | null>(null);
  // signature of the draft as last saved (or as loaded): the unsaved changes
  const [savedSignature, setSavedSignature] = useState("");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<SaveError | null>(null);
  // the link stopped working on a save: what was not saved is lost
  const [lostChanges, setLostChanges] = useState(false);
  const [segmentFilter, setSegmentFilter] = useState<SegmentFilter>(FILTER_ALL);
  // every visit starts with the explanation; the segments come after it
  const [step, setStep] = useState(() =>
    explanationRead() ? STEP_SEGMENTS : STEP_EXPLANATION,
  );
  const stepsRef = useRef<HTMLDivElement>(null);

  // a reload the page asked for itself must not warn about leaving
  const leaving = useRef(false);

  useEffect(() => {
    if (!token) return;

    api.segmentDraft
      .get(token)
      .then((response: any) => {
        const data: ISegmentDraftLink = response.data.data;

        setLink(data);
        if (!data.valid) {
          setPhase("invalid");
          return;
        }

        const state = initialState(data);
        setDraft(state);
        setSavedSignature(draftSignature(state, data.departments ?? []));
        setSavedAt(data.draft?.savedAt ?? null);
        setPhase("ready");
      })
      .catch(() => {
        // an unknown link comes back as valid:false; only a transport or
        // server fault lands here
        setPhase("error");
      });
  }, [token]);

  /** Moves to a step and brings its top into view. */
  const goToStep = (next: number) => {
    setStep(next);
    stepsRef.current?.scrollIntoView?.({ block: "start" });
  };

  const departments = useMemo(() => link?.departments ?? [], [link]);
  const hospitals = useMemo(() => link?.hospitals ?? [], [link]);
  const catalog = useMemo(() => link?.catalog ?? [], [link]);

  const dirty = useMemo(
    () =>
      draft !== null &&
      phase === "ready" &&
      draftSignature(draft, departments) !== savedSignature,
    [draft, departments, savedSignature, phase],
  );

  useEffect(() => {
    if (!dirty) return;

    const warn = (event: BeforeUnloadEvent) => {
      if (leaving.current) return;
      event.preventDefault();
      // older browsers only ask when returnValue is set
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);

    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const counts = useMemo(
    () => (draft ? countBySegment(draft) : new Map<string | null, number>()),
    [draft],
  );

  const update = useCallback((change: (state: IDraftState) => IDraftState) => {
    setDraft((current) => (current ? change(current) : current));
  }, []);

  const onAssign = useCallback(
    (keys: string[], segment: string | null) =>
      update((state) => assign(state, keys, segment)),
    [update],
  );

  const conflict = saveError?.kind === "conflict";

  const save = () => {
    if (!token || !draft || saving) return;

    if (validateDraft(draft).length > 0) {
      setSaveError({
        kind: "invalid",
        message: t("segmentDraft.saveError.local"),
      });
      return;
    }

    const payload = buildPayload(draft, departments);
    const signature = draftSignature(draft, departments);

    setSaving(true);
    setSaveError(null);

    api.segmentDraft
      .save(token, payload)
      .then((response: any) => {
        const data = response.data.data;

        // the link sent its draft and is spent: the page has nothing left
        // to edit, and nothing unsent to warn about on leaving
        setSavedSignature(signature);
        setSavedAt(data.savedAt ?? new Date().toISOString());
        setPhase("sent");
        window.scrollTo?.({ top: 0 });
      })
      .catch((error: any) => {
        const status = error?.response?.status;

        if (status === 401) {
          // the link expired or was spent while the page was open
          leaving.current = true;
          setLink((current) => ({ ...(current ?? {}), valid: false, reason: null }));
          setLostChanges(true);
          setPhase("invalid");
        } else if (status === 409) {
          setSaveError({ kind: "conflict" });
        } else if (status === 400) {
          setSaveError({
            kind: "invalid",
            message: error?.response?.data?.message,
          });
        } else {
          setSaveError({ kind: "generic" });
        }
      })
      .finally(() => setSaving(false));
  };

  const reload = () => {
    leaving.current = true;
    window.location.reload();
  };

  const formatDate = (value: string) =>
    new Date(value).toLocaleString(i18n.language, {
      dateStyle: "short",
      timeStyle: "short",
    });

  const renderSaveFeedback = () => {
    if (!saveError) return null;

    if (saveError.kind === "conflict") {
      return (
        <Alert
          type="warning"
          showIcon
          data-save-error="conflict"
          title={t("segmentDraft.saveError.conflict.title")}
          description={t("segmentDraft.saveError.conflict.description")}
          action={
            <Button size="small" icon={<ReloadOutlined />} onClick={reload}>
              {t("segmentDraft.saveError.conflict.reload")}
            </Button>
          }
        />
      );
    }

    if (saveError.kind === "invalid") {
      return (
        <Alert
          type="error"
          showIcon
          data-save-error="invalid"
          title={t("segmentDraft.saveError.invalid")}
          description={saveError.message}
        />
      );
    }

    return (
      <Alert
        type="error"
        showIcon
        data-save-error="generic"
        title={t("segmentDraft.saveError.generic")}
      />
    );
  };

  const renderSaveStatus = () => {
    if (saving) {
      return <span className="save-status">{t("segmentDraft.save.saving")}</span>;
    }
    if (dirty) {
      return (
        <span className="save-status unsaved">
          {t("segmentDraft.save.unsaved")}
        </span>
      );
    }
    if (savedAt) {
      return (
        <span className="save-status">
          {t("segmentDraft.save.savedAt", { date: formatDate(savedAt) })}
        </span>
      );
    }

    return <span className="save-status">{t("segmentDraft.save.never")}</span>;
  };

  const renderReady = () => {
    if (!link || !draft) return null;

    return (
      <>
        <p className="subtitle">{t("segmentDraft.subtitle")}</p>

        <dl className="target">
          <dt>{t("segmentDraft.hospital")}</dt>
          <dd>{link.schema}</dd>
          {link.expiresAt && (
            <>
              <dt>{t("segmentDraft.expiresAt")}</dt>
              <dd>{new Date(link.expiresAt).toLocaleString(i18n.language)}</dd>
            </>
          )}
        </dl>

        {link.draft && (
          <p className="resumed" data-resumed-draft={link.draft.id}>
            {t("segmentDraft.draftNotice.resumed", {
              date: formatDate(link.draft.savedAt),
            })}
          </p>
        )}

        <StepsRow ref={stepsRef} data-kb="segmentDraft.steps">
          <Steps
            size="small"
            current={step}
            onChange={(next) => {
              // forward only through the explanation's button
              if (next < step) goToStep(next);
            }}
            items={[
              { title: t("segmentDraft.steps.explanation") },
              {
                title: t("segmentDraft.steps.segments"),
                disabled: step === STEP_EXPLANATION,
              },
            ]}
          />
        </StepsRow>

        {step === STEP_EXPLANATION ? (
          <SegmentExplanation
            onContinue={() => {
              markExplanationRead();
              goToStep(STEP_SEGMENTS);
            }}
          />
        ) : (
          renderSegments()
        )}
      </>
    );
  };

  const renderSegments = () => {
    if (!link || !draft) return null;

    const { assigned, total } = progress(draft);
    const optionalInUse = optionalSegmentsInUse(draft, catalog);
    const percent = total ? Math.round((assigned / total) * 100) : 0;
    // nothing new to save once a draft exists and matches the page
    const nothingToSave = !dirty && draft.baseDraftId !== null;
    const unassigned = total - assigned;

    return (
      <>
        <ProgressRow>
          <span className="progress-label" data-progress={`${assigned}/${total}`}>
            {t("segmentDraft.progress", { assigned, total })}
          </span>
          <Progress
            percent={percent}
            showInfo={false}
            strokeColor="#7ebe9a"
            aria-label={t("segmentDraft.progress", { assigned, total })}
          />
        </ProgressRow>

        {optionalInUse.length > 0 && (
          <Alert
            className="notice"
            data-testid="segment-draft-optional-warning"
            data-kb="segmentDraft.optionalWarning"
            type="warning"
            showIcon
            title={t("segmentDraft.segments.optionalWarning.title", {
              names: optionalInUse.join(", "),
              count: optionalInUse.length,
            })}
            description={t("segmentDraft.segments.optionalWarning.description")}
          />
        )}

        <Workspace>
          <SegmentList
            segments={draft.segments}
            counts={counts}
            total={total}
            filter={segmentFilter}
            available={availableSegments(draft, catalog)}
            onFilter={setSegmentFilter}
            onAdd={(name) => update((state) => addSegment(state, name).state)}
            onRemove={(key) => {
              update((state) => removeSegment(state, key));
              if (segmentFilter === key) setSegmentFilter(FILTER_ALL);
            }}
          />
          <DepartmentTable
            departments={departments}
            hospitals={hospitals}
            segments={draft.segments}
            assignments={draft.assignments}
            segmentFilter={segmentFilter}
            onSegmentFilter={setSegmentFilter}
            onAssign={onAssign}
          />
        </Workspace>

        <NoteField>
          <label htmlFor="segment-draft-note">{t("segmentDraft.note.label")}</label>
          <p className="note-hint">{t("segmentDraft.note.hint")}</p>
          <Input.TextArea
            id="segment-draft-note"
            value={draft.note}
            maxLength={MAX_NOTE_LENGTH}
            showCount
            autoSize={{ minRows: 3, maxRows: 8 }}
            placeholder={t("segmentDraft.note.placeholder")}
            onChange={(event) =>
              update((state) => setNote(state, event.target.value))
            }
          />
        </NoteField>

        <SaveBar data-kb="segmentDraft.save">
          {/* inside the sticky bar: what went wrong with a save is always
              in view, next to the button it is about */}
          {saveError && <SaveFeedback>{renderSaveFeedback()}</SaveFeedback>}

          <div>{renderSaveStatus()}</div>
          {/* a link sends one draft: the send is confirmed first */}
          <Popconfirm
            title={t("segmentDraft.save.confirm.title")}
            description={
              // the confirmation renders outside the card: styled inline
              <div style={{ maxWidth: 340 }}>
                <p style={{ margin: "4px 0" }}>
                  {t("segmentDraft.save.confirm.description")}
                </p>
                {unassigned > 0 && (
                  <p style={{ margin: "4px 0", fontWeight: 500 }}>
                    {t("segmentDraft.save.confirm.unassigned", {
                      count: unassigned,
                    })}
                  </p>
                )}
              </div>
            }
            okText={t("segmentDraft.save.confirm.ok")}
            cancelText={t("segmentDraft.save.confirm.cancel")}
            disabled={saving || conflict || nothingToSave}
            onConfirm={save}
          >
            <Button
              type="primary"
              icon={<SendOutlined />}
              loading={saving}
              disabled={saving || conflict || nothingToSave}
            >
              {t("segmentDraft.save.button")}
            </Button>
          </Popconfirm>
        </SaveBar>
      </>
    );
  };

  return (
    <PageContainer>
      {i18n.language?.startsWith("en") ? (
        <BrandEN title="noHarm.ai" />
      ) : (
        <Brand title="noHarm.ai" />
      )}

      <DraftCard>
        <h1 data-kb="segmentDraft.title">{t("segmentDraft.pageTitle")}</h1>

        {phase === "loading" && (
          <p className="subtitle">
            <LoadingOutlined /> {t("segmentDraft.loading")}
          </p>
        )}

        {phase === "invalid" && (
          <Alert
            type="error"
            showIcon
            title={t("segmentDraft.invalid.title")}
            description={
              <>
                <div>
                  {t(`segmentDraft.invalid.${link?.reason ?? "unknown"}`)}
                </div>
                {lostChanges && <div>{t("segmentDraft.invalid.lostChanges")}</div>}
              </>
            }
          />
        )}

        {phase === "error" && (
          <Alert
            type="error"
            showIcon
            title={t("segmentDraft.loadError.title")}
            description={t("segmentDraft.loadError.description")}
          />
        )}

        {phase === "ready" && renderReady()}

        {phase === "sent" && (
          <Result
            status="success"
            data-kb="segmentDraft.sent"
            title={t("segmentDraft.sent.title")}
            subTitle={
              <>
                <p>
                  {t("segmentDraft.sent.description", {
                    date: savedAt ? formatDate(savedAt) : "",
                  })}
                </p>
                <p>{t("segmentDraft.sent.linkSpent")}</p>
              </>
            }
          />
        )}
      </DraftCard>
    </PageContainer>
  );
}
