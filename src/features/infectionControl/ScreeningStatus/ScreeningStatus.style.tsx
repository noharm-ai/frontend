import styled from "styled-components";

// the chip in the patient card header: the status tag, clickable
export const StatusButton = styled.button`
  background: none;
  border: 0;
  cursor: pointer;
  display: inline-flex;
  margin-right: 6px;
  padding: 0;

  .ant-tag {
    align-items: center;
    display: inline-flex;
    gap: 4px;
    margin: 0;
  }

  &:focus-visible .ant-tag {
    outline: 2px solid #70bdc3;
  }
`;

export const SummaryBody = styled.div`
  color: #2e3c5a;

  .summary-header {
    align-items: center;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 16px;
    padding-right: 32px;
  }

  .modal-title {
    margin-bottom: 0;
  }

  .summary-since {
    color: #8c8c8c;
    font-size: 12px;
  }

  .summary-hint {
    color: #595959;
  }

  .summary-section + .summary-section {
    border-top: 1px solid #f0f0f0;
    margin-top: 12px;
    padding-top: 12px;
  }

  .summary-label {
    color: #8c8c8c;
    font-size: 12px;
    font-weight: 600;
    margin-bottom: 4px;
    text-transform: uppercase;
  }

  .summary-overdue {
    color: #d4380d;
  }

  .summary-sections {
    max-height: 65vh;
    overflow-y: auto;
  }

  .summary-footer {
    display: flex;
    gap: 8px;
    justify-content: flex-end;
    margin-top: 20px;
  }
`;
