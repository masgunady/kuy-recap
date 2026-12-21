"use client"

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react"

import type { Sort } from "@/lib/table-sort"

// Tombol judul kolom yang bisa diurutkan. Pasangkan dengan aria-sort di <TableHead>.
function SortButton<K extends string>({
  label,
  sortKey,
  sort,
  onSort,
}: {
  label: string
  sortKey: K
  sort: Sort<K>
  onSort: (k: K) => void
}) {
  const active = sort?.key === sortKey
  const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown
  return (
    <button
      type="button"
      onClick={() => onSort(sortKey)}
      title={`Urutkan berdasarkan ${label}`}
      className={`inline-flex items-center gap-1 rounded px-1 -mx-1 hover:bg-slate-200/60 focus-visible:outline-2 focus-visible:outline-brand-500 ${active ? "text-brand-900" : ""}`}
    >
      {label}
      <Icon className={`h-3.5 w-3.5 ${active ? "" : "opacity-40"}`} aria-hidden />
    </button>
  )
}

function ariaSortOf<K extends string>(sort: Sort<K>, key: K) {
  return sort?.key === key ? (sort.dir === "asc" ? ("ascending" as const) : ("descending" as const)) : undefined
}

export { SortButton, ariaSortOf }
