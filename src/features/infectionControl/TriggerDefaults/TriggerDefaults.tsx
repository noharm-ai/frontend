import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Empty, Spin, Switch } from "antd";
import styled from "styled-components";

import notification from "components/notification";
import Permission from "models/Permission";
import PermissionService from "services/PermissionService";
import { getErrorMessage } from "utils/errorHandler";
import { useAppDispatch } from "src/store";

import {
  fetchTriggerDefaults,
  ITriggerDefaultsSaved,
  saveTriggerDefaults,
} from "../InfectionControlListSlice";
import { ITriggerDefaults } from "../InfectionControlSlice";
import { SettingVersions } from "../InfectionControlSettings/SettingVersions/SettingVersions";

type TriggerKey = keyof ITriggerDefaults;

// the fixed triggers, in the order the review lists them, with its labels
const TRIGGERS: { key: TriggerKey; label: string }[] = [
  { key: "expired", label: "infectionControl.review.triggerExpired" },
  { key: "posologyChanged", label: "infectionControl.review.triggerPosology" },
  { key: "cultureResult", label: "infectionControl.review.triggerCulture" },
];

const Body = styled.div`
  .trigger-defaults-description {
    margin-bottom: 12px;
  }

  .trigger-defaults-loading {
    display: flex;
    justify-content: center;
    padding: 16px 0;
  }

  .trigger-defaults-list {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .trigger-default {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 6px 0;
  }

  .previous-list {
    list-style: none;
    margin: 4px 0 0;
    padding: 0;
  }
`;

/**
 * Whether each fixed trigger of a drug evaluation (the evaluation expiring,
 * the posology changing, a culture result released) starts on when the drug
 * is evaluated for the first time; a drug evaluated before starts with the
 * choices of its last evaluation. All on while the schema never chose. Anyone
 * who sees the worklist reads them; only the infection control
 * (WRITE_INFECTION_CONTROL) changes them, each switch saved at once. A section
 * of the pending triggers tab of the settings (PendingTriggerSettings)
 */
export function TriggerDefaults() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const canEdit = PermissionService().has(Permission.WRITE_INFECTION_CONTROL);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  // the trigger being saved
  const [saving, setSaving] = useState<TriggerKey | null>(null);
  const [saved, setSaved] = useState<ITriggerDefaultsSaved | null>(null);

  /** Fetches the defaults (the loading state is set by the caller) */
  const fetchDefaults = () =>
    (dispatch(fetchTriggerDefaults()) as Promise<any>).then((response) => {
      setLoading(false);
      if (response.error) {
        setFailed(true);
        return;
      }
      setSaved(response.payload);
    });

  const load = () => {
    setLoading(true);
    setFailed(false);
    fetchDefaults();
  };

  // loaded each time the settings open (the modal is destroyed on close)
  useEffect(() => {
    fetchDefaults();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // the other two are sent as they are now, fetched again right before the
  // save, so a change someone made meanwhile in another tab is kept
  const toggle = async (key: TriggerKey, on: boolean) => {
    setSaving(key);
    const current: any = await dispatch(fetchTriggerDefaults());
    if (current.error) {
      setSaving(null);
      notification.error({ message: getErrorMessage(current, t) });
      return;
    }
    const fresh: ITriggerDefaultsSaved = current.payload;
    const response: any = await dispatch(
      saveTriggerDefaults({
        expired: fresh.expired,
        posologyChanged: fresh.posologyChanged,
        cultureResult: fresh.cultureResult,
        [key]: on,
      }),
    );
    setSaving(null);
    if (response.error) {
      notification.error({ message: getErrorMessage(response, t) });
      setSaved(fresh);
      return;
    }
    notification.success({
      message: t("infectionControl.triggerDefaults.saved"),
    });
    setSaved(response.payload);
  };

  const stateLabel = (on: boolean) =>
    t(
      on
        ? "infectionControl.triggerDefaults.on"
        : "infectionControl.triggerDefaults.off",
    );

  const previous = saved?.previous;

  return (
    <Body
      data-kb="infectionControl.triggerDefaults.settings"
      data-testid="trigger-defaults"
    >
      <h3 className="settings-section-title">
        {t("infectionControl.triggerDefaults.title")}
      </h3>
      <div className="trigger-defaults-description muted">
        {t("infectionControl.triggerDefaults.description")}
      </div>

      {loading ? (
        <div className="trigger-defaults-loading">
          <Spin />
        </div>
      ) : failed || !saved ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={t("infectionControl.triggerDefaults.loadError")}
        >
          <Button onClick={load}>{t("infectionControl.retry")}</Button>
        </Empty>
      ) : (
        <>
          <ul className="trigger-defaults-list">
            {TRIGGERS.map(({ key, label }) => (
              <li
                key={key}
                className="trigger-default"
                data-testid={`trigger-default-${key}`}
              >
                <Switch
                  size="small"
                  aria-label={t(label)}
                  checked={saved[key]}
                  disabled={!canEdit || (saving !== null && saving !== key)}
                  loading={saving === key}
                  onChange={(on) => toggle(key, on)}
                />
                <span>{t(label)}</span>
              </li>
            ))}
          </ul>

          <SettingVersions
            current={saved}
            previous={previous}
            renderPrevious={() =>
              previous && (
                <ul className="previous-list">
                  {TRIGGERS.map(({ key, label }) => (
                    <li key={key}>
                      {t(label)}:{" "}
                      <span className="muted">{stateLabel(previous[key])}</span>
                    </li>
                  ))}
                </ul>
              )
            }
          />
        </>
      )}
    </Body>
  );
}
