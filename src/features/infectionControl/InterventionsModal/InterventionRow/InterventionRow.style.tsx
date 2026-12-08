import styled from "styled-components";

import { get } from "styles/utils";

// a box of its own within the drug's card
export const InterventionRowRoot = styled.li`
  background: ${get("colors.commonLighter")};
  border: 1px solid ${get("colors.detail")};
  border-radius: 6px;
  padding: 12px 16px;

  .row-top {
    align-items: flex-start;
    display: flex;
    gap: 12px;
    justify-content: space-between;
  }

  .row-title {
    align-items: center;
    color: ${get("colors.primary")};
    display: flex;
    flex-wrap: wrap;
    font-size: 14px;
    font-weight: 600;
    gap: 4px 8px;
    min-width: 0;
  }

  .row-reasons {
    overflow-wrap: anywhere;
  }

  .ant-tag {
    margin: 0;
  }

  .row-review {
    font-weight: 400;
  }

  .row-status {
    flex: none;
  }

  .row-substitute {
    align-items: center;
    background: var(--ant-color-fill-quaternary, #fafafa);
    border: 1px solid ${get("colors.detail")};
    border-radius: 6px;
    color: ${get("colors.primary")};
    display: flex;
    font-size: 13px;
    gap: 8px;
    margin-top: 8px;
    padding: 6px 10px;

    strong {
      font-weight: 600;
    }
  }

  .row-notes {
    color: ${get("colors.text")};
    font-size: 14px;
    margin: 8px 0 0;
    white-space: pre-wrap;
  }

  .row-meta {
    align-items: center;
    color: ${get("colors.text")};
    display: flex;
    flex-wrap: wrap;
    font-size: 13px;
    gap: 8px;
    justify-content: space-between;
    margin-top: 8px;
    min-height: 24px;
  }
`;
