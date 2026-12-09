import styled, { css } from "styled-components";
import breakpoints from "styles/breakpoints";
import { timingFunctions } from "polished";

import { get } from "styles/utils";
import { highContrastTokens } from "styles/highContrast";

const getAlertColor = (type) => {
  switch (type) {
    case "green":
      return "#7CB342";
    case "yellow":
      return "#FDD835";
    case "orange":
      return "#FB8C00";
    case "red":
      return "#E53935";
    default:
      return "#959595";
  }
};

export const Card = styled.a`
  position: relative;
  display: block;
  background: #fff;
  border-top-left-radius: 5px;
  border-top-right-radius: 5px;
  border-bottom-left-radius: 10px;
  border-bottom-right-radius: 10px;
  transition: all 1s ${timingFunctions("easeOutQuint")};
  box-shadow: 0 -1px 7px rgb(0 0 0 / 16%);
  cursor: pointer;
  min-height: 18.125rem;
  font-size: 10px;

  &:before {
    content: "";
    position: absolute;
    width: 100%;
    height: 5px;
    left: 0;
    top: 0;
    border-top-left-radius: 5px;
    border-top-right-radius: 5px;
    background: ${({ $alert }) => getAlertColor($alert)};
  }

  &:hover {
    box-shadow: 0px -2px 10px rgb(0 0 0 / 32%);

    .card-header {
      .name {
        color: #1890ff;
      }
    }
    
  }

  .card-header {
    display: flex;
    border-bottom: 1px solid ${get("colors.detail")};

    .name {
      flex: 1;
      font-size: 1.6em;
      font-weight: 500;
      padding: 1rem;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      transition: all 0.3s linear;
      color: ${get("colors.text")};

      &.discharged {
        padding-bottom: 0.2rem;
        padding-top: 0.7rem;
      }

      .discharge {
        font-size: 0.75em;
        font-weight: 400;r
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
    }

    .stamp {
      display: flex;
      flex-direction: column;
      justify-content: center;
      padding: 0 0.5rem;
      background: #fafafa;
      border-top-right-radius: 5px;
      border-bottom-left-radius: 5px;
      transition: all 0.3s linear;

      &.highlight {
        background-color: ${get("colors.accentSecondary")};

        .stamp-label {
          font-weight: 400;
          color: #fff;
        }

        .stamp-value {
          font-weight: 600;
          color: #fff;
        }
      }

      .stamp-label {
        font-size: 1.2em;
        font-weight: 300;
        color: ${get("colors.primary")};
        transition: all 0.3s linear;
      }

      .stamp-value {
        text-align: right;
        font-size: 1.4em;
        font-weight: 500;
        color: ${get("colors.primary")};
        transition: all 0.3s linear;
      }
    }

    .tags {
      .tag {
        display: inline-block;
        font-size: 11px;
        font-weight: 300;
        border-width: 1px;
        border-style: solid;
        border-radius: 5px;
        padding: 0 5px;
        margin-left: 5px;
        cursor: pointer;

        &:first-child {
          margin-left: 0;
        }
      }
    }
  }

  .attribute-container {
    &.border-bottom {
      border-bottom: 1px solid ${get("colors.detail")};
    }
  }

  .attributes {
    display: flex;
    flex-wrap: wrap;
    border-top-left-radius: 0;
    border-bottom: 1px solid ${get("colors.detail")};
    height: 100%;

    &:last-child {
      border-bottom: 0;
    }

    .attributes-item {
      position: relative;
      display: flex;
      flex-direction: column;
      padding: 0.5rem 1rem;

      overflow-x: clip;

      &.col-6 {
        width: 50%;
      }

      &.col-3 {
        width: 25%;
      }

      &.col-4 {
        width: 33.33333333%;
      }

      &.col-8 {
        width: 66.66666667%;
      }

      &.col-12 {
        width: 100%;
      }

      &:not(:last-child) {
        border-right: 1px solid ${get("colors.detail")};
      }

      .attributes-item-label {
        font-size: 1.2em;
        font-weight: 300;
        color: ${get("colors.primary")};
        white-space: nowrap;
        text-overflow: ellipsis;
        overflow: hidden;
        margin-bottom: 0.2em;
      }

      .attributes-item-value {
        font-size: 1.2em;
        font-weight: 500;
        color: ${get("colors.primary")};
        white-space: nowrap;
        text-overflow: ellipsis;
        overflow: hidden;

        @media only screen and (min-width: 1400px) {
          font-size: 1.4em;
        }

        &.text {
          white-space: normal;
          font-weight: 400;

          p {
            min-height: 1rem;
          }
            
          p:first-child {
            margin-top: 0 !important;
            margin-bottom: 0;
          }

          > * + * {
            margin-top: 0 !important;
            margin-bottom: 0;
          }

          ul,
          ol {
            padding: 0 1rem;
          }

          h1,
          h2,
          h3,
          h4,
          h5,
          h6 {
            line-height: 1.1;
          }
        }

        .small {
          font-size: 1.2em;
          font-weight: 300;
        }

        .hint {
          border-bottom: 2px dotted #999;
        }

        &.tags {
          padding: 10px 15px 10px 5px;
          display: flex;
          flex-wrap: wrap;
          gap: 0.5rem;
        }

        /* inner prescription times, one row per day */
        &.prescription-dates {
          padding: 10px 15px 10px 5px;
          display: flex;
          flex-direction: column;
          gap: 0.5rem;

          .prescription-dates-day {
            display: flex;
            align-items: flex-start;
            gap: 0.5rem;
          }

          .prescription-dates-day-label {
            flex: 0 0 5.5rem;
            font-weight: 500;
            color: ${get("colors.text")};
            line-height: 22px;
          }

          .prescription-dates-times {
            display: flex;
            flex-wrap: wrap;
            gap: 0.3rem;

            .ant-tag {
              margin: 0;
            }

            .ant-tag.past {
              color: #999;
            }
          }
        }
      }
    }
  }

  .tabs {
    position: absolute;
    right: 0.7rem;
    bottom: -2.2rem;
    display: flex;

    .tab {
      padding: 0.5rem 0.8rem 0.5rem 0.8rem;
      display: flex;
      justify-content: center;
      align-items: center;
      border-bottom-left-radius: 6px;
      border-bottom-right-radius: 6px;
      
      margin-right: 0.2rem;
      background: #fafafa;
      transition: all 0.3s ${timingFunctions("easeOutQuint")};

      &:last-child {
        margin-right: 0;
      }

      &.active,
      &:hover {
        background: #fff;

        .anticon {
          color: #1890ff;
        }
      }

      .anticon {
        font-size: 1.125rem;
        transition: color 0.3s linear;
      }
    }
  }

  /* High contrast preference: outline the card instead of relying on a soft
  shadow, thicken the priority stripe, drop the light font weights and use a
  darker blue for hover/active. */
  ${({ theme }) =>
    theme.highContrast &&
    css`
      box-shadow: 0 0 0 1px ${theme.colors.fifth};

      &:before {
        height: 8px;
      }

      &:hover {
        box-shadow: 0 0 0 2px ${theme.colors.commonDarker};

        .card-header .name {
          color: ${highContrastTokens.colorPrimary};
        }
      }

      .card-header .stamp {
        background: #f0f0f0;

        .stamp-label {
          font-weight: 400;
        }
      }

      .attributes .attributes-item {
        .attributes-item-label,
        .attributes-item-value .small {
          font-weight: 400;
        }

        .attributes-item-value .hint {
          border-bottom-color: ${highContrastTokens.colorTextQuaternary};
        }

        .attributes-item-value.prescription-dates
          .prescription-dates-times
          .ant-tag.past {
          color: ${highContrastTokens.colorTextQuaternary};
        }
      }

      /* status tags use antd preset colors, which ignore theme tokens and come
      with a .ant-tag.ant-tag-<color>:not(.ant-tag-disabled).ant-tag-outlined
      selector, hence the doubled & to outrank it */
      && .attributes-item-value .ant-tag:not(.ant-tag-disabled) {
        &.ant-tag-green {
          color: ${theme.colors.accent};
          border-color: ${theme.colors.accent};
        }

        &.ant-tag-orange {
          color: ${highContrastTokens.colorWarning};
          border-color: ${highContrastTokens.colorWarning};
        }

        &.ant-tag-purple {
          color: #531dab;
          border-color: #531dab;
        }
      }

      .tabs .tab {
        background: #f0f0f0;
        border: 1px solid ${theme.colors.fifth};
        border-top: 0;

        &.active,
        &:hover {
          background: #fff;

          .anticon {
            color: ${highContrastTokens.colorPrimary};
          }
        }
      }
    `}
`;

export const AlertContainer = styled.div`
  display: flex;
  flex-wrap: wrap;
  padding-bottom: 0.5rem;
  min-height: 2.875rem;

  .alert {
    display: flex;
    justify-content: center;
    align-items: center;
    padding: 3px 0;
    border: 1px solid #e0e0e0;
    border-radius: 5px;
    text-align: center;
    font-weight: 500;
    min-width: 50px;
    font-size: 13px;
    border: 1px solid #f68c97;
    background: #f8dee2;
    margin-right: 0.3rem;
    margin-top: 0.5rem;

    @media (min-width: ${breakpoints.xxl}) {
      font-size: 14px;
      min-width: 60px;
      margin-right: 0.4rem;
    }

    span {
      margin-right: 2px;
    }
  }
`;
