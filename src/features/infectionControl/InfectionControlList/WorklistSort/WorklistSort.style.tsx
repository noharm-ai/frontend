import styled from "styled-components";
import { timingFunctions } from "polished";

import { get } from "styles/utils";

// "Priorizar por", as the prescription prioritization shows it: the label
// above, the criteria in the accent color, each with its direction arrow
export const SortBox = styled.div`
  .sort-label {
    color: ${get("colors.text")};
    font-weight: 500;

    span {
      cursor: help;
    }
  }

  .sort-select {
    min-width: 300px;
    max-width: 100%;
  }

  .sort-tag {
    align-items: center;
    background-color: ${get("colors.accentSecondary")};
    border-radius: 4px;
    color: #fff;
    display: inline-flex;
    font-weight: 500;
    gap: 4px;
    margin: 2px 4px 2px 0;
    padding: 0 4px 0 6px;
    line-height: 24px;
    white-space: nowrap;

    button {
      align-items: center;
      background: none;
      border: 0;
      border-radius: 3px;
      color: inherit;
      cursor: pointer;
      display: inline-flex;
      padding: 2px;

      &:hover {
        background: rgb(255 255 255 / 20%);
      }
    }
  }

  .sort-tag-index {
    background: rgb(255 255 255 / 25%);
    border-radius: 8px;
    font-size: 11px;
    line-height: 16px;
    min-width: 16px;
    text-align: center;
  }

  .sort-tag-direction {
    transition: transform 0.3s ${timingFunctions("easeOutQuint")};

    &.order-asc {
      transform: rotate(180deg);
    }
  }
`;
