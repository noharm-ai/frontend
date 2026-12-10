import styled from "styled-components";

// a score as its number, with a small badge in the color of its range or
// group on its left
export const Badge = styled.span<{ $color: string }>`
  align-items: center;
  display: inline-flex;
  gap: 6px;
  white-space: nowrap;

  .score-dot {
    background: ${(props) => props.$color};
    border-radius: 50%;
    flex-shrink: 0;
    height: 10px;
    width: 10px;
  }
`;
