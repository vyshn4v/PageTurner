import React, { useState, useRef, useCallback } from 'react';
import { DocumentItem } from '@workspace/shared-types';
import { FilePreviewModal } from './FilePreviewModal';

export interface DocumentsPageProps {
  searchTerm: string;
  onSelectDocument: (doc: DocumentItem) => void;
  showToast: (msg: string, kind?: string) => void;
}

interface LocalDocItem extends DocumentItem {
  pct?: number;
  file?: File;
  timer?: NodeJS.Timeout;
}

const PAGE_SIZE = 5;
const MAX_BYTES = 5 * 1024 * 1024;
const BUSY_MSG = 'Another document is currently being processed. Please wait for it to complete.';

const sampleDocs: LocalDocItem[] = [
  { id: 'sample_1', userId: 'user', filename: 'Vendor management policy.pdf', filePath: '', mimeType: 'application/pdf', sizeBytes: 2.1 * 1024 * 1024, status: 'COMPLETED', createdAt: '12 Nov 2026', updatedAt: '12 Nov 2026' },
  { id: 'sample_2', userId: 'user', filename: 'Asset disposal procedure.docx', filePath: '', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', sizeBytes: 840 * 1024, status: 'COMPLETED', createdAt: '10 Nov 2026', updatedAt: '10 Nov 2026' },
  { id: 'sample_3', userId: 'user', filename: 'Data transmission standard.pdf', filePath: '', mimeType: 'application/pdf', sizeBytes: 3.4 * 1024 * 1024, status: 'COMPLETED', createdAt: '09 Nov 2026', updatedAt: '09 Nov 2026' },
  { id: 'sample_4', userId: 'user', filename: 'Whistleblower channel guide.docx', filePath: '', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', sizeBytes: 1.2 * 1024 * 1024, status: 'COMPLETED', createdAt: '07 Nov 2026', updatedAt: '07 Nov 2026' },
  { id: 'sample_5', userId: 'user', filename: 'Incident response plan.pdf', filePath: '', mimeType: 'application/pdf', sizeBytes: 4.6 * 1024 * 1024, status: 'COMPLETED', createdAt: '05 Nov 2026', updatedAt: '05 Nov 2026' },
  { id: 'sample_6', userId: 'user', filename: 'Access review notes.txt', filePath: '', mimeType: 'text/plain', sizeBytes: 42 * 1024, status: 'FAILED', createdAt: '03 Nov 2026', updatedAt: '03 Nov 2026' },
  { id: 'sample_7', userId: 'user', filename: 'Backup and recovery policy.pdf', filePath: '', mimeType: 'application/pdf', sizeBytes: 2.9 * 1024 * 1024, status: 'COMPLETED', createdAt: '01 Nov 2026', updatedAt: '01 Nov 2026' },
];

export const DocumentsPage: React.FC<DocumentsPageProps> = ({
  searchTerm,
  onSelectDocument,
  showToast,
}) => {
  const [docs, setDocs] = useState<LocalDocItem[]>(sampleDocs);
  const [page, setPage] = useState(1);
  const [isDragOver, setIsDragOver] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<LocalDocItem | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceTargetId = useRef<string | null>(null);

  // Format file size
  const formatSize = (bytes: number) => {
    if (bytes < 1048576) {
      return Math.max(1, Math.round(bytes / 1024)) + ' KB';
    }
    return (bytes / 1048576).toFixed(1) + ' MB';
  };

  const getExt = (name: string) => name.split('.').pop()?.toLowerCase() || '';

  const getMimeLabel = (ext: string) => {
    switch (ext) {
      case 'pdf': return 'PDF document';
      case 'doc':
      case 'docx': return 'Word document';
      case 'txt': return 'Text file';
      default: return 'Document';
    }
  };

  const isBusy = useCallback(() => {
    return docs.some((d) => d.status === 'UPLOADING' || d.status === 'PROCESSING');
  }, [docs]);

  const handleStartUpload = async (file: File) => {
    const ext = getExt(file.name);
    const validExts = ['pdf', 'doc', 'docx', 'txt'];

    if (!validExts.includes(ext)) {
      showToast('Only PDF, DOC, DOCX and TXT files are allowed.', 'err');
      return;
    }

    if (file.size >= MAX_BYTES) {
      showToast('File must be smaller than 5 MB.', 'err');
      return;
    }

    if (isBusy()) {
      showToast(BUSY_MSG, 'err');
      return;
    }

    // If replacing an existing document
    if (replaceTargetId.current) {
      setDocs((prev) => prev.filter((d) => d.id !== replaceTargetId.current));
      replaceTargetId.current = null;
    }

    const newDocId = `doc_${Date.now()}`;
    const newDoc: LocalDocItem = {
      id: newDocId,
      userId: 'current_user',
      filename: file.name,
      filePath: file.name,
      mimeType: file.type || `application/${ext}`,
      sizeBytes: file.size,
      status: 'UPLOADING',
      pct: 0,
      file,
      createdAt: 'Just now',
      updatedAt: 'Just now',
    };

    setDocs((prev) => [newDoc, ...prev]);
    setPage(1);

    // Simulated / XMLHttpRequest upload progress
    const timer = setInterval(() => {
      setDocs((prev) =>
        prev.map((d) => {
          if (d.id !== newDocId) return d;
          const currentPct = d.pct || 0;
          const nextPct = Math.min(100, currentPct + 12 + Math.random() * 8);

          if (nextPct >= 100) {
            clearInterval(timer);
            setTimeout(() => {
              // Transition to PROCESSING
              setDocs((p2) =>
                p2.map((d2) => (d2.id === newDocId ? { ...d2, status: 'PROCESSING', pct: 100 } : d2))
              );
              // Complete after 3.5 seconds
              setTimeout(() => {
                setDocs((p3) =>
                  p3.map((d3) => (d3.id === newDocId ? { ...d3, status: 'COMPLETED' } : d3))
                );
                showToast(`"${file.name}" is ready. Select it to ask questions.`, 'ok');
              }, 3500);
            }, 300);
            return { ...d, pct: 100 };
          }
          return { ...d, pct: nextPct };
        })
      );
    }, 250);

    newDoc.timer = timer;
  };

  const handleCancelUpload = (doc: LocalDocItem) => {
    if (doc.timer) clearInterval(doc.timer);
    setDocs((prev) => prev.filter((d) => d.id !== doc.id));
    showToast('Upload cancelled');
  };

  const handleRetry = (doc: LocalDocItem) => {
    if (isBusy()) {
      showToast(BUSY_MSG, 'err');
      return;
    }

    setDocs((prev) =>
      prev.map((d) => (d.id === doc.id ? { ...d, status: 'PROCESSING' } : d))
    );

    setTimeout(() => {
      setDocs((prev) =>
        prev.map((d) => (d.id === doc.id ? { ...d, status: 'COMPLETED' } : d))
      );
      showToast(`"${doc.filename}" is ready. Select it to ask questions.`, 'ok');
    }, 3500);
  };

  const handleReplace = (doc: LocalDocItem) => {
    replaceTargetId.current = doc.id;
    fileInputRef.current?.click();
  };

  // Filter and pagination
  const filtered = docs.filter((d) =>
    d.filename.toLowerCase().includes(searchTerm.toLowerCase().trim())
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const activePage = Math.min(page, totalPages);
  const startIndex = (activePage - 1) * PAGE_SIZE;
  const pageDocs = filtered.slice(startIndex, startIndex + PAGE_SIZE);

  return (
    <section className="page active" id="page-docs">
      <h1>Documents</h1>
      <p className="sub">Select a completed document to ask questions about it.</p>

      {/* Upload Dropzone */}
      <div
        className={`dropzone ${isDragOver ? 'drag' : ''}`}
        id="drop"
        onDragEnter={(e) => { e.preventDefault(); setIsDragOver(true); }}
        onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          const f = e.dataTransfer.files[0];
          if (f) handleStartUpload(f);
        }}
      >
        <b>Upload a document</b>
        <span>Drag and drop, or select a file. PDF, DOC, DOCX or TXT, up to 5 MB.</span>
        <br /><br />
        <button
          className="btn"
          id="uploadBtn"
          onClick={() => {
            replaceTargetId.current = null;
            fileInputRef.current?.click();
          }}
        >
          Upload
        </button>
        <input
          type="file"
          ref={fileInputRef}
          accept=".pdf,.doc,.docx,.txt"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleStartUpload(f);
            e.target.value = '';
          }}
        />
      </div>

      {/* Documents List */}
      <div id="rows">
        {pageDocs.length === 0 ? (
          <div className="empty" style={{ padding: '40px', textAlign: 'center', color: 'var(--muted)' }}>
            No documents match "{searchTerm}".
          </div>
        ) : (
          pageDocs.map((doc) => {
            const ext = getExt(doc.filename);
            const isReady = doc.status === 'COMPLETED';
            const progress = Math.round(doc.pct || 0);

            return (
              <div
                key={doc.id}
                className={`dcard ${isReady ? 'ready' : ''}`}
                tabIndex={isReady ? 0 : undefined}
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest('button')) return;
                  if (isReady) onSelectDocument(doc);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && isReady && !(e.target as HTMLElement).closest('button')) {
                    onSelectDocument(doc);
                  }
                }}
              >
                <div className="d-top">
                  <div className={`fi ${ext}`}>
                    {ext.toUpperCase()}
                  </div>

                  <div className="d-info">
                    <div className="d-name">{doc.filename}</div>
                    <div className="d-meta">
                      {formatSize(doc.sizeBytes)}
                      <i className="dot" />
                      {getMimeLabel(ext)}
                    </div>
                  </div>

                  <div className="d-act">
                    {doc.status === 'UPLOADING' && (
                      <button
                        className="pill"
                        onClick={() => handleCancelUpload(doc)}
                      >
                        Cancel
                      </button>
                    )}
                    {doc.status === 'COMPLETED' && (
                      <button
                        className="pill view"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPreviewDoc(doc);
                        }}
                      >
                        View file
                      </button>
                    )}
                    {doc.status === 'FAILED' && (
                      <>
                        <button
                          className="pill"
                          onClick={() => handleReplace(doc)}
                        >
                          Replace
                        </button>
                        <button
                          className="pill red"
                          onClick={() => handleRetry(doc)}
                        >
                          &#8635; Retry
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Status Strip */}
                {doc.status === 'UPLOADING' && (
                  <div className="d-foot f-up">
                    <span className="ic">&uarr;</span>
                    Uploading {progress}%
                    <div className="bar">
                      <i style={{ width: `${progress}%` }} />
                    </div>
                  </div>
                )}

                {doc.status === 'PROCESSING' && (
                  <div className="d-foot f-proc">
                    <span className="ic">&hellip;</span>
                    Processing. You can keep using the app.
                  </div>
                )}

                {doc.status === 'COMPLETED' && (
                  <div className="d-foot f-ok">
                    <span className="ic">&#10003;</span>
                    Processed. Select to ask questions.
                  </div>
                )}

                {doc.status === 'FAILED' && (
                  <div className="d-foot f-err">
                    <span className="ic">!</span>
                    Processing stopped. Replace the file or try again.
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Pagination */}
      <div className="pager">
        <span id="count">
          Showing {filtered.length ? startIndex + 1 : 0}–{Math.min(startIndex + PAGE_SIZE, filtered.length)} of {filtered.length}
        </span>
        <div id="pages">
          <button
            disabled={activePage === 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            aria-label="Previous page"
          >
            &lsaquo;
          </button>

          {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              className={p === activePage ? 'on' : ''}
              onClick={() => setPage(p)}
            >
              {p}
            </button>
          ))}

          <button
            disabled={activePage === totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            aria-label="Next page"
          >
            &rsaquo;
          </button>
        </div>
      </div>

      {/* File Preview Modal */}
      {previewDoc && (
        <FilePreviewModal
          isOpen={Boolean(previewDoc)}
          onClose={() => setPreviewDoc(null)}
          filename={previewDoc.filename}
          mimeType={previewDoc.mimeType}
          fileBlob={previewDoc.file}
        />
      )}
    </section>
  );
};

export default DocumentsPage;
