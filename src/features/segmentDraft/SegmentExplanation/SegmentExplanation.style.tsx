import styled from "styled-components";

import colors from "styles/colors";

export const Explanation = styled.section`
  max-width: 860px;
  line-height: 1.6;
  color: ${colors.textSecondary};
  font-size: 0.95rem;

  h2 {
    margin: 0 0 12px;
    color: ${colors.primary};
    font-size: 1.15rem;
    font-weight: 600;
  }

  h3 {
    margin: 16px 0 8px;
    color: ${colors.primary};
    font-size: 1rem;
    font-weight: 600;
  }

  p {
    margin: 0 0 10px;
  }

  ul {
    margin: 0;
    padding-left: 20px;
  }

  li {
    margin-bottom: 6px;
  }

  .continue {
    margin-top: 24px;
  }
`;
