export declare const DEFAULT_MAX_DEPTH = 3;
export declare const DEFAULT_MIN_ENTRIES = 1;
export interface TocEntry {
    depth: number;
    text: string;
    slug: string;
}
export interface TocIdsOptions {
    maxDepth?: number;
    minEntries?: number;
    showByDefault?: boolean;
}
/** Plain text of a hast node, mirroring mdast-util-to-string for headings. */
export declare function hastText(node: any): string;
/**
 * Collect one entry per rendered heading whose id rehype-slug assigned.
 * Headings without an id string are skipped: no id means no anchor to link to.
 */
export declare function collectEntries(tree: any, maxDepth?: number): TocEntry[];
/** The stock TOC indents from the shallowest heading that it kept. */
export declare function normaliseDepths(entries: TocEntry[]): TocEntry[];
export declare function shouldShowToc(entries: TocEntry[], minEntries: number): boolean;
export default function TocIdsTransformer(opts?: TocIdsOptions): {
    name: string;
    htmlPlugins(): (() => (tree: any, file: any) => void)[];
};
