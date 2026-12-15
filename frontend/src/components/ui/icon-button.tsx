import * as React from 'react';
import { Button, type ButtonProps } from './button';
import { Tooltip, TooltipContent, TooltipTrigger } from './tooltip';

export interface IconButtonProps extends Omit<ButtonProps, 'size'> {
  label: string;
  size?: 'sm' | 'default' | 'lg';
  tooltip?: string;
}

const sizeMap = {
  sm: 'h-8 w-8',
  default: 'h-10 w-10',
  lg: 'h-11 w-11',
} as const;

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ label, size = 'default', tooltip, className, children, ...props }, ref) => {
    const button = (
      <Button
        ref={ref}
        size="icon"
        aria-label={label}
        className={`${sizeMap[size]} ${className ?? ''}`.trim()}
        {...props}
      >
        {children}
      </Button>
    );

    if (!tooltip) {
      return button;
    }

    return (
      <Tooltip>
        <TooltipTrigger asChild>{button}</TooltipTrigger>
        <TooltipContent>{tooltip}</TooltipContent>
      </Tooltip>
    );
  }
);
IconButton.displayName = 'IconButton';
