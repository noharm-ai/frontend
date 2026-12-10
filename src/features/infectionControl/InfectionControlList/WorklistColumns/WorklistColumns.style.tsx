import styled from "styled-components";

// one checkbox per column, one under the other
export const ColumnList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 180px;

  .ant-checkbox-wrapper {
    margin-inline-start: 0;
  }

  .group-title {
    border-top: 1px solid #f0f0f0;
    color: #8c8c8c;
    font-size: 12px;
    margin-top: 4px;
    padding-top: 8px;
  }

  .reset {
    align-self: flex-start;
    padding: 0;
  }
`;
