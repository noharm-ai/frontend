import styled from "styled-components";

import { get } from "styles/utils";

export const OutcomePanelRoot = styled.div`
  align-items: center;
  background: var(--ant-color-fill-quaternary, #fafafa);
  border: 1px solid var(--ant-color-split, #f0f0f0);
  border-radius: 6px;
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  margin-top: 12px;
  padding: 8px 12px;

  .outcome-label {
    color: ${get("colors.primary")};
    font-size: 13px;
    font-weight: 600;
  }

  .outcome-options,
  .outcome-extra {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .outcome-extra {
    margin-left: auto;
  }

  && .outcome-option.pressed,
  && .outcome-option.pressed:hover {
    background: ${get("colors.primary")};
    border-color: ${get("colors.primary")};
    color: ${get("colors.commonLighter")};
  }
`;
