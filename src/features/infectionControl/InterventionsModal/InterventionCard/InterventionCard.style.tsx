import styled from "styled-components";

import { get } from "styles/utils";

// the icon's square and the gap after it: the rows line up with the name
export const CARD_ICON_SIZE = 32;
export const CARD_ICON_GAP = 12;

export const InterventionCardRoot = styled.section`
  background: ${get("colors.commonLighter")};
  border: 1px solid ${get("colors.detail")};
  border-radius: 8px;

  .card-header {
    align-items: center;
    border-bottom: 1px solid var(--ant-color-split, #f0f0f0);
    display: flex;
    gap: ${CARD_ICON_GAP}px;
    padding: 12px 16px;
  }

  .card-icon {
    align-items: center;
    background: var(--ant-color-fill-tertiary, #f5f5f5);
    border-radius: 6px;
    color: ${get("colors.primary")};
    display: inline-flex;
    flex: none;
    font-size: 16px;
    height: ${CARD_ICON_SIZE}px;
    justify-content: center;
    width: ${CARD_ICON_SIZE}px;
  }

  .card-target {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  .card-eyebrow {
    color: ${get("colors.text")};
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  .card-name {
    color: ${get("colors.primary")};
    font-size: 14px;
    font-weight: 600;
    line-height: 1.4;
    margin: 0;
    overflow-wrap: anywhere;
  }

  .card-summary {
    color: ${get("colors.text")};
    flex: none;
    font-size: 13px;
  }

  /* each intervention its own box, centered on a grey a shade lighter than
     the modal's (the light fill over the card's white) */
  .card-rows {
    background: var(--ant-color-fill-quaternary, #fafafa);
    border-radius: 0 0 8px 8px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    list-style: none;
    margin: 0;
    padding: 12px 16px;
  }

  @media (max-width: 576px) {
    .card-header {
      flex-wrap: wrap;
    }

    .card-summary {
      flex-basis: 100%;
      padding-left: ${CARD_ICON_SIZE + CARD_ICON_GAP}px;
    }

    .card-rows {
      padding: 8px;
    }
  }
`;
