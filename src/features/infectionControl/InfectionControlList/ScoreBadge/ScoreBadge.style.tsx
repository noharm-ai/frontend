import styled from "styled-components";

// a score as a filled pill in the color of its range or group
export const Badge = styled.span<{ $background: string; $text: string }>`
  background: ${(props) => props.$background};
  border-radius: 12px;
  color: ${(props) => props.$text};
  display: inline-block;
  font-size: 13px;
  font-weight: 600;
  line-height: 22px;
  min-width: 34px;
  padding: 0 8px;
  text-align: center;
  white-space: nowrap;
`;
