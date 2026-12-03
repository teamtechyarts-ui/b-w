import React from 'react';
import { icon as parseIcon } from '@fortawesome/fontawesome-svg-core';

export interface FontAwesomeIconProps {
  icon: any;
  size?: number;
  color?: string;
  style?: any;
  testID?: string;
  accessibilityLabel?: string;
}

export function FontAwesomeIcon({
  icon,
  size = 16,
  color = '#000',
  style,
  testID,
  accessibilityLabel,
  ...rest
}: FontAwesomeIconProps) {
  const rendered = parseIcon(icon);
  if (!rendered || !rendered.icon) {
    return null;
  }

  const [width, height, , , svgPath] = rendered.icon;
  const paths = Array.isArray(svgPath) ? svgPath : [svgPath];

  return (
    <svg
      role="img"
      aria-hidden={!accessibilityLabel}
      aria-label={accessibilityLabel}
      data-testid={testID}
      viewBox={`0 0 ${width} ${height}`}
      width={size}
      height={size}
      fill={color}
      style={{
        display: 'block',
        ...(Array.isArray(style) ? Object.assign({}, ...style.filter(Boolean)) : style),
      }}
      {...rest}>
      {paths.map((d: string, index: number) => (
        <path key={index} d={d} fill={color} />
      ))}
    </svg>
  );
}

export default FontAwesomeIcon;
