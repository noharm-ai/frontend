import { useTranslation } from "react-i18next";
import { ArrowRightOutlined } from "@ant-design/icons";

import Button from "components/Button";

import { Explanation } from "./SegmentExplanation.style";

interface SegmentExplanationProps {
  // takes the person to the segments, once they have read this
  onContinue: () => void;
}

/** The first step of the page: what a segment is in NoHarm and how to group departments into one. */
export function SegmentExplanation({ onContinue }: SegmentExplanationProps) {
  const { t } = useTranslation();
  const rules = t("segmentDraft.explanation.rules", {
    returnObjects: true,
    defaultValue: [],
  }) as string[];

  return (
    <Explanation
      data-kb="segmentDraft.explanation"
      aria-labelledby="segment-draft-explanation"
    >
      <h2 id="segment-draft-explanation">
        {t("segmentDraft.explanation.title")}
      </h2>
      <p>{t("segmentDraft.explanation.what")}</p>
      <p>{t("segmentDraft.explanation.references")}</p>
      <h3>{t("segmentDraft.explanation.howTo")}</h3>
      {Array.isArray(rules) && (
        <ul>
          {rules.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      )}

      <div className="continue">
        <Button type="primary" size="large" onClick={onContinue}>
          {t("segmentDraft.explanation.continue")} <ArrowRightOutlined />
        </Button>
      </div>
    </Explanation>
  );
}
