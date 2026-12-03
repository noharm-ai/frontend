import styled from "styled-components";

import colors from "styles/colors";
import { get } from "styles/utils";

export const TablePanel = styled.section`
  min-width: 0;

  h2 {
    margin: 0 0 10px;
    color: ${colors.primary};
    font-size: 1.05rem;
    font-weight: 600;
  }

  .toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 8px;

    .search {
      flex: 1 1 220px;
      min-width: 0;
    }

    .ant-select {
      flex: 1 1 180px;
      max-width: 260px;
    }

    @media (max-width: ${get("breakpoints.sm")}) {
      .ant-select {
        max-width: none;
      }
    }
  }

  .showing {
    margin: 0 0 8px;
    color: ${colors.text};
    font-size: 0.8rem;
  }

  .ant-table-wrapper {
    border: 1px solid ${colors.detail};
    border-radius: 8px;
    overflow: hidden;
  }

  .ant-table-thead > tr > th {
    color: ${colors.primary};
    font-weight: 600;
  }

  .department-name {
    color: ${colors.primary};
    word-break: break-word;
  }

  .hospital-name {
    color: ${colors.text};
    word-break: break-word;
  }

  .department-code {
    color: ${colors.text};
    font-variant-numeric: tabular-nums;
  }

  .department-details {
    display: block;
    color: ${colors.text};
    font-size: 0.8rem;
  }

  .unassigned .ant-select-content {
    color: ${colors.text};
    font-style: italic;
  }
`;

/* what to do with the selected rows */
export const BulkBar = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  padding: 8px 12px;
  border-radius: 8px;
  background: #e8f4f5;
  border: 1px solid ${colors.accentSecondary};

  .bulk-count {
    color: ${colors.primary};
    font-weight: 600;
    white-space: nowrap;
  }

  .bulk-target {
    flex: 0 1 220px;
    min-width: 160px;
  }
`;
