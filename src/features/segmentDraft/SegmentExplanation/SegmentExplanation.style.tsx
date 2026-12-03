import styled from "styled-components";

import colors from "styles/colors";

export const Explanation = styled.div`
  margin-bottom: 20px;
  line-height: 1.55;
  color: ${colors.textSecondary};

  p {
    margin: 0 0 8px;
  }

  ul {
    margin: 0;
    padding-left: 20px;
  }

  li {
    margin-bottom: 4px;
  }
`;
