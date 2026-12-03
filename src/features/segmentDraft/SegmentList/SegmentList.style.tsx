import styled from "styled-components";

import colors from "styles/colors";

export const Panel = styled.section`
  min-width: 0;
  padding: 16px;
  border: 1px solid ${colors.detail};
  border-radius: 10px;
  background: #fafbfc;

  h2 {
    margin: 0 0 4px;
    color: ${colors.primary};
    font-size: 1.05rem;
    font-weight: 600;
  }

  .hint {
    margin: 0 0 12px;
    color: ${colors.text};
    font-size: 0.8rem;
  }

  .empty {
    margin: 0 0 8px;
    color: ${colors.text};
    font-size: 0.85rem;
  }

  ul {
    list-style: none;
    margin: 0 0 12px;
    padding: 0;
    max-height: 520px;
    overflow-y: auto;
  }

  li {
    display: flex;
    align-items: center;
    gap: 2px;
    border-radius: 6px;
  }

  li.separated {
    margin-top: 6px;
    padding-top: 6px;
    border-top: 1px dashed ${colors.detail};
    border-radius: 0;
  }

  .filter {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 8px;
    border: 1px solid transparent;
    border-radius: 6px;
    background: none;
    font: inherit;
    text-align: left;
    color: ${colors.primary};
    cursor: pointer;

    &:hover,
    &:focus-visible {
      background: #fff;
      border-color: ${colors.detail};
      outline: none;
    }

    &[aria-pressed="true"] {
      background: #fff;
      border-color: ${colors.accentSecondary};
      font-weight: 600;
    }
  }

  .filter-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .filter-name.muted {
    color: ${colors.text};
    font-style: italic;
  }

  .count {
    flex: none;
    min-width: 28px;
    padding: 0 8px;
    border-radius: 10px;
    background: #eef1f5;
    color: ${colors.primary};
    font-size: 0.8rem;
    font-weight: 500;
    line-height: 20px;
    text-align: center;
  }

  .editing {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 4px 0;
  }

  .editing-actions {
    display: flex;
    gap: 4px;
  }

  .add {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;

    .ant-input {
      flex: 1 1 100%;
    }

    .ant-btn {
      flex: 1 1 auto;
    }
  }

  .error {
    margin: 4px 0 0;
    color: ${colors.danger};
    font-size: 0.8rem;
  }
`;
