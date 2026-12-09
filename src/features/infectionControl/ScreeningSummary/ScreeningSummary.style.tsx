import styled from "styled-components";

// the details window of the CCIH button: a status header edge to edge (the
// modal has no padding of its own), then the sections, then the actions. The
// colour of a status or a verdict lives in a small round badge, never in a
// background or a border, and the badge carries an icon, so it reads without
// the colour
export const SummaryBody = styled.div`
  --summary-gutter: 24px;

  --summary-text: #2e3c5a;
  --summary-muted: #8c8c8c;
  --summary-line: #f0f0f0;

  color: var(--summary-text);

  /* the status header: the status badge, the status, the next review at the
     right */
  .summary-hero {
    --tone-accent: #2e3c5a;
    --tone-icon-bg: #eef1f5;

    align-items: center;
    border-bottom: 1px solid var(--summary-line);
    display: flex;
    gap: 16px;
    padding: 20px var(--summary-gutter);

    &.tone-pending {
      --tone-accent: #d46b08;
      --tone-icon-bg: #fff1e0;
    }

    &.tone-revised {
      --tone-accent: #389e0d;
      --tone-icon-bg: #f0f9eb;
    }

    &.tone-closed {
      --tone-accent: #595959;
      --tone-icon-bg: #f0f0f0;
    }
  }

  .hero-icon {
    align-items: center;
    background: var(--tone-icon-bg);
    border-radius: 50%;
    color: var(--tone-accent);
    display: flex;
    flex-shrink: 0;
    font-size: 24px;
    height: 48px;
    justify-content: center;
    width: 48px;
  }

  .hero-main {
    flex: 1;
    min-width: 0;
  }

  .hero-title,
  .hero-label {
    color: var(--summary-muted);
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.04em;
    line-height: 1.4;
    margin: 0;
    text-transform: uppercase;
  }

  .hero-status {
    color: var(--tone-accent);
    font-size: 22px;
    font-weight: 600;
    line-height: 1.3;
  }

  .hero-since {
    color: var(--summary-muted);
    font-size: 13px;
  }

  .hero-next {
    border-left: 1px solid var(--summary-line);
    flex-shrink: 0;
    padding-left: 20px;
    text-align: right;
  }

  .hero-next-date {
    font-size: 16px;
    font-weight: 600;
  }

  .hero-next.overdue .hero-next-date {
    color: #cf1322;
  }

  .hero-overdue {
    margin: 4px 0 0;
    text-transform: capitalize;
  }

  .summary-sections {
    max-height: 60vh;
    overflow-y: auto;
    padding: 0 var(--summary-gutter) 4px;
  }

  .summary-section {
    margin-top: 20px;
  }

  .section-title {
    align-items: center;
    display: flex;
    font-size: 14px;
    font-weight: 600;
    gap: 8px;
    margin: 0 0 10px;
  }

  .section-count {
    background: #fff1e0;
    border-radius: 10px;
    color: #d46b08;
    font-size: 12px;
    line-height: 20px;
    min-width: 20px;
    padding: 0 7px;
    text-align: center;
  }

  .section-empty {
    align-items: center;
    color: var(--summary-muted);
    display: flex;
    gap: 8px;

    &.ok .anticon {
      color: #52c41a;
    }
  }

  /* the round badge that leads a pending or an evaluation */
  .badge {
    align-items: center;
    border-radius: 50%;
    display: flex;
    flex-shrink: 0;
    font-size: 14px;
    height: 32px;
    justify-content: center;
    width: 32px;

    &.badge-warning {
      background: #fff1e0;
      color: #d46b08;
    }

    &.badge-success {
      background: #f0f9eb;
      color: #389e0d;
    }

    &.badge-danger {
      background: #fff1f0;
      color: #cf1322;
    }
  }

  .item-body {
    flex: 1;
    min-width: 0;
  }

  /* what keeps the patient pending */
  .pending-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .pending-item {
    align-items: center;
    border: 1px solid var(--summary-line);
    border-radius: 8px;
    display: flex;
    gap: 12px;
    padding: 10px 12px;
  }

  .pending-text {
    font-weight: 500;
  }

  .pending-date {
    color: var(--summary-muted);
    font-size: 12px;
    margin-top: 2px;
  }

  /* the last review */
  .review {
    border: 1px solid var(--summary-line);
    border-radius: 12px;
    padding: 14px 16px;
  }

  .review-meta {
    align-items: center;
    display: flex;
    gap: 10px;
  }

  .review-avatar {
    align-items: center;
    background: #e6f4f5;
    border-radius: 50%;
    color: #3d8f96;
    display: flex;
    flex-shrink: 0;
    font-size: 13px;
    font-weight: 600;
    height: 34px;
    justify-content: center;
    width: 34px;
  }

  .review-author {
    font-weight: 600;
    line-height: 1.3;
  }

  .review-date {
    color: var(--summary-muted);
    font-size: 12px;
  }

  .review-notes {
    background: #f7f9fb;
    border-radius: 8px;
    margin: 12px 0 0;
    padding: 8px 12px;
    white-space: pre-wrap;
  }

  .evaluations-title {
    color: var(--summary-muted);
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.04em;
    margin: 16px 0 8px;
    text-transform: uppercase;
  }

  .evaluation-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .evaluation {
    align-items: flex-start;
    border: 1px solid var(--summary-line);
    border-radius: 8px;
    display: flex;
    gap: 12px;
    padding: 12px;
  }

  .evaluation-head {
    align-items: flex-start;
    display: flex;
    gap: 8px;
    justify-content: space-between;

    .ant-tag {
      flex-shrink: 0;
      margin: 0;
    }
  }

  .evaluation-drug {
    font-weight: 600;
  }

  .evaluation-meta {
    color: var(--summary-muted);
    font-size: 13px;
    margin-top: 2px;
  }

  .evaluation-detail {
    font-size: 13px;
    margin-top: 6px;
  }

  .evaluation-interventions {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-top: 6px;

    .ant-tag {
      margin: 0;
    }
  }

  .evaluation-notes {
    color: #595959;
    font-size: 13px;
    font-style: italic;
    margin-top: 6px;
  }

  .summary-hint {
    color: #595959;
    padding: 20px var(--summary-gutter) 4px;
  }

  .summary-loading {
    display: flex;
    justify-content: center;
    padding: 40px 0;
  }

  .summary-error {
    align-items: center;
    color: #d4380d;
    display: flex;
    gap: 8px;
    padding: 24px var(--summary-gutter) 8px;
  }

  .summary-footer {
    border-top: 1px solid var(--summary-line);
    display: flex;
    gap: 8px;
    justify-content: flex-end;
    margin-top: 20px;
    padding: 16px var(--summary-gutter) 20px;
  }
`;
