import styled from "styled-components";

const muted = "#898685";
const border = "#f0f0f0";

// the content of the interventions modal: the title and the register action
// over the list
export const InterventionsBody = styled.div`
  .interventions-header {
    align-items: center;
    border-bottom: 1px solid ${border};
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    justify-content: space-between;
    /* clear of the modal's close button */
    padding: 0 32px 12px 0;
  }

  /* the page's section title, as the timeline's */
  .section-title {
    align-items: center;
    color: #2e3c5a;
    display: flex;
    font-size: 18px;
    font-weight: 600;
    gap: 8px;
    margin: 0;
  }

  .interventions-count {
    background: ${border};
    border-radius: 10px;
    color: #595959;
    font-size: 12px;
    font-weight: 500;
    padding: 0 8px;
  }

  /* long lists scroll within the modal */
  .interventions-body {
    max-height: 60vh;
    overflow-y: auto;
  }

  .interventions-state {
    padding: 24px 0;
    text-align: center;
  }

  .interventions-list {
    list-style: none;
    margin: 0;
    padding: 0;

    > li {
      border-bottom: 1px solid ${border};
      display: flex;
      gap: 16px;
      justify-content: space-between;
      padding: 12px 0;

      &:last-child {
        border-bottom: 0;
      }
    }
  }

  .intervention-main {
    flex: 1;
    min-width: 0;
  }

  .intervention-target {
    align-items: center;
    color: #2e3c5a;
    display: flex;
    font-weight: 600;
    gap: 8px;
  }

  .intervention-origin {
    font-weight: 400;
    margin: 0;
  }

  .intervention-reasons {
    margin-top: 2px;
  }

  .intervention-substitute {
    color: #595959;
    font-size: 13px;
  }

  .intervention-notes {
    color: #595959;
    font-size: 13px;
    margin-top: 4px;
    white-space: pre-wrap;
  }

  .intervention-meta {
    color: ${muted};
    font-size: 12px;
    margin-top: 4px;
  }

  .intervention-side {
    align-items: flex-end;
    display: flex;
    flex: none;
    flex-direction: column;
    gap: 8px;

    .ant-tag {
      margin: 0;
    }
  }

  .intervention-actions {
    display: flex;
    gap: 6px;
  }

  @media (max-width: 576px) {
    .interventions-list > li {
      flex-direction: column;
      gap: 8px;
    }

    .intervention-side {
      align-items: center;
      flex-direction: row;
    }
  }
`;
