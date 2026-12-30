import { useState, useEffect, useContext, useMemo, useRef } from 'react';
import { SocketContext } from '../context/SocketContext';
import { AuthContext } from '../context/AuthContext';
import API from '../services/api';
import { Code2, Play, RefreshCw, X, Sparkles, Terminal, Copy, Check, Clock, RotateCcw, Pin, MessageSquareText, Bot } from 'lucide-react';

export default function CodePlaygroundModal({ activeChat, isOpen, onClose }) {
  const { user } = useContext(AuthContext);
  const { socket } = useContext(SocketContext);

  const [language, setLanguage] = useState('javascript');
  const [code, setCode] = useState('');
  const [stdin, setStdin] = useState('');
  const [output, setOutput] = useState('');
  const [copied, setCopied] = useState(false);
  const [outputCopied, setOutputCopied] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [executionMeta, setExecutionMeta] = useState(null);
  const [previewKey, setPreviewKey] = useState(0);

  // Live Peer Review Mode state
  const [pinnedLine, setPinnedLine] = useState(null);
  const [pinAuthor, setPinAuthor] = useState('');
  const [pinNote, setPinNote] = useState('');
  const [pinNoteDraft, setPinNoteDraft] = useState('');
  const [rightTab, setRightTab] = useState('output'); // 'output' | 'review'
  const [explanation, setExplanation] = useState('');
  const [explanationAuthor, setExplanationAuthor] = useState('');
  const [isExplaining, setIsExplaining] = useState(false);

  const editorRef = useRef(null);
  const gutterRef = useRef(null);

  const codeLines = useMemo(() => (code ? code.split('\n') : ['']), [code]);

  // Starter code templates for 8 languages
  const codeTemplates = useMemo(() => ({
    javascript: `// Peervo Live Code Playground — JavaScript (Node.js)
function calculateFibonacci(n) {
  if (n <= 1) return n;
  return calculateFibonacci(n - 1) + calculateFibonacci(n - 2);
}

console.log("Fibonacci(8):", calculateFibonacci(8));
`,
    typescript: `// Peervo Live Code Playground — TypeScript
interface Student {
  name: string;
  skills: string[];
}

const student: Student = {
  name: "Alex Morgan",
  skills: ["React", "Node.js", "TypeScript"]
};

console.log(\`Student \${student.name} possesses \${student.skills.length} core skills.\`);
`,
    html: `<!-- Peervo Live Code Playground — HTML / CSS -->
<!DOCTYPE html>
<html>
<head>
  <style>
    body { font-family: sans-serif; background: #0f172a; color: white; padding: 20px; }
    .card { background: #1e293b; padding: 20px; border-radius: 12px; border: 1px solid #334155; }
    h2 { color: #818cf8; margin-top: 0; }
  </style>
</head>
<body>
  <div class="card">
    <h2>🚀 Welcome to Peervo Playground</h2>
    <p>Edit HTML and see instant live rendering!</p>
  </div>
</body>
</html>
`,
    python: `# Peervo Live Code Playground — Python 3
def solve_two_sum(nums, target):
    seen = {}
    for i, num in enumerate(nums):
        diff = target - num
        if diff in seen:
            return [seen[diff], i]
        seen[num] = i
    return []

print("Two Sum Result:", solve_two_sum([2, 7, 11, 15], 9))
`,
    cpp: `// Peervo Live Code Playground — C++ (GCC)
#include <iostream>
#include <vector>

int main() {
    std::cout << "🚀 Peervo C++ Execution Engine" << std::endl;
    std::vector<int> numbers = {10, 20, 30, 40, 50};
    int sum = 0;
    for(int n : numbers) sum += n;
    std::cout << "Sum of array elements: " << sum << std::endl;
    return 0;
}
`,
    java: `// Peervo Live Code Playground — Java
public class Main {
    public static void main(String[] args) {
        System.out.println("☕ Peervo Java Execution Engine");
        String studentName = "Sarah Chen";
        System.out.println("Processing student portfolio for: " + studentName);
    }
}
`,
    sql: `-- Peervo Live Code Playground — SQL (SQLite)
CREATE TABLE Students (id INT PRIMARY KEY, name TEXT, gpa REAL);
INSERT INTO Students VALUES (1, 'Alex Morgan', 3.9), (2, 'Sarah Chen', 4.0);
SELECT * FROM Students WHERE gpa >= 3.8;
`,
    php: `<?php
// Peervo Live Code Playground — PHP
$student = "Jordan Smith";
$skills = array("PHP", "Laravel", "MySQL");
echo "Student: " . $student . "\n";
echo "Primary Tech: " . implode(", ", $skills);
?>
`,
  }), []);

  useEffect(() => {
    setCode((current) => current || codeTemplates[language] || '');
  }, [language, codeTemplates]);

  useEffect(() => {
    if (!socket || !activeChat) return;

    const handleCodeSync = (data) => {
      if (data.chatId?.toString() === activeChat._id?.toString() &&
          data.senderId?.toString() !== user?._id?.toString()) {
        setCode(data.code);
        if (data.language) setLanguage(data.language);
      }
    };

    const handleCodeRunSync = (data) => {
      if (data.chatId?.toString() === activeChat._id?.toString() &&
          data.senderId?.toString() !== user?._id?.toString()) {
        setOutput(data.output);
        setCode(data.code);
        if (data.language) setLanguage(data.language);
      }
    };

    const handleCodePinSync = (data) => {
      if (data.chatId?.toString() === activeChat._id?.toString() &&
          data.senderId?.toString() !== user?._id?.toString()) {
        setPinnedLine(data.line || null);
        setPinNote(data.note || '');
        setPinNoteDraft(data.note || '');
        setPinAuthor(data.line ? (data.senderName || 'Peer') : '');
      }
    };

    const handleCodeExplainSync = (data) => {
      if (data.chatId?.toString() === activeChat._id?.toString() &&
          data.senderId?.toString() !== user?._id?.toString()) {
        setExplanation(data.explanation || '');
        setExplanationAuthor(data.senderName || 'Peer');
        if (data.pinnedLine) setPinnedLine(data.pinnedLine);
        setRightTab('review');
      }
    };

    socket.on('code_sync', handleCodeSync);
    socket.on('code_run_sync', handleCodeRunSync);
    socket.on('code_pin_sync', handleCodePinSync);
    socket.on('code_explain_sync', handleCodeExplainSync);

    return () => {
      socket.off('code_sync', handleCodeSync);
      socket.off('code_run_sync', handleCodeRunSync);
      socket.off('code_pin_sync', handleCodePinSync);
      socket.off('code_explain_sync', handleCodeExplainSync);
    };
  }, [socket, activeChat, user]);

  const handleLanguageSelect = (lang) => {
    setLanguage(lang);
    const newTemplate = codeTemplates[lang] || '';
    setCode(newTemplate);
    setOutput('');
    setExecutionMeta(null);
    setPreviewKey((key) => key + 1);

    if (socket && activeChat) {
      socket.emit('code_change', {
        chatId: activeChat._id,
        code: newTemplate,
        language: lang,
        senderId: user._id,
      });
    }
  };

  const handleCodeChange = (newCode) => {
    setCode(newCode);
    if (socket && activeChat) {
      socket.emit('code_change', {
        chatId: activeChat._id,
        code: newCode,
        language,
        senderId: user._id,
      });
    }
  };

  const handleRunCode = async () => {
    if (!code.trim()) {
      setOutput('Execution Error: Add code before running.');
      setExecutionMeta({ status: 'error', elapsedMs: 0 });
      return;
    }

    setIsRunning(true);
    setExecutionMeta(null);
    const startedAt = performance.now();
    let consoleOutput = [];

    try {
      if (language === 'javascript') {
        const customConsole = {
          log: (...args) => consoleOutput.push(args.map(a => typeof a === 'object' ? JSON.stringify(a) : a).join(' ')),
          error: (...args) => consoleOutput.push(`Error: ${args.join(' ')}`),
          warn: (...args) => consoleOutput.push(`Warning: ${args.join(' ')}`),
        };

        const runFn = new Function('console', code);
        runFn(customConsole);
        const resText = consoleOutput.length > 0 ? consoleOutput.join('\n') : 'Code executed cleanly with no output.';
        setOutput(resText);
        setExecutionMeta({ status: 'success', elapsedMs: Math.round(performance.now() - startedAt) });

        if (socket && activeChat) {
          socket.emit('code_run', {
            chatId: activeChat._id,
            output: resText,
            code,
            language,
            senderId: user._id,
          });
        }
      } else if (language === 'html') {
        setOutput('Rendered HTML/CSS Preview below.');
        setExecutionMeta({ status: 'success', elapsedMs: 0 });
        setPreviewKey((key) => key + 1);
      } else {
        setOutput('Running on compiler...');
        const res = await API.post('/chat/execute-code', {
          language,
          code,
          stdin,
        });
        const resText = res.data?.output || 'No output.';
        setOutput(resText);
        setExecutionMeta({
          status: res.data?.isError ? 'error' : 'success',
          elapsedMs: res.data?.executionTimeMs ?? Math.round(performance.now() - startedAt),
          memoryKb: res.data?.memoryKb,
        });

        if (socket && activeChat) {
          socket.emit('code_run', {
            chatId: activeChat._id,
            output: resText,
            code,
            language,
            senderId: user._id,
          });
        }
      }
    } catch (err) {
      setExecutionMeta({ status: 'error', elapsedMs: Math.round(performance.now() - startedAt) });
      const status = err.response?.status;
      if (status === 404) {
        setOutput('Execution Error (404): Backend compiler endpoint is not deployed yet on Render. Click "Manual Deploy -> Deploy latest commit" on Render.');
      } else if (status === 401) {
        setOutput('Execution Error (401): Please sign in again to run code.');
      } else {
        setOutput(`Execution Error: ${err.response?.data?.message || err.message}`);
      }
    } finally {
      setIsRunning(false);
    }
  };

  const copyCode = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const copyOutput = () => {
    if (!output) return;
    navigator.clipboard.writeText(output);
    setOutputCopied(true);
    setTimeout(() => setOutputCopied(false), 2000);
  };

  const resetCode = () => {
    const template = codeTemplates[language] || '';
    setCode(template);
    setOutput('');
    setExecutionMeta(null);
    setPinnedLine(null);
    setPinNote('');
    setPinNoteDraft('');
    setPinAuthor('');
    setExplanation('');
    setExplanationAuthor('');
    setPreviewKey((key) => key + 1);
    if (socket && activeChat) {
      socket.emit('code_change', {
        chatId: activeChat._id,
        code: template,
        language,
        senderId: user._id,
      });
      socket.emit('code_pin', { chatId: activeChat._id, line: null, note: '' });
    }
  };

  const emitPinUpdate = (nextLine, nextNote) => {
    if (socket && activeChat) {
      socket.emit('code_pin', {
        chatId: activeChat._id,
        line: nextLine,
        note: nextNote,
      });
    }
  };

  const handleTogglePinLine = (lineNumber) => {
    const isUnpinning = pinnedLine === lineNumber;
    const nextLine = isUnpinning ? null : lineNumber;
    const nextNote = isUnpinning ? '' : pinNote;
    setPinnedLine(nextLine);
    setPinAuthor(nextLine ? 'You' : '');
    if (isUnpinning) {
      setPinNote('');
      setPinNoteDraft('');
    }
    emitPinUpdate(nextLine, nextNote);
  };

  const handleSavePinNote = (e) => {
    e.preventDefault();
    if (!pinnedLine) return;
    const cleanNote = pinNoteDraft.trim();
    setPinNote(cleanNote);
    setPinAuthor('You');
    emitPinUpdate(pinnedLine, cleanNote);
  };

  const handleExplainCode = async () => {
    if (!code.trim()) {
      setExplanation('Add some code first so Peervo AI can explain it.');
      setRightTab('review');
      return;
    }

    setIsExplaining(true);
    setRightTab('review');
    try {
      const res = await API.post('/chat/explain-code', {
        language,
        code,
        output,
        pinnedLine,
        question: pinNote || '',
      });
      const text = res.data?.explanation || 'No explanation generated.';
      setExplanation(text);
      setExplanationAuthor('You');

      if (socket && activeChat) {
        socket.emit('code_explain', {
          chatId: activeChat._id,
          explanation: text,
          pinnedLine,
        });
      }
    } catch (err) {
      setExplanation(`Explanation Error: ${err.response?.data?.message || err.message}`);
    } finally {
      setIsExplaining(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-start sm:items-center justify-center overflow-y-auto p-2 sm:p-4">
      <div className="bg-surface border border-line w-full max-w-5xl max-h-[calc(100dvh-1rem)] rounded-2xl sm:rounded-3xl p-3 sm:p-6 shadow-2xl relative flex flex-col justify-between h-[calc(100dvh-1rem)] sm:h-[85vh] overflow-y-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-600/20 text-primary-strong flex items-center justify-center font-bold">
              <Code2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-ink text-base flex items-center gap-2">
                Multi-Language Live Playground
                <Sparkles className="w-4 h-4 text-primary-strong" />
              </h3>
              <p className="text-xs text-muted">
                8 Languages Supported • Real-Time Socket Sync & Execution
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={language}
              onChange={(e) => handleLanguageSelect(e.target.value)}
              className="bg-panel border border-line text-primary-strong text-xs px-3 py-1.5 rounded-xl font-bold focus:outline-none"
            >
              <option value="javascript">JavaScript (Node.js)</option>
              <option value="typescript">TypeScript</option>
              <option value="html">HTML / CSS (Live Preview)</option>
              <option value="python">Python 3</option>
              <option value="cpp">C++ (GCC)</option>
              <option value="java">Java (OpenJDK)</option>
              <option value="sql">SQL (SQLite)</option>
              <option value="php">PHP 8</option>
            </select>

            <button
              onClick={copyCode}
              className="p-2 bg-panel hover:bg-line text-ink rounded-xl transition"
              title="Copy Code"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            </button>

            <button
              onClick={resetCode}
              className="p-2 bg-panel hover:bg-line text-ink rounded-xl transition"
              title="Reset to starter code"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button onClick={onClose} className="p-2 text-muted hover:text-ink rounded-xl hover:bg-panel">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Playground Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 grid-rows-[repeat(2,minmax(0,1fr))] md:grid-rows-1 gap-3 sm:gap-4 flex-1 min-h-0 my-3 sm:my-4 overflow-hidden">
          {/* Code Editor */}
          <div className="flex min-h-0 flex-col bg-canvas border border-line rounded-2xl overflow-hidden shadow-inner">
            <div className="bg-surface/80 px-4 py-2 border-b border-line flex items-center justify-between text-xs text-muted font-mono">
              <span>main.{language === 'javascript' ? 'js' : language === 'typescript' ? 'ts' : language === 'html' ? 'html' : language === 'python' ? 'py' : language === 'cpp' ? 'cpp' : language === 'java' ? 'java' : language === 'sql' ? 'sql' : 'php'}</span>
              <span className="text-[10px] text-primary-strong">
                {pinnedLine ? `📌 Line ${pinnedLine} pinned` : 'Click line # to pin for review'}
              </span>
            </div>

            {pinnedLine && (
              <form onSubmit={handleSavePinNote} className="flex items-center gap-2 border-b border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs">
                <Pin className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                <span className="font-bold text-ink shrink-0">
                  Line {pinnedLine}{pinAuthor ? ` (${pinAuthor})` : ''}:
                </span>
                <input
                  type="text"
                  maxLength={240}
                  value={pinNoteDraft}
                  onChange={(e) => setPinNoteDraft(e.target.value)}
                  placeholder="Add a review note or question..."
                  className="min-w-0 flex-1 bg-canvas/80 border border-line rounded-lg px-2 py-1 text-xs text-ink focus:outline-none focus:border-primary"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-400 transition"
                >
                  Pin Note
                </button>
                <button
                  type="button"
                  onClick={() => handleTogglePinLine(pinnedLine)}
                  className="rounded-lg px-1.5 py-1 text-[11px] font-semibold text-muted hover:text-ink"
                  title="Unpin line"
                >
                  Clear
                </button>
              </form>
            )}

            <div className="relative flex flex-1 min-h-0 overflow-hidden">
              <div
                ref={gutterRef}
                aria-label="Code line numbers"
                className="w-11 shrink-0 select-none overflow-hidden border-r border-line bg-surface/50 py-4 text-right font-mono text-xs sm:text-sm leading-relaxed text-muted"
              >
                {codeLines.map((_, idx) => {
                  const lineNumber = idx + 1;
                  const isPinned = pinnedLine === lineNumber;
                  return (
                    <button
                      key={lineNumber}
                      type="button"
                      onClick={() => handleTogglePinLine(lineNumber)}
                      title={isPinned ? `Unpin line ${lineNumber}` : `Pin line ${lineNumber} for peer review`}
                      className={`block w-full px-2 transition ${
                        isPinned
                          ? 'bg-amber-500/20 font-extrabold text-amber-500'
                          : 'hover:bg-panel hover:text-ink'
                      }`}
                    >
                      {isPinned ? `📌${lineNumber}` : lineNumber}
                    </button>
                  );
                })}
              </div>

              <textarea
                ref={editorRef}
                value={code}
                onChange={(e) => handleCodeChange(e.target.value)}
                onScroll={(e) => {
                  if (gutterRef.current) gutterRef.current.scrollTop = e.currentTarget.scrollTop;
                }}
                onKeyDown={(event) => {
                  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                    event.preventDefault();
                    handleRunCode();
                  }
                }}
                maxLength={50000}
                placeholder="Write your code here..."
                spellCheck="false"
                className="flex-1 p-4 bg-transparent text-primary-strong font-mono text-xs sm:text-sm focus:outline-none resize-none leading-relaxed overflow-auto"
              ></textarea>
            </div>
          </div>

          {/* Terminal / Preview / AI Peer Review Output */}
          <div className="flex min-h-0 flex-col bg-canvas border border-line rounded-2xl overflow-hidden shadow-inner">
            <div className="bg-surface/80 px-3 py-2 border-b border-line flex items-center justify-between text-xs text-muted font-mono">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setRightTab('output')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                    rightTab === 'output' ? 'bg-panel text-ink' : 'text-muted hover:text-ink'
                  }`}
                >
                  <Terminal className="w-3.5 h-3.5 text-primary-strong" /> Output
                </button>
                <button
                  type="button"
                  onClick={() => setRightTab('review')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                    rightTab === 'review' ? 'bg-panel text-ink' : 'text-muted hover:text-ink'
                  }`}
                >
                  <Bot className="w-3.5 h-3.5 text-amber-500" /> Peer Review &amp; AI
                </button>
              </div>
              {rightTab === 'output' && (
                <div className="flex items-center gap-2">
                  <button onClick={copyOutput} disabled={!output} className="inline-flex items-center gap-1 hover:text-ink disabled:opacity-40">
                    {outputCopied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                    {outputCopied ? 'Copied' : 'Copy'}
                  </button>
                  <button onClick={() => { setOutput(''); setExecutionMeta(null); }} className="hover:text-ink">
                    Clear
                  </button>
                </div>
              )}
            </div>

            {rightTab === 'review' ? (
              <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs sm:text-sm">
                {pinnedLine && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-amber-500">
                      <MessageSquareText className="h-3.5 w-3.5" />
                      Pinned Line {pinnedLine}{pinAuthor ? ` • by ${pinAuthor}` : ''}
                    </div>
                    <p className="mt-1 font-mono text-ink/90 truncate">
                      {codeLines[pinnedLine - 1] || '(blank line)'}
                    </p>
                    {pinNote && <p className="mt-1 text-muted">Note: “{pinNote}”</p>}
                  </div>
                )}

                {isExplaining ? (
                  <div className="flex items-center gap-2 text-muted font-mono py-4">
                    <RefreshCw className="h-4 w-4 animate-spin text-primary-strong" />
                    Analyzing code and generating peer explanation...
                  </div>
                ) : explanation ? (
                  <div className="space-y-2">
                    {explanationAuthor && (
                      <p className="text-[11px] font-semibold text-muted">
                        Requested by {explanationAuthor} • Synced live with room
                      </p>
                    )}
                    <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm leading-relaxed text-ink">
                      {explanation}
                    </pre>
                  </div>
                ) : (
                  <div className="text-muted leading-relaxed space-y-2 py-2">
                    <p className="font-semibold text-ink">Code-to-Explanation Live Peer Review</p>
                    <p>1. Click any line number on the left to pin it for your peer.</p>
                    <p>2. Optionally add a quick review note on the pinned line.</p>
                    <p>3. Click <strong>Explain with AI</strong> below to get a guided explanation synced to everyone in the session.</p>
                  </div>
                )}
              </div>
            ) : language === 'html' ? (
              <iframe
                key={previewKey}
                srcDoc={code}
                title="Preview"
                sandbox="allow-scripts"
                className="w-full h-full bg-white rounded-b-2xl border-none"
              />
            ) : (
              <div className="flex-1 flex flex-col overflow-hidden">
                {['python', 'cpp', 'java', 'sql', 'php'].includes(language) && (
                  <div className="px-4 py-2 border-b border-line bg-surface/40">
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-muted mb-1">
                      Program Input (stdin) — optional
                    </label>
                    <textarea
                      rows={2}
                      maxLength={10000}
                      value={stdin}
                      onChange={(e) => setStdin(e.target.value)}
                      placeholder="Enter inputs separated by spaces or new lines (e.g. 5 10)"
                      className="w-full bg-canvas border border-line rounded-lg px-2.5 py-1.5 text-xs font-mono text-ink focus:outline-none focus:border-indigo-500 resize-none"
                    />
                  </div>
                )}
                <pre className="flex-1 p-4 text-emerald-400 font-mono text-xs sm:text-sm overflow-y-auto whitespace-pre-wrap leading-relaxed">
                  {output || '// Click Run Code to execute and view output...'}
                </pre>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between pt-3 border-t border-line">
          <div className="hidden items-center gap-3 text-xs text-muted sm:flex">
            <span>{executionMeta ? (
              <span className={`inline-flex items-center gap-1 font-semibold ${executionMeta.status === 'error' ? 'text-rose-500' : 'text-emerald-500'}`}>
                <Clock className="h-3.5 w-3.5" />
                {executionMeta.status === 'error' ? 'Failed' : 'Success'} · {executionMeta.elapsedMs} ms
                {executionMeta.memoryKb ? ` · ${executionMeta.memoryKb} KB` : ''}
              </span>
            ) : 'Edits are broadcast live to all members.'}</span>
            <span className="rounded border border-line bg-panel px-2 py-1 font-mono text-[10px]">Ctrl + Enter</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExplainCode}
              disabled={isExplaining}
              className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl shadow-lg transition disabled:opacity-60"
            >
              {isExplaining ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>
                {isExplaining
                  ? 'Explaining...'
                  : executionMeta?.status === 'error'
                  ? 'Explain Error'
                  : pinnedLine
                  ? `Explain Line ${pinnedLine}`
                  : 'Explain with AI'}
              </span>
            </button>

            <button
              onClick={handleRunCode}
              disabled={isRunning}
              className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs rounded-xl shadow-lg transition"
            >
              {isRunning ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-white" />}
              <span>Run Code</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
