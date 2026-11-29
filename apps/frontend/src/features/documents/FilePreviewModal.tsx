import React from 'react';
import { Modal } from '@workspace/ui-components';
import './FilePreviewModal.css';

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const SAFE_LINK_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);

export function detectPreviewKind(filename: string, mimeType: string): 'pdf' | 'docx' | 'txt' | 'other' {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const mime = mimeType.toLowerCase();
  if (ext === 'pdf' || mime === 'application/pdf') return 'pdf';
  if (ext === 'docx' || mime === DOCX_MIME) return 'docx';
  if (ext === 'txt' || mime.includes('text')) return 'txt';
  return 'other';
}

export function sanitizeRenderedDocxNodes(nodes: Node[], baseOrigin = 'https://localhost'): Node[] {
  const blockedTags = new Set(['IFRAME', 'OBJECT', 'EMBED', 'SCRIPT', 'BASE', 'META']);
  for (const node of nodes) {
    if (node.nodeType !== 1) continue;
    const root = node as Element;
    const tag = root.tagName.toUpperCase();

    if (blockedTags.has(tag)) continue;

    // Defense-in-depth alongside renderAltChunks: false
    root.querySelectorAll('iframe, object, embed, script, base, meta').forEach((el) => el.remove());

    const links = tag === 'A' ? [root] : Array.from(root.querySelectorAll('a[href]'));
    for (const link of links) {
      const href = link.getAttribute('href')?.trim() || '';
      if (!href) continue;
      if (href.startsWith('#')) continue;

      try {
        const parsed = new URL(href, baseOrigin);
        if (!SAFE_LINK_PROTOCOLS.has(parsed.protocol)) {
          link.removeAttribute('href');
        } else if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          link.setAttribute('target', '_blank');
          link.setAttribute('rel', 'noopener noreferrer');
        }
      } catch {
        link.removeAttribute('href');
      }
    }
  }
  return nodes;
}

export interface FilePreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  filename: string;
  mimeType: string;
  fileBlob?: Blob | null;
  fileUrl?: string | null;
}

export const FilePreviewModal: React.FC<FilePreviewModalProps> = ({
  isOpen,
  onClose,
  filename,
  mimeType,
  fileBlob,
  fileUrl,
}) => {
  const [objectUrl, setObjectUrl] = React.useState<string | null>(null);
  const [textContent, setTextContent] = React.useState<string | null>(null);
  const [isDocxLoading, setIsDocxLoading] = React.useState(false);
  const [docxError, setDocxError] = React.useState<string | null>(null);

  const docxStyleRef = React.useRef<HTMLDivElement>(null);
  const docxBodyRef = React.useRef<HTMLDivElement>(null);

  const previewKind = detectPreviewKind(filename, mimeType);
  const isPdf = previewKind === 'pdf';
  const isTxt = previewKind === 'txt';
  const isDocx = previewKind === 'docx';

  React.useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    let createdUrl: string | null = null;

    setTextContent(null);
    setDocxError(null);
    setIsDocxLoading(false);
    docxStyleRef.current?.replaceChildren();
    docxBodyRef.current?.replaceChildren();

    if (!isOpen) {
      setObjectUrl(null);
      return () => controller.abort();
    }

    if (fileBlob) {
      createdUrl = URL.createObjectURL(fileBlob);
      setObjectUrl(createdUrl);
    } else if (fileUrl) {
      setObjectUrl(fileUrl);
    } else {
      setObjectUrl(null);
    }

    if (isTxt) {
      if (fileBlob) {
        fileBlob
          .text()
          .then((text) => {
            if (!cancelled) setTextContent(text);
          })
          .catch(() => {
            if (!cancelled) setTextContent('Could not read text content.');
          });
      } else if (fileUrl) {
        fetch(fileUrl, { signal: controller.signal })
          .then((res) => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.text();
          })
          .then((text) => {
            if (!cancelled) setTextContent(text);
          })
          .catch((err) => {
            if (!cancelled && err?.name !== 'AbortError') {
              setTextContent('Could not load text content from storage.');
            }
          });
      }
    } else if (isDocx && (fileBlob || fileUrl)) {
      setIsDocxLoading(true);
      (async () => {
        try {
          const data = fileBlob
            ? await fileBlob.arrayBuffer()
            : await fetch(fileUrl as string, { signal: controller.signal }).then((res) => {
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                return res.arrayBuffer();
              });

          if (cancelled) return;

          const { parseAsync, renderDocument } = await import('docx-preview');
          const options = {
            className: 'docx-preview',
            inWrapper: true,
            renderAltChunks: false,
            useBase64URL: true,
          };

          const parsedDoc = await parseAsync(data, options);
          const renderedNodes = await renderDocument(parsedDoc, options);
          if (cancelled) return;

          const sanitizedNodes = sanitizeRenderedDocxNodes(
            renderedNodes,
            typeof window !== 'undefined' ? window.location.origin : 'https://localhost'
          );

          const styleNodes: Node[] = [];
          const contentNodes: Node[] = [];
          for (const node of sanitizedNodes) {
            if (node.nodeType === 8 || ['IFRAME', 'OBJECT', 'EMBED', 'SCRIPT'].includes(node.nodeName)) {
              continue;
            }
            if (node.nodeName === 'STYLE') {
              styleNodes.push(node);
            } else {
              contentNodes.push(node);
            }
          }

          docxStyleRef.current?.replaceChildren(...styleNodes);
          docxBodyRef.current?.replaceChildren(...contentNodes);
        } catch (err) {
          if (!cancelled && (err as { name?: string })?.name !== 'AbortError') {
            setDocxError('Could not render Word document preview.');
          }
        } finally {
          if (!cancelled) {
            setIsDocxLoading(false);
          }
        }
      })();
    }

    return () => {
      cancelled = true;
      controller.abort();
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [isOpen, fileBlob, fileUrl, isTxt, isDocx]);

  // Format PDF URL with standard open parameters to fit width and show controls
  const pdfViewerUrl = React.useMemo(() => {
    if (!objectUrl) return '';
    if (objectUrl.includes('#')) return objectUrl;
    return `${objectUrl}#toolbar=1&navpanes=0&view=FitH`;
  }, [objectUrl]);

  const headerActions = objectUrl ? (
    isDocx ? (
      <a
        href={objectUrl}
        download={filename}
        className="btn ghost modal-open-tab"
        title="Download original file"
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
        <span>Download</span>
      </a>
    ) : (
      <a
        href={objectUrl}
        target="_blank"
        rel="noreferrer"
        className="btn ghost modal-open-tab"
        title="Open original file in new tab"
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
          <polyline points="15 3 21 3 21 9" />
          <line x1="10" y1="14" x2="21" y2="3" />
        </svg>
        <span>Open in tab</span>
      </a>
    )
  ) : null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={filename} actions={headerActions}>
      {isPdf && objectUrl && (
        <iframe
          src={pdfViewerUrl}
          title={filename}
          className="pdf-preview-iframe"
        />
      )}

      {isTxt && (
        <pre className="txt-preview-content">
          {textContent || 'Loading text preview...'}
        </pre>
      )}

      {isDocx && !docxError && (
        <div className="docx-preview-scroll">
          {isDocxLoading && (
            <div className="docx-preview-status" role="status">
              Loading document preview...
            </div>
          )}
          <div ref={docxStyleRef} aria-hidden="true" />
          <div ref={docxBodyRef} />
        </div>
      )}

      {((!isPdf && !isTxt && !isDocx) || docxError) && (
        <div className="m-note m-note-centered">
          {docxError || 'Word and binary files cannot be directly rendered in the browser.'}
          <br /><br />
          {objectUrl && (
            <a href={objectUrl} download={filename} className="btn" target="_blank" rel="noreferrer">
              Download file
            </a>
          )}
        </div>
      )}
    </Modal>
  );
};
