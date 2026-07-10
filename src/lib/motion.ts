import type { Transition, Variants } from "framer-motion";

export const puramaSpring: Record<string, Transition> = {
  gentle: { type: "spring", stiffness: 170, damping: 26, mass: 1 },
  snappy: { type: "spring", stiffness: 500, damping: 40, mass: 1 },
  smooth: { type: "spring", stiffness: 200, damping: 30, mass: 1 },
};

export const fadeIn: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: puramaSpring.gentle },
  exit: { opacity: 0, y: -8, transition: { duration: 0.15 } },
};

export const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.96 },
  visible: { opacity: 1, scale: 1, transition: puramaSpring.smooth },
  exit: { opacity: 0, scale: 0.98, transition: { duration: 0.15 } },
};

export const staggerContainer: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.06, delayChildren: 0.05 } },
};

export const hoverLift = { scale: 1.02, y: -2, transition: puramaSpring.snappy };
export const hoverPress = { scale: 0.98, transition: puramaSpring.snappy };
