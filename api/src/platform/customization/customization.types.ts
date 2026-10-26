export type PageDesign = { layout?: Record<string, string[]>; texts: Record<string, string>; images: Record<string, string>; styles: Record<string, { background?: string; text?: string; button?: string; buttonText?: string }> };
export type SiteDesign = { version: number; pages: Partial<Record<'website' | 'memories', PageDesign>> };
