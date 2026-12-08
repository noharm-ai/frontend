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
