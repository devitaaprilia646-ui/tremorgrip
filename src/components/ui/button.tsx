import type { HTMLMotionProps } from "motion/react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { m } from "motion/react";

const buttonVariants = cva("button", {
  variants: {
    variant: {
      primary: "button-primary",
      secondary: "button-secondary",
      quiet: "button-quiet",
      danger: "button-danger",
    },
  },
  defaultVariants: { variant: "secondary" },
});

type ButtonProps = Omit<HTMLMotionProps<"button">, "variant"> & VariantProps<typeof buttonVariants>;

export function Button({ className, variant = "secondary", ...props }: ButtonProps) {
  return <m.button className={cn(buttonVariants({ variant }), className)} whileTap={variant === "primary" ? { scale: 0.98 } : undefined} {...props} />;
}
