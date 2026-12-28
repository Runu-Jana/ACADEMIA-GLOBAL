import type { ProductFormValues } from '@/components/admin/product-form'
import { toRupees } from './shop'

// Kept out of the form's own file: that one is client-only, and the edit page
// calls this on the server.

/** Maps a database row into the rupee-denominated shape the form edits. */
export function toFormValues(p: {
  id: string; slug: string; title: string; subtitle: string; kind: string; category: string
  description: string; highlights: unknown; price: number; mrp: number | null; stock: number
  sku: string | null; imageUrl: string | null; images: unknown; status: string; featured: boolean
  author: string | null; publisher: string | null; isbn: string | null; edition: string | null
  language: string | null; pages: number | null; binding: string | null; publishedYear: number | null
  examTags: unknown; brand: string | null; specs: unknown
}): ProductFormValues {
  const list = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []

  return {
    id: p.id, slug: p.slug, title: p.title, subtitle: p.subtitle, kind: p.kind,
    category: p.category, description: p.description, highlights: list(p.highlights),
    priceRupees: toRupees(p.price), mrpRupees: p.mrp === null ? null : toRupees(p.mrp),
    stock: p.stock, sku: p.sku ?? '', imageUrl: p.imageUrl ?? '', images: list(p.images),
    status: p.status, featured: p.featured,
    author: p.author ?? '', publisher: p.publisher ?? '', isbn: p.isbn ?? '',
    edition: p.edition ?? '', language: p.language ?? 'English', pages: p.pages,
    binding: p.binding ?? 'Paperback', publishedYear: p.publishedYear,
    examTags: list(p.examTags), brand: p.brand ?? '', specs: list(p.specs),
  }
}
