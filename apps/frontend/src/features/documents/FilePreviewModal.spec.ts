import { describe, it, expect } from 'vitest';
import { detectPreviewKind, sanitizeRenderedDocxNodes } from './FilePreviewModal';

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

interface StubElement {
  nodeType: number;
  tagName: string;
  readonly removed: boolean;
  getAttribute: (name: string) => string | null;
  setAttribute: (name: string, value: string) => void;
  removeAttribute: (name: string) => void;
  remove: () => void;
  append: (child: StubElement) => void;
  querySelectorAll: (selector: string) => StubElement[];
}

function createStubElement(tagName: string, attrs: Record<string, string> = {}): StubElement {
  const attributes = new Map<string, string>(Object.entries(attrs));
  let removed = false;
  const children: StubElement[] = [];

  return {
    nodeType: 1,
    tagName,
    get removed() {
      return removed;
    },
    getAttribute(name: string) {
      return attributes.get(name) ?? null;
    },
    setAttribute(name: string, value: string) {
      attributes.set(name, value);
    },
    removeAttribute(name: string) {
      attributes.delete(name);
    },
    remove() {
      removed = true;
    },
    append(child: StubElement) {
      children.push(child);
    },
    querySelectorAll(selector: string) {
      if (selector === 'a[href]') {
        return children.filter((c) => !c.removed && c.tagName.toUpperCase() === 'A' && c.getAttribute('href') !== null);
      }
      const wanted = new Set(selector.split(',').map((s) => s.trim().toUpperCase()));
      return children.filter((c) => !c.removed && wanted.has(c.tagName.toUpperCase()));
    },
  };
}

describe('FilePreviewModal helpers', () => {
  it('detects preview kinds for pdf, docx, txt, and unsupported files', () => {
    expect(detectPreviewKind('report.PDF', 'application/octet-stream')).toBe('pdf');
    expect(detectPreviewKind('document', 'application/pdf')).toBe('pdf');
    expect(detectPreviewKind('Contract.DOCX', 'application/octet-stream')).toBe('docx');
    expect(detectPreviewKind('document', DOCX_MIME)).toBe('docx');
    expect(detectPreviewKind('notes.txt', 'application/octet-stream')).toBe('txt');
    expect(detectPreviewKind('notes', 'text/plain')).toBe('txt');
    expect(detectPreviewKind('legacy.doc', 'application/msword')).toBe('other');
  });

  it('strips unsafe links and embedded active tags from rendered docx nodes', () => {
    const container = createStubElement('div');
    const jsLink = createStubElement('a', { href: 'javascript:alert(1)' });
    const dataLink = createStubElement('a', { href: 'data:text/html,<script>alert(1)</script>' });
    const extLink = createStubElement('a', { href: 'https://example.com/docs' });
    const anchorLink = createStubElement('a', { href: '#section-2' });
    const iframe = createStubElement('iframe', { srcdoc: '<script>alert(1)</script>' });

    container.append(jsLink);
    container.append(dataLink);
    container.append(extLink);
    container.append(anchorLink);
    container.append(iframe);

    sanitizeRenderedDocxNodes([container as unknown as Node]);

    expect(jsLink.getAttribute('href')).toBeNull();
    expect(dataLink.getAttribute('href')).toBeNull();
    expect(extLink.getAttribute('href')).toBe('https://example.com/docs');
    expect(extLink.getAttribute('target')).toBe('_blank');
    expect(extLink.getAttribute('rel')).toBe('noopener noreferrer');
    expect(anchorLink.getAttribute('href')).toBe('#section-2');
    expect(anchorLink.getAttribute('target')).toBeNull();
    expect(iframe.removed).toBe(true);
  });
});
