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

  .pendings {
    margin: 0;
    padding-left: 16px;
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

  /* the columns and the pages, on the right */
  .list-options {
    align-items: center;
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-left: auto;
  }
`;
