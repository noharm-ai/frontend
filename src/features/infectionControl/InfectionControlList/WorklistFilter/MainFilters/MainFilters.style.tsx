import styled from "styled-components";

// the statuses as chips, as tall as the selects beside them; each one tinted
// with the color the follow-up card gives the status (FollowUpStatus)
export const StatusChips = styled.div`
  .status-chips {
    align-items: center;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    min-height: 32px;
  }

  .status-chips .ant-tag-checkable {
    --status-color: #595959;
    --status-bg: #f5f5f5;

    align-items: center;
    background: #fff;
    border: 1px solid #d9d9d9;
    border-radius: 16px;
    color: rgba(0, 0, 0, 0.65);
    display: inline-flex;
    font-size: 13px;
    line-height: 22px;
    margin: 0;
    padding: 4px 12px;
    transition:
      border-color 0.2s,
      background 0.2s,
      color 0.2s;
    user-select: none;

    /* antd wraps the label in a span: the dot and the text live in it */
    > span {
      align-items: center;
      display: inline-flex;
      gap: 6px;
    }

    &.pending {
      --status-color: #f4511e;
      --status-bg: #fff2e8;
    }

    &.revised {
      --status-color: #389e0d;
      --status-bg: #f6ffed;
    }

    &:hover {
      border-color: var(--status-color);
      color: var(--status-color);
    }

    &:focus-visible {
      outline: 2px solid var(--status-color);
      outline-offset: 1px;
    }
  }

  .status-chips .ant-tag-checkable-checked {
    background: var(--status-bg);
    border-color: var(--status-color);
    color: var(--status-color);
    font-weight: 500;
  }

  .status-dot {
    background: var(--status-color);
    border-radius: 50%;
    flex: 0 0 auto;
    height: 8px;
    width: 8px;
  }
`;
