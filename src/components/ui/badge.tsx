import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "border-transparent bg-[#EFF6FF] text-[#2563EB]",
        sales: "border-transparent bg-[#F0FDF4] text-[#16A34A]",
        expense: "border-transparent bg-[#FFFBEB] text-[#D97706]",
        destructive: "border-transparent bg-[#FEF2F2] text-[#EF4444]",
        secondary: "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
