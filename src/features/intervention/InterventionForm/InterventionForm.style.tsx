import styled from "styled-components";

export const InterventionFormBody = styled.div`
  .intervention-form-title {
    display: flex;
    align-items: center;
    gap: 10px;
  }
`;

export const InterventionFormFooter = styled.div`
  display: flex;
  justify-content: flex-end;

  > * {
    margin-left: 5px;
  }

  .ant-dropdown-button {
    width: auto;
  }
`;
