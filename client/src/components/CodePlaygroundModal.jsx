import { useState, useEffect, useContext, useMemo } from 'react';
import { SocketContext } from '../context/SocketContext';
import { AuthContext } from '../context/AuthContext';
import API from '../services/api';
import { Code2, Play, RefreshCw, X, Sparkles, Terminal, Copy, Check, Clock, RotateCcw } from 'lucide-react';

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

    socket.on('code_sync', handleCodeSync);
    socket.on('code_run_sync', handleCodeRunSync);

    return () => {
      socket.off('code_sync', handleCodeSync);
      socket.off('code_run_sync', handleCodeRunSync);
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
    setPreviewKey((key) => key + 1);
    if (socket && activeChat) {
      socket.emit('code_change', {
        chatId: activeChat._id,
        code: template,
        language,
        senderId: user._id,
      });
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
              <span className="text-[10px] text-primary-strong">● Socket Sync Active</span>
            </div>

            <textarea
              value={code}
              onChange={(e) => handleCodeChange(e.target.value)}
              onKeyDown={(event) => {
                if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                  event.preventDefault();
                  handleRunCode();
                }
              }}
              maxLength={50000}
              placeholder="Write your code here..."
              spellCheck="false"
              className="flex-1 p-4 bg-transparent text-primary-strong font-mono text-xs sm:text-sm focus:outline-none resize-none leading-relaxed"
            ></textarea>
          </div>

          {/* Terminal / Preview Output */}
          <div className="flex min-h-0 flex-col bg-canvas border border-line rounded-2xl overflow-hidden shadow-inner">
            <div className="bg-surface/80 px-4 py-2 border-b border-line flex items-center justify-between text-xs text-muted font-mono">
              <span className="flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-primary-strong" /> Output Console
              </span>
              <div className="flex items-center gap-2">
                <button onClick={copyOutput} disabled={!output} className="inline-flex items-center gap-1 hover:text-ink disabled:opacity-40">
                  {outputCopied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                  {outputCopied ? 'Copied' : 'Copy'}
                </button>
                <button onClick={() => { setOutput(''); setExecutionMeta(null); }} className="hover:text-ink">
                  Clear
                </button>
              </div>
            </div>

            {language === 'html' ? (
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
  );
}
