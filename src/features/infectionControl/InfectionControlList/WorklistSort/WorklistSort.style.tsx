import styled from "styled-components";
import { timingFunctions } from "polished";

import { get } from "styles/utils";

// "Priorizar por", as the prescription prioritization shows it: the label
// above, the order in the accent color and the round direction button
export const SortBox = styled.div`
  .sort-label {
    color: ${get("colors.text")};
    font-weight: 500;
  }

  .sort-value {
    align-items: center;
    display: flex;
    gap: 5px;
  }

  .sort-select {
    width: 200px;

    &.ant-select {
      background-color: ${get("colors.accentSecondary")};
    }

    .ant-select-content-has-value {
      color: #fff;
      font-weight: 500;
    }

    .ant-select-suffix {
      color: #fff;
    }
  }

  .order-desc,
  .order-asc {
    transition: transform 0.3s ${timingFunctions("easeOutQuint")};
  }

  .order-desc {
    transform: rotate(180deg);
  }
`;
