import { useTranslation } from "react-i18next";

import Tag from "components/Tag";
import { InfectionControlStatusEnum } from "models/InfectionControlEnum";

interface InfectionControlStatusTagProps {
  // InfectionControlStatusEnum, null when the admission is not followed
  status: number | null | undefined;
  variant?: "outlined" | "filled";
  icon?: React.ReactNode;
  style?: React.CSSProperties;
}

/**
 * Where an admission stands in the infection control follow-up: pending,
 * revised, closed, or not followed at all
 */
export function InfectionControlStatusTag({
  status,
  variant,
  icon,
  style,
}: InfectionControlStatusTagProps) {
  const { t } = useTranslation();

  return (
    <Tag
      variant={variant}
      color={InfectionControlStatusEnum.getColor(status)}
      icon={icon}
      style={style}
      data-testid="infection-control-status-tag"
    >
      {status != null
        ? t(`infectionControl.followUp.status.${status}`)
        : t("infectionControl.followUp.notFollowed")}
    </Tag>
  );
}
