import { useTranslation } from "react-i18next";
import { Collapse } from "antd";

import { Explanation } from "./SegmentExplanation.style";

interface SegmentExplanationProps {
  // open on a first visit, closed when the person comes back to a draft
  defaultOpen: boolean;
}

/** What a segment is in NoHarm and how to group departments into one. */
export function SegmentExplanation({ defaultOpen }: SegmentExplanationProps) {
  const { t } = useTranslation();
  const rules = t("segmentDraft.explanation.rules", {
    returnObjects: true,
    defaultValue: [],
  }) as string[];

  return (
    <Explanation data-kb="segmentDraft.explanation">
      <Collapse
        defaultActiveKey={defaultOpen ? ["explanation"] : []}
        items={[
          {
            key: "explanation",
            label: t("segmentDraft.explanation.title"),
            children: (
              <>
                <p>{t("segmentDraft.explanation.what")}</p>
                <p>{t("segmentDraft.explanation.references")}</p>
                <p>{t("segmentDraft.explanation.howTo")}</p>
                {Array.isArray(rules) && (
                  <ul>
                    {rules.map((rule) => (
                      <li key={rule}>{rule}</li>
                    ))}
                  </ul>
                )}
              </>
            ),
          },
        ]}
      />
    </Explanation>
  );
}
