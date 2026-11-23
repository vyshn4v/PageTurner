import React from 'react';
import { Modal } from '@workspace/ui-components';
import './FilePreviewModal.css';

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

  React.useEffect(() => {
    let createdUrl: string | null = null;
    if (fileBlob) {
      createdUrl = URL.createObjectURL(fileBlob);
      setObjectUrl(createdUrl);

      if (mimeType.includes('text') || filename.endsWith('.txt')) {
        fileBlob.text().then(setTextContent).catch(() => setTextContent('Could not read text content.'));
      }
    } else if (fileUrl) {
      setObjectUrl(fileUrl);
      if (mimeType.includes('text') || filename.endsWith('.txt')) {
        fetch(fileUrl)
          .then((res) => res.text())
          .then(setTextContent)
          .catch(() => setTextContent('Could not load text content from storage.'));
      }
    }

    return () => {
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [fileBlob, fileUrl, mimeType, filename]);

  const ext = filename.split('.').pop()?.toLowerCase();
  const isPdf = ext === 'pdf' || mimeType === 'application/pdf';
  const isTxt = ext === 'txt' || mimeType.includes('text');

  // Format PDF URL with standard open parameters to fit width and show controls
  const pdfViewerUrl = React.useMemo(() => {
    if (!objectUrl) return '';
    if (objectUrl.includes('#')) return objectUrl;
    return `${objectUrl}#toolbar=1&navpanes=0&view=FitH`;
  }, [objectUrl]);

  const headerActions = objectUrl ? (
    <a
      href={objectUrl}
      target="_blank"
      rel="noreferrer"
      className="btn ghost modal-open-tab"
      title="Open original file in new tab"
    >
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
        <polyline points="15 3 21 3 21 9" />
        <line x1="10" y1="14" x2="21" y2="3" />
      </svg>
      <span>Open in tab</span>
    </a>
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

      {!isPdf && !isTxt && (
        <div className="m-note m-note-centered">
          Word and binary files cannot be directly rendered in the browser.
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
