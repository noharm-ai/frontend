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
    margin: 8px 0 0;
    color: ${colors.text};
    font-size: 0.85rem;
  }

  /* one chip per segment, side by side, wrapping */
  ul {
    list-style: none;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 0;
    padding: 0;
  }

  li {
    display: inline-flex;
    align-items: center;
    max-width: 100%;
    border: 1px solid ${colors.detail};
    border-radius: 8px;
    background: #fff;
  }

  li:has(.filter[aria-pressed="true"]) {
    border-color: ${colors.accentSecondary};
    box-shadow: 0 0 0 1px ${colors.accentSecondary};
  }

  li .ant-btn {
    margin-right: 4px;
  }

  li.separated {
    border-style: dashed;
    background: none;
  }

  .filter {
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 10px;
    border: none;
    border-radius: 8px;
    background: none;
    font: inherit;
    text-align: left;
    color: ${colors.primary};
    cursor: pointer;

    &:hover,
    &:focus-visible {
      background: #f0f4f7;
      outline: none;
    }

    &[aria-pressed="true"] {
      font-weight: 600;
    }
  }

  .filter-name {
    max-width: 260px;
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

  .add {
    margin-top: 16px;

    h3 {
      margin: 0 0 8px;
      color: ${colors.primary};
      font-size: 0.85rem;
      font-weight: 600;
    }
  }

  .add-options {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .optional {
    margin-left: 6px;
    color: ${colors.text};
    font-size: 0.75rem;
  }
`;
