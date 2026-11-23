import React from 'react';
import { Modal } from '@workspace/ui-components';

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

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={filename}>
      {isPdf && objectUrl && (
        <iframe src={objectUrl} title={filename} style={{ width: '100%', height: '520px', border: 'none' }} />
      )}

      {isTxt && (
        <pre style={{ maxHeight: '520px', overflow: 'auto', whiteSpace: 'pre-wrap', fontFamily: 'monospace' }}>
          {textContent || 'Loading text preview...'}
        </pre>
      )}

      {!isPdf && !isTxt && (
        <div className="m-note" style={{ padding: '20px', textAlign: 'center' }}>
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
