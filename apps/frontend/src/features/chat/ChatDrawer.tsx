import React, { useState, useEffect, useRef } from 'react';
import { DocumentItem, ChatMessage, ChatStreamStep } from '@workspace/shared-types';
import { apiStream } from '../../services/api';
import { marked } from 'marked';
import DOMPurify from 'dompurify';

marked.setOptions({
  gfm: true,
  breaks: true,
});

function formatMarkdown(content: string): string {
  if (!content) return '';
  const rawHtml = marked.parse(content, { async: false }) as string;
  return DOMPurify.sanitize(rawHtml, {
    ALLOWED_TAGS: [
      'p', 'br', 'b', 'i', 'strong', 'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'ul', 'ol', 'li', 'code', 'pre', 'blockquote', 'hr',
      'table', 'thead', 'tbody', 'tr', 'th', 'td', 'span', 'a'
    ],
    ALLOWED_ATTR: ['href', 'title', 'target', 'rel', 'class'],
  });
}

export interface ChatDrawerProps {
  document: DocumentItem | null;
  isOpen: boolean;
  onClose: () => void;
}

const CHAT_MIN = 400;
const CHAT_SPACE = 80;

function getStepLabel(step?: ChatStreamStep): string {
  switch (step) {
    case 'searching':
      return 'Searching document context...';
    case 'generating':
      return 'Drafting grounded response...';
    case 'evaluating':
      return 'Fact-checking & evaluating...';
    case 'correcting':
      return 'Refining & optimizing response...';
    case 'finalizing':
      return 'Finalizing response & citations...';
    default:
      return 'Processing...';
  }
}

function renderStepIcon(step?: ChatStreamStep) {
  switch (step) {
    case 'searching':
      return (
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="status-svg-pulse">
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
      );
    case 'generating':
      return (
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="status-svg-spin">
          <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
        </svg>
      );
    case 'evaluating':
      return (
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="status-svg-pulse">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      );
    case 'correcting':
      return (
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="status-svg-spin">
          <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
          <path d="M3 3v5h5" />
          <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
          <path d="M16 16h5v5" />
        </svg>
      );
    case 'finalizing':
      return (
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="status-svg-pulse">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
        </svg>
      );
    default:
      return <span className="status-spinner" />;
  }
}

export const ChatDrawer: React.FC<ChatDrawerProps> = ({
  document: doc,
  isOpen,
  onClose,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const msgsContainerRef = useRef<HTMLDivElement>(null);
  const resizerRef = useRef<HTMLDivElement>(null);

  // Read saved chat width or default 400
  useEffect(() => {
    try {
      const saved = localStorage.getItem('chatW');
      if (saved) {
        const w = parseInt(saved, 10);
        if (w >= CHAT_MIN) {
          window.document.documentElement.style.setProperty('--chat-w', `${w}px`);
        }
      }
    } catch {
      // Ignore
    }
  }, []);

  // Initialize chat when opened with a document
  useEffect(() => {
    if (isOpen && doc) {
      setMessages([
        {
          id: 'welcome',
          sender: 'assistant',
          text: `Ask me anything about "${doc.filename}". Answers are strictly grounded in this document with real-time fact-checking.`,
          timestamp: new Date().toISOString(),
        },
      ]);
      setQuestion('');
    }
  }, [isOpen, doc]);

  // Scroll to bottom on new message or streaming tokens
  useEffect(() => {
    if (msgsContainerRef.current) {
      msgsContainerRef.current.scrollTop = msgsContainerRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  // Resizer logic
  const chatMax = () => Math.max(CHAT_MIN, window.innerWidth - CHAT_SPACE);

  const setChatWidth = (w: number, save = true) => {
    const clamped = Math.round(Math.min(chatMax(), Math.max(CHAT_MIN, w)));
    window.document.documentElement.style.setProperty('--chat-w', `${clamped}px`);
    if (save) {
      try {
        localStorage.setItem('chatW', String(clamped));
      } catch {
        // Ignore
      }
    }
    return clamped;
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    const resizer = resizerRef.current;
    if (!resizer) return;

    resizer.classList.add('drag');
    window.document.body.style.userSelect = 'none';

    const handlePointerMove = (ev: PointerEvent) => {
      setChatWidth(window.innerWidth - ev.clientX, false);
    };

    const handlePointerUp = (ev: PointerEvent) => {
      resizer.classList.remove('drag');
      window.document.body.style.userSelect = '';
      setChatWidth(window.innerWidth - ev.clientX, true);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    const currentW = parseInt(
      getComputedStyle(window.document.documentElement).getPropertyValue('--chat-w') || '400',
      10
    );
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setChatWidth(currentW + 40);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setChatWidth(currentW - 40);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setChatWidth(CHAT_MIN);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (!q || !doc || isLoading) return;

    const userMsg: ChatMessage = {
      id: `msg_${Date.now()}`,
      sender: 'user',
      text: q,
      timestamp: new Date().toISOString(),
    };

    const botMsgId = `bot_${Date.now()}`;
    const initialBotMsg: ChatMessage = {
      id: botMsgId,
      sender: 'assistant',
      text: '',
      status: 'Searching document context with pgvector embeddings...',
      step: 'searching',
      isStreaming: true,
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg, initialBotMsg]);
    setQuestion('');
    setIsLoading(true);

    try {
      // Consume SSE streaming real-time interaction
      for await (const streamEv of apiStream(`/documents/${doc.id}/chat`, {
        method: 'POST',
        body: JSON.stringify({ question: q }),
      })) {
        const { event, data } = streamEv;

        if (event === 'status') {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === botMsgId
                ? {
                    ...m,
                    step: data.step,
                    status: data.message,
                  }
                : m
            )
          );
        } else if (event === 'token') {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === botMsgId
                ? {
                    ...m,
                    step: 'generating',
                    text: m.text + (data.token || ''),
                  }
                : m
            )
          );
        } else if (event === 'reset_draft') {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === botMsgId
                ? {
                    ...m,
                    step: 'correcting',
                    text: '',
                    status: 'Refining and optimizing response...',
                  }
                : m
            )
          );
        } else if (event === 'complete') {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === botMsgId
                ? {
                    ...m,
                    text: data.answer || m.text,
                    sourceCitation: data.sourceCitation || `Source: ${doc.filename}`,
                    evaluationScore: data.evaluationScore,
                    iterations: data.iterations,
                    isStreaming: false,
                    step: undefined,
                    status: undefined,
                  }
                : m
            )
          );
        } else if (event === 'error') {
          throw new Error(data.message || 'Stream error');
        }
      }
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to query document';
      setMessages((prev) =>
        prev.map((m) =>
          m.id === botMsgId
            ? {
                ...m,
                text: `Error: ${errorMsg}`,
                isStreaming: false,
                step: undefined,
                status: undefined,
              }
            : m
        )
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <div
        className={`scrim ${isOpen ? 'open' : ''}`}
        id="scrim"
        onClick={onClose}
      />
      <aside
        className={`drawer ${isOpen ? 'open' : ''}`}
        id="drawer"
        aria-hidden={!isOpen}
        aria-label="Document chat"
      >
        {/* Resizer Handle */}
        <div
          ref={resizerRef}
          className="resizer"
          id="resizer"
          role="separator"
          aria-orientation="vertical"
          tabIndex={0}
          title="Drag to resize. Double-click to reset."
          onPointerDown={handlePointerDown}
          onDoubleClick={() => setChatWidth(CHAT_MIN)}
          onKeyDown={handleKeyDown}
        />

        {/* Header */}
        <div className="d-head">
          <div>
            <b id="dTitle">{doc?.filename || 'Document'}</b>
            <small>Answers come from this document only</small>
          </div>
          <button
            className="close"
            id="closeChat"
            onClick={onClose}
            aria-label="Close chat"
          >
            &times;
          </button>
        </div>

        {/* Ambient Bot SVG Watermark in Chat Background */}
        <div className="chat-watermark" aria-hidden="true">
          <svg
            viewBox="0 0 200 200"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {/* Top Antenna */}
            <line x1="100" y1="18" x2="100" y2="40" />
            <circle cx="100" cy="14" r="5" fill="currentColor" />
            <path d="M86 28c9-5 19-5 28 0" strokeWidth="2" strokeDasharray="2 3" />

            {/* Robot Head Frame */}
            <rect x="42" y="40" width="116" height="94" rx="26" fill="currentColor" fillOpacity="0.04" />

            {/* Side Ear Antennas / Audio Nodes */}
            <rect x="28" y="70" width="14" height="34" rx="7" fill="currentColor" fillOpacity="0.1" />
            <rect x="158" y="70" width="14" height="34" rx="7" fill="currentColor" fillOpacity="0.1" />
            <line x1="35" y1="80" x2="35" y2="94" strokeWidth="2" />
            <line x1="165" y1="80" x2="165" y2="94" strokeWidth="2" />

            {/* Face Screen / Visor Plate */}
            <rect x="58" y="56" width="84" height="52" rx="16" fill="currentColor" fillOpacity="0.08" />

            {/* Eyes */}
            <rect x="70" y="70" width="18" height="22" rx="6" fill="currentColor" />
            <rect x="112" y="70" width="18" height="22" rx="6" fill="currentColor" />
            <circle cx="75" cy="76" r="2.5" fill="#fff" />
            <circle cx="117" cy="76" r="2.5" fill="#fff" />

            {/* Digital Smile */}
            <path d="M86 98q14 8 28 0" strokeWidth="2.5" />

            {/* Neck Joint */}
            <rect x="84" y="134" width="32" height="10" rx="3" fill="currentColor" fillOpacity="0.08" />

            {/* Document Base / Body */}
            <path d="M52 176c0-18 18-28 48-28s48 10 48 28v8H52v-8z" fill="currentColor" fillOpacity="0.04" />
            <rect x="88" y="156" width="24" height="18" rx="4" fill="currentColor" fillOpacity="0.1" />
            <line x1="94" y1="162" x2="106" y2="162" strokeWidth="2" />
            <line x1="94" y1="168" x2="102" y2="168" strokeWidth="2" />
          </svg>
        </div>

        {/* Message Stream */}
        <div className="msgs" id="msgs" ref={msgsContainerRef}>
          {messages.map((m) => (
            <div key={m.id} className={`m ${m.sender === 'user' ? 'me' : 'bot'}`}>
              {/* Active SSE plain text status with animated icon */}
              {m.step && m.isStreaming && (
                <div className="status-live">
                  <span className="status-icon-wrap" aria-hidden="true">
                    {renderStepIcon(m.step)}
                  </span>
                  <span className="status-live-text">{m.status || getStepLabel(m.step)}</span>
                </div>
              )}

              {/* Message text with rich markdown formatting and streaming cursor */}
              {m.text ? (
                m.sender === 'assistant' ? (
                  <div className="m-content">
                    <div
                      className="markdown-body"
                      dangerouslySetInnerHTML={{ __html: formatMarkdown(m.text) }}
                    />
                    {m.isStreaming && m.step === 'generating' && <span className="cursor-blink" />}
                  </div>
                ) : (
                  <div style={{ whiteSpace: 'pre-wrap' }}>{m.text}</div>
                )
              ) : (
                m.isStreaming &&
                !m.step && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--muted)' }}>
                    <span style={{ width: '8px', height: '8px', background: 'var(--blue)', borderRadius: '50%', animation: 'spin 1s infinite' }} />
                    Thinking...
                  </span>
                )
              )}

              {/* Completed message footer with verified score badge and source citation */}
              {!m.isStreaming && (m.sourceCitation || m.evaluationScore) && (
                <div className="m-footer">
                  {m.sourceCitation && (
                    <span className="citation-pill">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                        <polyline points="14 2 14 8 20 8" />
                        <line x1="16" y1="13" x2="8" y2="13" />
                        <line x1="16" y1="17" x2="8" y2="17" />
                        <polyline points="10 9 9 9 8 9" />
                      </svg>
                      {m.sourceCitation}
                    </span>
                  )}
                  {m.evaluationScore !== undefined && (
                    <span className={`eval-badge ${m.evaluationScore >= 4 ? 'eval-pass' : 'eval-warn'}`}>
                      {m.evaluationScore >= 4 ? '✓ Grounded' : '⚠ Caution'} ({m.evaluationScore}/5)
                      {m.iterations && m.iterations > 1 ? ` · ${m.iterations} iterations` : ''}
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Composer Form */}
        <form className="composer" id="composer" onSubmit={handleSend}>
          <input
            id="q"
            placeholder="Ask about this document"
            autoComplete="off"
            aria-label="Your question"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
          <button className="btn" type="submit" disabled={isLoading || !question.trim()}>
            Send
          </button>
        </form>
      </aside>
    </>
  );
};

export default ChatDrawer;
