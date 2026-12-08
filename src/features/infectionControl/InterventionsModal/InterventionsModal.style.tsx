import styled from "styled-components";

import { get } from "styles/utils";

// the content of the interventions modal: the title, the register action and
// the filter over the cards, one per drug
export const InterventionsBody = styled.div`
  /* fills the modal: the header and the filter stay, the cards scroll */
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;

  .interventions-header {
    align-items: center;
    flex: none;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    justify-content: space-between;
    padding: 20px 16px 12px 24px;
  }

  /* the page's section title, as the timeline's */
  .section-title {
    align-items: center;
    color: ${get("colors.primary")};
    display: flex;
    font-size: 18px;
    font-weight: 600;
    gap: 8px;
    margin: 0;
  }

  .interventions-count {
    background: var(--ant-color-fill-secondary, #f0f0f0);
    border-radius: 10px;
    color: ${get("colors.primary")};
    font-size: 12px;
    font-weight: 600;
    padding: 0 8px;
  }

  .interventions-actions {
    align-items: center;
    display: flex;
    gap: 8px;
  }

  /* teal with white text */
  && .register-button:not(:disabled),
  && .register-button:not(:disabled):hover {
    background: ${get("colors.accentSecondary")};
    border-color: ${get("colors.accentSecondary")};
    box-shadow: none;
    color: ${get("colors.commonLighter")};
    font-weight: 600;
  }

  && .register-button:not(:disabled):hover {
    filter: brightness(0.95);
  }

  .interventions-filters {
    flex: none;
    border-bottom: 1px solid ${get("colors.detail")};
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    padding: 0 24px 12px;
  }

  .interventions-filter-count {
    font-weight: 600;
    margin-left: 6px;
  }

  && .interventions-filter.active,
  && .interventions-filter.active:hover {
    background: ${get("colors.accentSecondary")};
    border-color: ${get("colors.accentSecondary")};
    color: ${get("colors.commonLighter")};
    font-weight: 600;
  }

  /* only the cards scroll, within the modal */
  .interventions-body {
    background: var(--ant-color-bg-layout, #f5f5f5);
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 16px 24px;
  }

  .interventions-cards {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .interventions-state {
    padding: 24px 0;
    text-align: center;
  }

  /* a visible focus on every action */
  && .ant-btn:focus-visible {
    outline: 2px solid ${get("colors.primary")};
    outline-offset: 2px;
  }

  @media (max-width: 576px) {
    .interventions-header {
      padding-left: 16px;
    }

    .interventions-filters,
    .interventions-body {
      padding-left: 12px;
      padding-right: 12px;
    }
  }
`;
