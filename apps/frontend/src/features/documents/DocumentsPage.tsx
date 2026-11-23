import React, { useState, useRef, useCallback, useEffect } from 'react';
import { DocumentItem, PaginatedDocumentsResponse, RequestUploadResponse } from '@workspace/shared-types';
import { FilePreviewModal } from './FilePreviewModal';
import { apiRequest } from '../../services/api';

export interface DocumentsPageProps {
  searchTerm: string;
  onSelectDocument: (doc: DocumentItem) => void;
  showToast: (msg: string, kind?: string) => void;
}

interface LocalDocItem extends DocumentItem {
  pct?: number;
  xhr?: XMLHttpRequest;
}

const PAGE_SIZE = 5;
const MAX_BYTES = 5 * 1024 * 1024;
const TWO_MINUTES_MS = 2 * 60 * 1000;
const BUSY_MSG = 'Another document is currently being processed. Please wait for it to complete.';

export const DocumentsPage: React.FC<DocumentsPageProps> = ({
  searchTerm,
  onSelectDocument,
  showToast,
}) => {
  const [docs, setDocs] = useState<LocalDocItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<{ filename: string; mimeType: string; url: string } | null>(null);
  const [expandedErrorDocIds, setExpandedErrorDocIds] = useState<Record<string, boolean>>({});
  const [currentTime, setCurrentTime] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(Date.now());
    }, 10000);
    return () => clearInterval(timer);
  }, []);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;

  const isTakingMoreThan2Min = useCallback(
    (doc: DocumentItem) => {
      const createdTime = new Date(doc.createdAt).getTime();
      if (isNaN(createdTime)) return false;
      return currentTime - createdTime >= TWO_MINUTES_MS;
    },
    [currentTime]
  );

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

  const formatDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString(undefined, {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return dateStr;
    }
  };

  const isBusy = useCallback(() => {
    return docs.some((d) => {
      if (d.status === 'COMPLETED' || d.status === 'FAILED') return false;
      const createdTime = new Date(d.createdAt).getTime();
      if (!isNaN(createdTime) && currentTime - createdTime >= TWO_MINUTES_MS) {
        return false;
      }
      return d.status === 'UPLOADING' || d.status === 'PROCESSING' || d.status === 'PENDING_UPLOAD';
    });
  }, [docs, currentTime]);

  // Completely stable fetchDocuments callback (zero external dependencies)
  const fetchDocuments = useCallback(async (pageNum: number, search: string) => {
    try {
      setIsLoading(true);
      const params = new URLSearchParams({
        page: String(pageNum),
        limit: String(PAGE_SIZE),
        ...(search.trim() ? { search: search.trim() } : {}),
      });

      const res = await apiRequest<PaginatedDocumentsResponse>(`/documents?${params.toString()}`);
      setDocs((prev) => {
        const activeUploads = prev.filter((d) => d.status === 'UPLOADING');
        const items = res.items.map((item) => {
          const uploading = prev.find((p) => p.id === item.id && p.status === 'UPLOADING');
          return uploading || item;
        });
        const pendingUploads = activeUploads.filter((u) => !items.some((it) => it.id === u.id));
        return [...pendingUploads, ...items];
      });
      setTotalCount(res.total);
      setTotalPages(Math.max(1, res.totalPages));
    } catch (err) {
      // Do not trigger toast loops on background network failure
      console.error('Failed to fetch documents:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Fetch when page or searchTerm changes
  useEffect(() => {
    fetchDocuments(page, searchTerm);
  }, [page, searchTerm, fetchDocuments]);

  // When searchTerm changes, reset page to 1
  const prevSearchRef = useRef(searchTerm);
  useEffect(() => {
    if (prevSearchRef.current !== searchTerm) {
      prevSearchRef.current = searchTerm;
      setPage(1);
    }
  }, [searchTerm]);

  // Removed automatic polling in favor of the manual Refresh button

  const handleStartUpload = async (file: File) => {
    const ext = getExt(file.name);
    const validExts = ['pdf', 'docx', 'txt'];

    if (!validExts.includes(ext)) {
      showToastRef.current('Only PDF, DOCX and TXT files are allowed.', 'err');
      return;
    }

    if (file.size >= MAX_BYTES) {
      showToastRef.current('File must be smaller than 5 MB.', 'err');
      return;
    }

    if (isBusy()) {
      showToastRef.current(BUSY_MSG, 'err');
      return;
    }

    let uploadDocId = '';
    try {
      // 1. Request presigned upload URL from backend
      const uploadRes = await apiRequest<RequestUploadResponse>('/documents/request-upload', {
        method: 'POST',
        body: JSON.stringify({
          filename: file.name,
          mimeType: file.type || (ext === 'pdf' ? 'application/pdf' : 'application/octet-stream'),
          sizeBytes: file.size,
        }),
      });

      uploadDocId = uploadRes.documentId;

      const uploadingDoc: LocalDocItem = {
        id: uploadDocId,
        userId: 'current',
        filename: file.name,
        filePath: uploadRes.filePath,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        status: 'UPLOADING',
        pct: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      setDocs((prev) => [uploadingDoc, ...prev]);

      // 2. Direct upload to Supabase Storage with live progress
      const xhr = new XMLHttpRequest();
      uploadingDoc.xhr = xhr;

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          const pct = Math.round((event.loaded / event.total) * 100);
          setDocs((prev) =>
            prev.map((d) => (d.id === uploadDocId ? { ...d, pct: Math.min(99, pct) } : d))
          );
        }
      };

      xhr.onload = async () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          setDocs((prev) =>
            prev.map((d) => (d.id === uploadDocId ? { ...d, pct: 100, status: 'PROCESSING' } : d))
          );
          showToastRef.current(`"${file.name}" uploaded. Background processing started...`, 'ok');
          fetchDocuments(page, searchTerm);

          /*
          // Manual backend status update & trigger callback
          // Commented out for now; Supabase Storage Webhook / Trigger handles ingestion automatically on upload
          try {
            await apiRequest(`/documents/${uploadDocId}/status`, {
              method: 'POST',
              body: JSON.stringify({ status: 'PROCESSING' }),
            });
          } catch (err) {
            showToastRef.current(err instanceof Error ? err.message : 'Failed to trigger processing', 'err');
          }
          */
        } else {
          setDocs((prev) =>
            prev.map((d) => (d.id === uploadDocId ? { ...d, status: 'FAILED', errorMessage: 'Upload failed' } : d))
          );
          await apiRequest(`/documents/${uploadDocId}/status`, {
            method: 'POST',
            body: JSON.stringify({ status: 'FAILED', errorMessage: `Upload failed (HTTP ${xhr.status})` }),
          }).catch(() => {});
          showToastRef.current('Failed to upload file to storage.', 'err');
        }
      };

      xhr.onerror = async () => {
        setDocs((prev) =>
          prev.map((d) => (d.id === uploadDocId ? { ...d, status: 'FAILED', errorMessage: 'Network error during upload' } : d))
        );
        await apiRequest(`/documents/${uploadDocId}/status`, {
          method: 'POST',
          body: JSON.stringify({ status: 'FAILED', errorMessage: 'Network error during upload' }),
        }).catch(() => {});
        showToastRef.current('Network error during upload.', 'err');
      };

      xhr.open('PUT', uploadRes.signedUrl);
      xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
      xhr.send(file);
    } catch (err) {
      showToastRef.current(err instanceof Error ? err.message : 'Upload initialization failed', 'err');
    }
  };

  const handleCancelUpload = async (doc: LocalDocItem) => {
    if (doc.xhr) {
      doc.xhr.abort();
    }
    try {
      await apiRequest(`/documents/${doc.id}`, { method: 'DELETE' });
    } catch {
      // Continue
    }
    setDocs((prev) => prev.filter((d) => d.id !== doc.id));
    showToastRef.current('Upload cancelled');
  };

  const handleRetry = async (doc: LocalDocItem) => {
    if (isBusy()) {
      showToastRef.current(BUSY_MSG, 'err');
      return;
    }

    try {
      await apiRequest(`/documents/${doc.id}/retry`, { method: 'POST' });
      setDocs((prev) =>
        prev.map((d) => (d.id === doc.id ? { ...d, status: 'PROCESSING', errorMessage: null } : d))
      );
      showToastRef.current(`Retrying processing for "${doc.filename}"...`, 'ok');
      fetchDocuments(page, searchTerm);
    } catch (err) {
      showToastRef.current(err instanceof Error ? err.message : 'Retry failed', 'err');
    }
  };

  const handleDelete = async (doc: DocumentItem) => {
    if (!window.confirm(`Are you sure you want to delete "${doc.filename}"?`)) {
      return;
    }
    try {
      await apiRequest(`/documents/${doc.id}`, { method: 'DELETE' });
      showToastRef.current(`"${doc.filename}" deleted`, 'ok');
      fetchDocuments(page, searchTerm);
    } catch (err) {
      showToastRef.current(err instanceof Error ? err.message : 'Failed to delete document', 'err');
    }
  };

  const handleViewFile = async (doc: DocumentItem) => {
    try {
      const res = await apiRequest<{ url: string; filename: string; mimeType: string }>(
        `/documents/${doc.id}/url`
      );
      setPreviewDoc({
        filename: doc.filename,
        mimeType: doc.mimeType,
        url: res.url,
      });
    } catch (err) {
      showToastRef.current(err instanceof Error ? err.message : 'Failed to retrieve file preview URL', 'err');
    }
  };

  const startIndex = (page - 1) * PAGE_SIZE;

  return (
    <section className="page active" id="page-docs">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', gap: '16px' }}>
        <div>
          <h1 style={{ margin: 0 }}>Documents</h1>
          <p className="sub" style={{ margin: '4px 0 0 0' }}>Upload files and select any completed document to ask questions about it.</p>
        </div>
        <button
          type="button"
          className="btn ghost"
          id="refreshBtn"
          aria-label="Refresh documents"
          onClick={() => fetchDocuments(page, searchTerm)}
          disabled={isLoading}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '13px',
            cursor: isLoading ? 'default' : 'pointer',
            padding: '7px 14px',
            height: '36px',
            whiteSpace: 'nowrap',
          }}
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{
              animation: isLoading ? 'spin 1s linear infinite' : 'none',
            }}
            aria-hidden="true"
          >
            <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
          </svg>
          <span>{isLoading ? 'Refreshing...' : 'Refresh'}</span>
        </button>
      </div>

      {/* Demo Notice Banner */}
      <div className="demo-notice-banner" role="status">
        <div className="demo-notice-icon" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
        </div>
        <div className="demo-notice-content">
          <strong className="demo-notice-title">Demo Notice:</strong>
          <span className="demo-notice-text">
            Only one document can be processed at a time. Please upload concise documents (text size up to ~20–25 pages or ~100,000 characters, under 5 MB file size). Very large documents cannot be processed due to demo capacity limits.
          </span>
        </div>
      </div>

      {/* Upload Dropzone */}
      <div
        className={`dropzone ${isDragOver ? 'drag' : ''}`}
        id="drop"
        onClick={() => {
          fileInputRef.current?.click();
        }}
        style={{ cursor: 'pointer' }}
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
        <span>Drag and drop, or select a file. PDF, DOCX or TXT, up to 5 MB.</span>
        <div style={{ marginTop: '10px' }}>
          <button
            type="button"
            id="uploadBtn"
            aria-label="Upload document"
            title="Click or drag files here to upload"
            onClick={(e) => {
              e.stopPropagation();
              fileInputRef.current?.click();
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'none',
              border: 'none',
              padding: '6px',
              cursor: 'pointer',
              color: '#000000',
              transition: 'transform 0.2s ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = 'scale(1.08)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = 'scale(1)';
            }}
          >
            <svg
              width="44"
              height="44"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              {/* Rounded Frame with open top-right */}
              <path d="M13 3H7a4 4 0 0 0-4 4v10a4 4 0 0 0 4 4h10a4 4 0 0 0 4-4v-6" />
              {/* Plus sign (+) */}
              <line x1="18" y1="2" x2="18" y2="8" />
              <line x1="15" y1="5" x2="21" y2="5" />
              {/* Sun circle */}
              <circle cx="8" cy="8.5" r="1.8" />
              {/* Mountain landscape */}
              <path d="M3.5 15l4-4a1.6 1.6 0 0 1 2.3 0l2 2a1.4 1.4 0 0 0 2 0l3-3a1.6 1.6 0 0 1 2.3 0l1.9 1.9" />
            </svg>
          </button>
        </div>
        <input
          type="file"
          ref={fileInputRef}
          accept=".pdf,.docx,.txt"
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
        {docs.length === 0 && !isLoading ? (
          <div className="empty" style={{ padding: '40px', textAlign: 'center', color: 'var(--muted)' }}>
            {searchTerm ? `No documents match "${searchTerm}".` : 'No documents uploaded yet. Upload a document above to get started.'}
          </div>
        ) : (
          docs.map((doc) => {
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
                  if (e.nativeEvent.isComposing || e.keyCode === 229) return;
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
                      <i className="dot" />
                      <span>{formatDate(doc.createdAt)}</span>
                    </div>
                  </div>

                  <div className="d-act">
                    {/* For any non-completed document delayed beyond 2 minutes, ONLY show Delete */}
                    {isTakingMoreThan2Min(doc) && doc.status !== 'COMPLETED' ? (
                      <button
                        className="pill red"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(doc);
                        }}
                      >
                        Delete
                      </button>
                    ) : (
                      <>
                        {doc.status === 'UPLOADING' && (
                          <button
                            className="pill"
                            onClick={() => handleCancelUpload(doc)}
                          >
                            Cancel
                          </button>
                        )}
                        {doc.status === 'COMPLETED' && (
                          <>
                            <button
                              className="pill view"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleViewFile(doc);
                              }}
                            >
                              View file
                            </button>
                            <button
                              className="pill"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDelete(doc);
                              }}
                            >
                              Delete
                            </button>
                          </>
                        )}
                        {doc.status === 'FAILED' && (
                          <>
                            <button
                              className="pill red"
                              onClick={() => handleRetry(doc)}
                            >
                              &#8635; Retry
                            </button>
                            <button
                              className="pill"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDelete(doc);
                              }}
                            >
                              Delete
                            </button>
                          </>
                        )}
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
                    Processing document content. You can keep using the app.
                  </div>
                )}

                {doc.status === 'COMPLETED' && (
                  <div className="d-foot f-ok">
                    <span className="ic">&#10003;</span>
                    Ready. Click to ask questions.
                  </div>
                )}

                {doc.status === 'FAILED' && (() => {
                  const fullError = doc.errorMessage || 'Processing stopped. Replace the file or retry.';
                  const isLong = fullError.length > 85;
                  const isExpanded = Boolean(expandedErrorDocIds[doc.id]);
                  const displayText = isLong && !isExpanded ? `${fullError.slice(0, 85)}...` : fullError;

                  return (
                    <div className="d-foot f-err" style={{ alignItems: 'flex-start' }}>
                      <span className="ic" style={{ marginTop: '2px' }}>!</span>
                      <div style={{ flex: 1, minWidth: 0, wordBreak: 'break-word', lineHeight: '1.4' }}>
                        <span>{displayText}</span>
                        {isLong && (
                          <button
                            type="button"
                            className="link"
                            aria-expanded={isExpanded}
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedErrorDocIds((prev) => ({
                                ...prev,
                                [doc.id]: !prev[doc.id],
                              }));
                            }}
                            style={{
                              marginLeft: '6px',
                              color: '#000000',
                              fontWeight: 600,
                              textDecoration: 'underline',
                              cursor: 'pointer',
                              background: 'none',
                              border: 'none',
                              padding: 0,
                              font: 'inherit',
                            }}
                          >
                            {isExpanded ? 'Show less' : 'Read more'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>
            );
          })
        )}
      </div>

      {/* Pagination */}
      {totalCount > PAGE_SIZE && (
        <div className="pager">
          <span id="count">
            Showing {totalCount ? startIndex + 1 : 0}–{Math.min(startIndex + PAGE_SIZE, totalCount)} of {totalCount}
          </span>
          <div id="pages">
            <button
              disabled={page === 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Previous page"
            >
              &lsaquo;
            </button>

            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
              <button
                key={p}
                className={p === page ? 'on' : ''}
                onClick={() => setPage(p)}
              >
                {p}
              </button>
            ))}

            <button
              disabled={page === totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Next page"
            >
              &rsaquo;
            </button>
          </div>
        </div>
      )}

      {/* File Preview Modal */}
      {previewDoc && (
        <FilePreviewModal
          isOpen={Boolean(previewDoc)}
          onClose={() => setPreviewDoc(null)}
          filename={previewDoc.filename}
          mimeType={previewDoc.mimeType}
          fileUrl={previewDoc.url}
        />
      )}
    </section>
  );
};

export default DocumentsPage;
