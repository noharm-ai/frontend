import styled from "styled-components";

// the CCIH button of the screening header
export const StatusWrapper = styled.span`
  display: inline-flex;
  margin-right: 5px;
`;

// the status inside the CCIH button: a dot in the status color, an empty ring
// when the patient is not followed
export const StatusDot = styled.span<{ $color: string | null }>`
  border: 2px solid ${({ $color }) => $color ?? "#bfbfbf"};
  background-color: ${({ $color }) => $color ?? "transparent"};
  border-radius: 50%;
  display: inline-block;
  height: 10px;
  width: 10px;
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

  .summary-loading {
    display: flex;
    justify-content: center;
    padding: 32px 0;
  }

  .summary-error {
    align-items: center;
    color: #d4380d;
    display: flex;
    gap: 8px;
    padding: 16px 0;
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
