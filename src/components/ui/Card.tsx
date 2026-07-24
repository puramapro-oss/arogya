"use client";

import { forwardRef, type HTMLAttributes } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { hoverLift, puramaSpring } from "@/lib/motion";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
}

export const Card = forwardRef<HTMLDivElement, CardProps>(
  ({ interactive = false, className, children, ...props }, ref) => {
    if (!interactive) {
      return (
        <div ref={ref} className={cn("glass p-6", className)} {...props}>
          {children}
        </div>
      );
    }
    return (
      <motion.div
        ref={ref}
        whileHover={hoverLift}
        // eslint-disable-next-line react-hooks/set-state-in-effect
        transition={puramaSpring.snappy}
        className={cn("glass glass-hover p-6 cursor-pointer", className)}
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        {...(props as any)}
      >
        {children}
      </motion.div>
    );
  }
);
Card.displayName = "Card";
