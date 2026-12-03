import styled from "styled-components";

import colors from "styles/colors";
import { get } from "styles/utils";
import {
  Brand as LoginBrand,
  BrandEN as LoginBrandEN,
} from "components/Login/Login.style";

/* a page of its own, centered, as the getname validation page */
export const PageContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  min-height: 100vh;
  padding: 48px 16px;
  box-sizing: border-box;
  background: #f5f7fa;
  font-size: 14px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto,
    "Helvetica Neue", Arial, "Noto Sans", sans-serif;

  @media (max-width: ${get("breakpoints.sm")}) {
    padding: 24px 12px;
  }
`;

export const Brand = styled(LoginBrand)`
  && {
    width: 13em;
    margin: 0 auto 32px;
  }
`;

export const BrandEN = styled(LoginBrandEN)`
  && {
    width: 13em;
    margin: 0 auto 32px;
  }
`;

/* wider than the getname card: the departments table needs the room */
export const DraftCard = styled.div`
  width: 100%;
  max-width: 1440px;
  min-width: 0;
  padding: 32px;
  box-sizing: border-box;
  background: #fff;
  border-radius: 12px;
  box-shadow: 0 4px 24px rgba(0, 0, 0, 0.08);

  @media (max-width: ${get("breakpoints.sm")}) {
    padding: 20px 14px;
  }

  h1 {
    margin: 0 0 6px;
    color: ${colors.primary};
    font-size: 1.5rem;
    font-weight: 600;
  }

  .subtitle {
    margin: 0 0 20px;
    max-width: 760px;
    color: ${colors.text};
    font-size: 0.95rem;
    line-height: 1.5;
  }

  .target {
    margin: 0 0 20px;
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 6px 16px;

    dt {
      color: ${colors.text};
      font-size: 0.85rem;
      white-space: nowrap;
    }

    dd {
      margin: 0;
      color: ${colors.primary};
      font-weight: 500;
      word-break: break-all;
    }
  }

  .notice {
    margin-bottom: 16px;
  }

  .resumed {
    margin: 0 0 20px;
    color: ${colors.primary};
    font-weight: 500;
  }
`;

export const ProgressRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 16px;
  margin-bottom: 16px;

  .progress-label {
    color: ${colors.primary};
    font-weight: 500;
    white-space: nowrap;
  }

  .ant-progress {
    flex: 1 1 200px;
    margin: 0;
  }
`;

/* the segments above, the departments below: the table gets the whole width */
export const Workspace = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 20px;
`;

/* the steps of the page: what a segment is, then the segments */
export const StepsRow = styled.div`
  margin: 4px 0 24px;
  padding-bottom: 16px;
  border-bottom: 1px solid ${colors.detail};
  scroll-margin-top: 16px;

  .ant-steps {
    max-width: 560px;
    margin: 0 auto;
  }
`;

export const NoteField = styled.div`
  margin-top: 24px;

  label {
    display: block;
    margin-bottom: 6px;
    color: ${colors.primary};
    font-weight: 500;
  }

  .note-hint {
    margin: 0 0 8px;
    color: ${colors.text};
    font-size: 0.85rem;
  }
`;

/* stays at the bottom of the screen while the page scrolls */
export const SaveBar = styled.div`
  position: sticky;
  bottom: 0;
  z-index: 3;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  margin: 24px -32px -32px;
  padding: 14px 32px;
  background: #fff;
  border-top: 1px solid ${colors.detail};
  border-radius: 0 0 12px 12px;

  @media (max-width: ${get("breakpoints.sm")}) {
    margin: 20px -14px -20px;
    padding: 12px 14px;
  }

  .save-status {
    color: ${colors.text};
    font-size: 0.9rem;
  }

  .save-status.unsaved {
    color: #d48806;
    font-weight: 500;
  }

  .save-remaining {
    display: block;
    font-size: 0.8rem;
  }
`;

/* a full row of the save bar, above the status and the button */
export const SaveFeedback = styled.div`
  flex: 1 0 100%;
  max-height: 40vh;
  overflow-y: auto;
`;
