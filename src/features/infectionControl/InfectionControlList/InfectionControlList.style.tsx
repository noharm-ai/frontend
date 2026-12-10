import styled from "styled-components";

export const ListBox = styled.div`
  .list-alert {
    margin-bottom: 15px;
  }

  .muted {
    color: #8c8c8c;
    font-size: 12px;
  }

  .overdue {
    color: #cf1322;
    font-weight: 500;
  }

  .patient-name {
    font-weight: 600;
  }

  .status-since {
    margin-top: 2px;
    width: fit-content;
  }

  /* the first pending reason, the others a hover away */
  .pending-cell {
    align-items: center;
    display: flex;
    gap: 6px;

    .ant-tag {
      margin: 0;
    }
  }

  .deadlines {
    white-space: nowrap;
  }
`;

// the search and how many patients are listed, above the list, as in the
// prescription prioritization
export const ListInfo = styled.div`
  /* level with the order, whose label is above it */
  align-items: flex-end;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 15px;

  .ant-input-affix-wrapper.active {
    border-color: #096dd9;
    background-color: #eee;

    input {
      background-color: #eee;
    }
  }

  /* the height of the search, beside it */
  .list-count {
    line-height: 32px;
  }

  .list-count .ant-tag {
    margin-left: 10px;
  }

  /* pinned to the top while the list scrolls, as the prescription
     prioritization pins its order */
  &.affixed {
    background: #fff;
    border-bottom-left-radius: 4px;
    border-bottom-right-radius: 4px;
    box-shadow: 0 2px 8px rgb(0 0 0 / 12%);
    margin-bottom: 0;
    padding: 5px 1rem 8px;
  }

  /* the columns and the pages, on the right */
  .list-options {
    align-items: center;
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-left: auto;
  }
`;
