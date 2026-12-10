import React from 'react';
import { AnimatePresence, motion, type HTMLMotionProps } from 'motion/react';

export const EASE_SMOOTH = [0.16, 1, 0.3, 1] as const;

export const TAB_INDICATOR_SPRING = {
  type: 'spring' as const,
  stiffness: 500,
  damping: 38,
  mass: 0.7,
};

export const pageVariants = {
  initial: { opacity: 0, y: 10 },
  animate: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.22,
      ease: EASE_SMOOTH,
    },
  },
};

export const bannerVariants = {
  initial: { opacity: 0, y: -6, scale: 0.99 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.18,
      ease: EASE_SMOOTH,
    },
  },
  exit: {
    opacity: 0,
    y: -4,
    scale: 0.99,
    transition: {
      duration: 0.14,
      ease: EASE_SMOOTH,
    },
  },
};

interface AnimatedSectionProps extends HTMLMotionProps<'section'> {
  delay?: number;
}

export const AnimatedSection: React.FC<AnimatedSectionProps> = ({
  delay = 0,
  className = '',
  children,
  ...rest
}) => (
  <motion.section
    initial={{ opacity: 0, y: 10 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.22, delay: delay * 0.65, ease: EASE_SMOOTH }}
    className={`app-card ${className}`.trim()}
    {...rest}
  >
    {children}
  </motion.section>
);

interface AnimatedCardProps extends HTMLMotionProps<'div'> {
  delay?: number;
}

export const AnimatedCard: React.FC<AnimatedCardProps> = ({
  delay = 0,
  className = '',
  children,
  ...rest
}) => (
  <motion.div
    initial={{ opacity: 0, y: 10 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.22, delay: delay * 0.65, ease: EASE_SMOOTH }}
    className={`app-card ${className}`.trim()}
    {...rest}
  >
    {children}
  </motion.div>
);

interface AnimatedBannerProps {
  show: boolean;
  bannerKey: string;
  children: React.ReactNode;
}

export const AnimatedBanner: React.FC<AnimatedBannerProps> = ({
  show,
  bannerKey,
  children,
}) => (
  <AnimatePresence initial={false}>
    {show && (
      <motion.div
        key={bannerKey}
        variants={bannerVariants}
        initial="initial"
        animate="animate"
        exit="exit"
      >
        {children}
      </motion.div>
    )}
  </AnimatePresence>
);
