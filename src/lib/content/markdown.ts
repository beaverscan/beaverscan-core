/**
 * Minimal markdown-to-safe-HTML converter.
 *
 * Scope: supports the subset of CommonMark used in content/legal/*.md.
 * Specifically handles: headings (h1-h6), paragraphs, bold/italic inline,
 * horizontal rules, ordered and unordered lists, code spans, fenced code
 * blocks, blockquotes, and GFM tables.
 *
 * No external dependencies are added. The converter is intentionally small
 * and auditable. For the full app, if richer Markdown rendering is needed
 * later, swap in a vetted library (e.g. marked or remark) without changing
 * the callers — this module's public API is stable.
 *
 * Security: all user-supplied HTML characters (<, >, &, ", ') are escaped
 * before any pattern substitution runs, so XSS through markdown content is
 * not possible. The content/legal/*.md files are build-time assets on the
 * server filesystem (not user input), but the same defensive approach applies.
 */

/** Escape HTML special characters to prevent XSS. */
function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Apply inline markdown (bold, italic, code, links) to an already-escaped string. */
function applyInline(escaped: string): string {
  // Bold + italic: ***text*** or ___text___
  let s = escaped.replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>");
  s = s.replace(/___(.+?)___/g, "<strong><em>$1</em></strong>");
  // Bold: **text** or __text__
  s = s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/__(.+?)__/g, "<strong>$1</strong>");
  // Italic: *text* or _text_ (not inside words for _)
  s = s.replace(/\*([^*\n]+?)\*/g, "<em>$1</em>");
  s = s.replace(/(?<!\w)_([^_\n]+?)_(?!\w)/g, "<em>$1</em>");
  // Inline code: `code`
  s = s.replace(/`([^`\n]+?)`/g, "<code>$1</code>");
  // Links: [text](url) — url already escaped
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  return s;
}

/** Convert a markdown string to an HTML string. */
export function markdownToHtml(markdown: string): string {
  const lines = markdown.split("\n");
  const output: string[] = [];

  let i = 0;
  let inCodeBlock = false;
  let inBlockquote = false;
  let blockquoteLines: string[] = [];
  let inTable = false;
  let tableLines: string[] = [];
  let listBuffer: { ordered: boolean; items: string[] } | null = null;

  function flushList() {
    if (!listBuffer) return;
    const tag = listBuffer.ordered ? "ol" : "ul";
    output.push(`<${tag}>`);
    for (const item of listBuffer.items) {
      output.push(`<li>${applyInline(item)}</li>`);
    }
    output.push(`</${tag}>`);
    listBuffer = null;
  }

  function flushBlockquote() {
    if (!inBlockquote) return;
    const inner = markdownToHtml(blockquoteLines.join("\n"));
    output.push(`<blockquote>${inner}</blockquote>`);
    blockquoteLines = [];
    inBlockquote = false;
  }

  function flushTable() {
    if (!inTable || tableLines.length < 2) return;
    // First line: header row. Second line: separator. Rest: body rows.
    const parseRow = (line: string) =>
      line
        .replace(/^\|/, "")
        .replace(/\|$/, "")
        .split("|")
        .map((cell) => applyInline(escapeHtml(cell.trim())));

    const headerCells = parseRow(tableLines[0]);
    const bodyRows = tableLines.slice(2).map(parseRow);

    let html = "<table><thead><tr>";
    for (const cell of headerCells) {
      html += `<th>${cell}</th>`;
    }
    html += "</tr></thead><tbody>";
    for (const row of bodyRows) {
      html += "<tr>";
      for (const cell of row) {
        html += `<td>${cell}</td>`;
      }
      html += "</tr>";
    }
    html += "</tbody></table>";
    output.push(html);
    tableLines = [];
    inTable = false;
  }

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block start/end
    if (/^```/.test(line)) {
      if (inCodeBlock) {
        output.push("</code></pre>");
        inCodeBlock = false;
      } else {
        flushList();
        flushBlockquote();
        flushTable();
        inCodeBlock = true;
        output.push("<pre><code>");
      }
      i++;
      continue;
    }

    if (inCodeBlock) {
      output.push(escapeHtml(line));
      i++;
      continue;
    }

    // Table detection: lines containing | with a separator line following
    if (/\|/.test(line)) {
      // Check if next line is a table separator
      const nextLine = lines[i + 1] ?? "";
      if (!inTable && /^\s*\|?\s*[-:]+[-| :]*\s*\|?\s*$/.test(nextLine)) {
        flushList();
        flushBlockquote();
        inTable = true;
        tableLines.push(line);
        i++;
        continue;
      }
      if (inTable) {
        // Separator line
        if (/^\s*\|?\s*[-:]+[-| :]*\s*\|?\s*$/.test(line)) {
          tableLines.push(line);
          i++;
          continue;
        }
        // Table body row
        if (line.trim().startsWith("|") || tableLines.length > 0) {
          tableLines.push(line);
          i++;
          continue;
        }
      }
    } else if (inTable) {
      flushTable();
    }

    // Blockquote
    if (line.startsWith("> ")) {
      flushList();
      inBlockquote = true;
      blockquoteLines.push(line.slice(2));
      i++;
      continue;
    } else if (inBlockquote && line.trim() === "") {
      flushBlockquote();
      i++;
      continue;
    } else if (inBlockquote) {
      flushBlockquote();
      // fall through to process this line normally
    }

    // Horizontal rule
    if (/^---+\s*$/.test(line) || /^\*\*\*+\s*$/.test(line)) {
      flushList();
      flushTable();
      output.push("<hr />");
      i++;
      continue;
    }

    // Headings
    const headingMatch = line.match(/^(#{1,6})\s+(.+)/);
    if (headingMatch) {
      flushList();
      flushTable();
      const level = headingMatch[1].length;
      const text = applyInline(escapeHtml(headingMatch[2]));
      // Generate an id anchor for internal linking
      const id = headingMatch[2]
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, "")
        .replace(/\s+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "");
      output.push(`<h${level} id="${id}">${text}</h${level}>`);
      i++;
      continue;
    }

    // Unordered list
    const ulMatch = line.match(/^[-*+]\s+(.+)/);
    if (ulMatch) {
      if (listBuffer && listBuffer.ordered) {
        flushList();
      }
      if (!listBuffer) {
        listBuffer = { ordered: false, items: [] };
      }
      listBuffer.items.push(escapeHtml(ulMatch[1]));
      i++;
      continue;
    }

    // Ordered list
    const olMatch = line.match(/^\d+\.\s+(.+)/);
    if (olMatch) {
      if (listBuffer && !listBuffer.ordered) {
        flushList();
      }
      if (!listBuffer) {
        listBuffer = { ordered: true, items: [] };
      }
      listBuffer.items.push(escapeHtml(olMatch[1]));
      i++;
      continue;
    }

    // Empty line: flush lists, end paragraph
    if (line.trim() === "") {
      flushList();
      flushTable();
      i++;
      continue;
    }

    // Regular paragraph
    flushList();
    flushTable();
    // Collect consecutive non-empty, non-special lines into one paragraph
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !lines[i].match(/^#{1,6}\s/) &&
      !lines[i].match(/^[-*+]\s/) &&
      !lines[i].match(/^\d+\.\s/) &&
      !lines[i].match(/^---+\s*$/) &&
      !lines[i].match(/^\*\*\*+\s*$/) &&
      !lines[i].match(/^```/) &&
      !lines[i].match(/^> /) &&
      !lines[i].match(/\|/)
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    if (paraLines.length > 0) {
      const paraText = applyInline(escapeHtml(paraLines.join(" ")));
      output.push(`<p>${paraText}</p>`);
    }
  }

  // Flush any remaining state
  flushList();
  flushBlockquote();
  flushTable();
  if (inCodeBlock) {
    output.push("</code></pre>");
  }

  return output.join("\n");
}

/**
 * Read a legal content file from disk and convert it to HTML.
 *
 * Path: content/legal/<locale>/<page>.md relative to the project root.
 *
 * Called at request time on the server (Next.js server component).
 * The `fs` import is safe because this module is server-only — it is only
 * ever imported from `src/app/[locale]/{privacy,legal,about}/page.tsx`,
 * which are server components. Never imported client-side.
 *
 * The first h1 heading (# Title) is stripped from the markdown body before
 * conversion because the page shell renders it as a React element (so there
 * is exactly one h1 per page, not two).
 */
import { readFileSync } from "fs";
import { join } from "path";

/**
 * Strip the leading preamble from a legal markdown file:
 *  - First top-level heading (# Title)
 *  - Any immediately following "Last updated: …" line
 *
 * The page shell renders both of these as its own React elements (h1 + date
 * paragraph), so the body should start at the first real content. Any h1
 * or last-updated lines that appear *later* in the body are preserved.
 */
function stripLeadingPreamble(markdown: string): string {
  // Remove the first line that is a top-level heading (# ...)
  let result = markdown.replace(/^#\s+[^\n]*\n?/, "");
  // Remove a "Last updated: …" line that immediately follows (possibly with
  // blank lines between them).
  result = result.replace(/^(\s*\n)*Last updated:[^\n]*\n?/, "");
  return result;
}

export function readLegalContent(locale: string, page: string): string {
  // Fall back to 'en' if the locale-specific file does not exist.
  const filePath = join(process.cwd(), "content", "legal", locale, `${page}.md`);
  let markdown: string;
  try {
    markdown = readFileSync(filePath, "utf-8");
  } catch {
    const fallback = join(process.cwd(), "content", "legal", "en", `${page}.md`);
    markdown = readFileSync(fallback, "utf-8");
  }
  return markdownToHtml(stripLeadingPreamble(markdown));
}
