import * as React from "react"

import { Button } from "@/components/ui/button"

// Tombol ikon untuk kolom aksi. `label` jadi aria-label dan tooltip.
function IconButton({
  label,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof Button>, "size" | "variant"> & { label: string }) {
  return (
    <Button
      size="icon"
      variant="outline"
      className={`h-8 w-8 ${className ?? ""}`}
      aria-label={label}
      title={label}
      {...props}
    >
      {children}
    </Button>
  )
}

export { IconButton }
