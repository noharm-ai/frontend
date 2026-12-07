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

  .reset {
    align-self: flex-start;
    padding: 0;
  }
`;
