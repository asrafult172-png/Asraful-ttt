import React, { useState, useRef, useEffect } from 'react';
import { Terminal as TerminalIcon, Cpu, Package, Send, AlertTriangle, Brain, Sparkles, Command, Shield, LayoutGrid, Activity, Terminal as TerminalLucide } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import Markdown from 'react-markdown';
import { Terminal } from 'xterm';
import { cn } from './lib/utils';
import 'xterm/css/xterm.css';

interface Message {
  role: 'user' | 'ai' | 'system';
  text: string;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<'terminal' | 'packages'>('terminal');
  const [aiChat, setAiChat] = useState<Message[]>([
    { role: 'system', text: 'FutureLab On-Device AI Connected via AICore. Operating 100% Offline.' }
  ]);
  const [userInput, setUserInput] = useState('');
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [lastTerminalError, setLastTerminalError] = useState(
    "RuntimeError: Local environment missing POSIX binary for target compilation."
  );
  
  const terminalRef = useRef<HTMLDivElement>(null);
  const xtermInstance = useRef<Terminal | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [aiChat]);

  // WebSocket Connection
  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/terminal`;
    const socket = new WebSocket(wsUrl);

    socket.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        if (payload.type === 'output' && xtermInstance.current) {
          xtermInstance.current.write(payload.data.replace(/\n/g, '\r\n'));
          
          if (payload.data.toLowerCase().includes('error') || payload.data.includes('traceback')) {
            setLastTerminalError(payload.data.slice(0, 100) + "...");
          }
        }
      } catch (err) {
        if (xtermInstance.current) xtermInstance.current.write(event.data);
      }
    };

    wsRef.current = socket;
    return () => socket.close();
  }, []);

  // Initialize Xterm
  useEffect(() => {
    if (!terminalRef.current || xtermInstance.current) return;

    const term = new Terminal({
      cursorBlink: true,
      theme: {
        background: '#0d1117',
        foreground: '#e6edf3',
        cursor: '#58a6ff',
        selectionBackground: 'rgba(56, 139, 253, 0.3)',
        black: '#0d1117',
        red: '#ff7b72',
        green: '#3fb950',
        yellow: '#d29922',
        blue: '#58a6ff',
        magenta: '#bc8cff',
        cyan: '#39c5cf',
        white: '#e6edf3',
      },
      fontSize: 13,
      fontFamily: 'JetBrains Mono, monospace',
      rows: 24,
      convertEol: true,
    });

    term.open(terminalRef.current);
    xtermInstance.current = term;

    term.writeln('\x1b[1;36m[+] FutureLab Sec-Lab Sandbox Environment v4.0.2 Loaded.\x1b[0m');
    term.writeln('[*] Initializing local bash session with PTY virtualization...');
    term.writeln('[*] Kernel: Linux 64-bit // ARM64 Virtualized\r\n');

    term.onData((data) => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'command', data }));
      }
    });

    return () => {
      term.dispose();
      xtermInstance.current = null;
    };
  }, [activeTab]);

  const askGeminiAI = async (customMessage?: string) => {
    const textToSubmit = customMessage || userInput;
    if (!textToSubmit.trim()) return;

    const newChat: Message[] = [...aiChat, { role: 'user', text: textToSubmit }];
    setAiChat(newChat);
    setIsAiThinking(true);
    setUserInput('');

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: textToSubmit,
          history: aiChat.filter(m => m.role !== 'system').map(m => ({
            role: m.role === 'user' ? 'user' : 'model',
            parts: [{ text: m.text }]
          }))
        }),
      });

      const data = await response.json();
      if (data.error) throw new Error(data.error);
      setAiChat(prev => [...prev, { role: 'ai', text: data.text }]);
    } catch (error: any) {
      setAiChat(prev => [...prev, { role: 'ai', text: "**Error:** " + (error.message || "Failed to reach AICore.") }]);
    } finally {
      setIsAiThinking(false);
    }
  };

  return (
    <div className="flex h-screen w-screen bg-[#0a0b0d] text-[#e6edf3] font-sans overflow-hidden border border-[#2d333b]">
      
      {/* GLOBAL SYSTEM BAR: Left Navigation panel */}
      <div className="w-16 h-full bg-[#161b22] border-r border-[#2d333b] flex flex-col items-center py-6 justify-between shrink-0">
        <div className="flex flex-col gap-6">
          <div className="w-10 h-10 bg-[#388bfd]/10 border border-[#388bfd]/30 rounded-xl flex items-center justify-center text-[#58a6ff] font-black tracking-tighter text-sm">
            FL
          </div>
          <hr className="border-[#2d333b] w-8 mx-auto" />
          
          <button 
            onClick={() => setActiveTab('terminal')}
            className={cn(
              "w-10 h-10 rounded-xl flex items-center justify-center transition-all relative group",
              activeTab === 'terminal' ? 'bg-[#388bfd]/20 text-[#58a6ff] border border-[#388bfd]/30 shadow-[0_0_15px_rgba(56,139,253,0.15)]' : 'text-[#8b949e] hover:text-[#e6edf3]'
            )}
          >
            <TerminalLucide size={20} />
            {activeTab === 'terminal' && <motion.div layoutId="nav-glow" className="absolute -left-1 w-1 h-6 bg-[#58a6ff] rounded-full" />}
          </button>

          <button 
            onClick={() => setActiveTab('packages')}
            className={cn(
              "w-10 h-10 rounded-xl flex items-center justify-center transition-all relative group",
              activeTab === 'packages' ? 'bg-[#238636]/20 text-[#3fb950] border border-[#238636]/30 shadow-[0_0_15px_rgba(35,134,54,0.15)]' : 'text-[#8b949e] hover:text-[#e6edf3]'
            )}
          >
            <Package size={20} />
            {activeTab === 'packages' && <motion.div layoutId="nav-glow" className="absolute -left-1 w-1 h-6 bg-[#3fb950] rounded-full" />}
          </button>
        </div>

        <div className="flex flex-col gap-4">
          <div className="w-10 h-10 rounded-xl bg-[#0d1117] border border-[#2d333b] flex items-center justify-center group cursor-pointer hover:border-[#58a6ff]/50 transition-colors">
            <Activity size={18} className="text-[#8b949e] group-hover:text-[#58a6ff]" />
          </div>
          <div className="w-10 h-10 rounded-full bg-[#161b22] border border-[#2d333b] flex items-center justify-center">
            <Cpu size={18} className="text-[#3fb950] animate-pulse" />
          </div>
        </div>
      </div>

      {/* CORE WORKSPACE CONTROLLER */}
      <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#0a0b0d]">
        
        {/* TAB CONDITIONAL VIEW */}
        <div className="flex-1 min-h-0 flex flex-col p-4 overflow-hidden">
          
          <div className="flex items-center justify-between mb-4 shrink-0">
             <div className="flex items-center gap-3">
               <h1 className="text-xs font-mono font-bold tracking-[0.2em] text-[#e6edf3] uppercase">
                 {activeTab === 'terminal' ? 'Secure Node Architecture' : 'Package Repository'}
               </h1>
               <div className="h-1 w-1 rounded-full bg-[#2d333b]" />
               <span className="text-[10px] text-[#8b949e] font-mono uppercase tracking-widest">
                 {activeTab === 'terminal' ? 'v4.0.2-STABLE' : 'Central Distribution'}
               </span>
             </div>
             <div className="flex items-center gap-2">
               <div className="px-2 py-0.5 bg-[#238636]/10 border border-[#238636]/30 rounded text-[9px] text-[#3fb950] font-bold uppercase tracking-tighter">
                 Encryption Locked
               </div>
               <span className="text-[10px] text-[#484f58] font-mono">SSH-2.0-FutureLab</span>
             </div>
          </div>

          {activeTab === 'terminal' ? (
            <div className="flex-1 flex flex-col min-h-0 bg-[#0d1117] border border-[#2d333b] rounded-xl overflow-hidden shadow-2xl relative group">
              <div ref={terminalRef} className="flex-1 w-full h-full p-2 xterm-custom" />
              {/* Terminal Overlay for "Glass" feel */}
              <div className="absolute inset-0 pointer-events-none border border-white/5 rounded-xl" />
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto space-y-6 custom-scrollbar pr-2">
              <div className="grid grid-cols-2 gap-4">
                {[
                  { name: "python-core-v3", desc: "Local interpreter environment for automation modeling scripts.", installed: true, icon: <LayoutGrid className="w-4 h-4" /> },
                  { name: "network-toolkit", desc: "Maps core POSIX routing protocols securely inside local sandbox.", installed: false, icon: <Shield className="w-4 h-4" /> },
                  { name: "crypto-openssl", desc: "Standard cryptography validation layers and hashing engines.", installed: true, icon: <Command className="w-4 h-4" /> },
                  { name: "scapy-packet-lib", desc: "Data structures analyzer for inspecting diagnostics protocols.", installed: false, icon: <Activity className="w-4 h-4" /> }
                ].map((pkg, idx) => (
                  <motion.div 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.05 }}
                    key={idx} 
                    className="p-5 bg-[#161b22] border border-[#2d333b] rounded-xl flex items-center justify-between gap-6 hover:border-[#444c56] transition-all group"
                  >
                    <div className="flex gap-4">
                      <div className="w-10 h-10 rounded-lg bg-[#0d1117] border border-[#2d333b] flex items-center justify-center text-[#8b949e] group-hover:text-[#58a6ff] transition-colors">
                        {pkg.icon}
                      </div>
                      <div>
                        <h4 className="text-[13px] font-mono font-bold text-[#e6edf3] uppercase tracking-tight">{pkg.name}</h4>
                        <p className="text-[11px] text-[#8b949e] mt-1 leading-relaxed max-w-[200px]">{pkg.desc}</p>
                      </div>
                    </div>
                    <button 
                      onClick={() => {
                        if (!pkg.installed) {
                           askGeminiAI(`Request: Deploy ${pkg.name} repository inside the terminal.`);
                        }
                      }}
                      className={cn(
                        "text-[10px] px-4 py-2 rounded-lg font-bold uppercase tracking-tighter shrink-0 transition-all active:scale-95",
                        pkg.installed ? 'bg-[#238636]/10 text-[#3fb950] border border-[#238636]/30' : 'bg-[#1f6feb] text-white hover:bg-[#388bfd] shadow-lg shadow-blue-500/10'
                      )}
                    >
                      {pkg.installed ? 'Operational' : 'Deploy pkg'}
                    </button>
                  </motion.div>
                ))}
              </div>
            </div>
          )}

          {/* SYSTEM MONITOR LOG BAR */}
          <div className="mt-4 shrink-0 bg-[#161b22] border border-[#2d333b] p-4 rounded-xl flex items-center justify-between gap-6 shadow-lg">
            <div className="flex items-center gap-4 overflow-hidden flex-1">
              <div className="relative shrink-0">
                <AlertTriangle size={18} className="text-[#ff7b72]" />
                <div className="absolute inset-0 bg-[#ff7b72] blur-md opacity-20 animate-pulse" />
              </div>
              <div className="truncate text-[11px] font-mono text-[#8b949e]">
                <span className="text-[#ff7b72] font-bold uppercase mr-2 tracking-tighter">Event Stack:</span> 
                {lastTerminalError}
              </div>
            </div>
            <button 
              onClick={() => askGeminiAI(`I encountered this error in my terminal session: ${lastTerminalError}`)}
              className="px-4 py-2 bg-[#ff7b72]/10 text-[#ff7b72] border border-[#ff7b72]/30 text-[10px] font-bold rounded-lg hover:bg-[#ff7b72]/20 transition-all font-mono uppercase tracking-widest shrink-0 shadow-sm"
            >
              Analyze Stack Trace
            </button>
          </div>
        </div>

        {/* SIDEBAR AI INTERFACE */}
        <div className="w-[380px] h-full bg-[#010409] border-l border-[#2d333b] flex flex-col shrink-0">
          
          <div className="h-14 p-4 border-b border-[#2d333b] bg-[#161b22] flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="relative">
                <div className="w-2.5 h-2.5 rounded-full bg-[#58a6ff] mix-blend-screen animate-pulse" />
                <div className="absolute inset-0 bg-[#58a6ff] blur-sm opacity-50 animate-ping" />
              </div>
              <h3 className="font-bold text-[11px] tracking-[0.2em] text-[#e6edf3] uppercase font-mono">FutureLab AICore</h3>
            </div>
            <div className="text-[9px] text-[#8b949e] bg-[#2d333b] px-2 py-0.5 rounded font-mono uppercase tracking-widest">
              Gemini Elite
            </div>
          </div>

          <div className="flex-1 p-6 overflow-y-auto space-y-6 custom-scrollbar bg-[#010409]">
            <AnimatePresence mode="popLayout">
              {aiChat.map((msg, index) => (
                <motion.div 
                  key={index}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={cn(
                    "flex flex-col gap-2",
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  )}
                >
                  <div className={cn(
                    "max-w-[90%] p-4 rounded-2xl shadow-xl transition-all",
                    msg.role === 'user' 
                      ? 'bg-[#388bfd]/10 border border-[#388bfd]/30 rounded-tr-none' 
                      : msg.role === 'system' ? 'bg-[#2d333b]/30 border border-[#2d333b] italic' : 'bg-[#161b22] border border-[#2d333b] rounded-tl-none'
                  )}>
                    <div className="text-[13px] leading-relaxed text-[#c9d1d9]">
                      <div className="prose prose-invert prose-xs max-w-none 
                        prose-headings:text-[#58a6ff] prose-headings:uppercase prose-headings:text-[10px] prose-headings:font-bold prose-headings:mb-1
                        prose-code:text-[#ff7b72] prose-code:bg-[#0d1117] prose-code:px-1 prose-code:rounded prose-code:before:content-none prose-code:after:content-none
                        prose-strong:text-[#3fb950] prose-strong:uppercase prose-strong:font-bold">
                        <Markdown>{msg.text}</Markdown>
                      </div>
                    </div>
                  </div>
                  <span className="text-[9px] text-[#484f58] font-mono px-1 uppercase tracking-widest">
                    {msg.role === 'user' ? 'Analytical Input' : msg.role === 'system' ? 'System' : 'AI Assistant'}
                  </span>
                </motion.div>
              ))}
            </AnimatePresence>
            
            {isAiThinking && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex items-center gap-3 p-4 bg-[#161b22]/50 border border-dashed border-[#2d333b] rounded-xl"
              >
                <div className="w-1.5 h-1.5 bg-[#58a6ff] rounded-full animate-ping" />
                <span className="text-[11px] text-[#8b949e] font-mono italic">
                  Predicting optimized remediation...
                </span>
              </motion.div>
            )}
            <div ref={chatEndRef} />
          </div>

          <div className="p-6 bg-[#161b22]/50 border-t border-[#2d333b]">
            <div className="relative group">
              <input 
                type="text"
                value={userInput}
                onChange={(e) => setUserInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && askGeminiAI()}
                placeholder="Submit query to AICore..."
                className="w-full bg-[#0d1117] border border-[#2d333b] rounded-xl py-3 px-4 pr-14 text-[13px] text-[#e6edf3] focus:outline-none focus:border-[#58a6ff] transition-all placeholder:text-[#484f58] shadow-inner"
              />
              <button 
                disabled={isAiThinking || !userInput.trim()}
                onClick={() => askGeminiAI()}
                className="absolute right-2 top-1.5 p-2 bg-[#1f6feb] text-white rounded-lg hover:bg-[#388bfd] transition-all disabled:opacity-50 active:scale-90"
              >
                <Send size={16} />
              </button>
            </div>
            <div className="mt-4 flex gap-2 overflow-x-auto no-scrollbar scroll-smooth">
              {['Exploit Guide', 'Fix Python', 'Nmap Stats', 'SSL Check'].map((tag) => (
                <button
                  key={tag}
                  onClick={() => askGeminiAI(`Request: ${tag} documentation`)}
                  className="whitespace-nowrap text-[9px] text-[#8b949e] border border-[#2d333b] px-3 py-1.5 rounded-lg hover:bg-[#2d333b] hover:text-[#e6edf3] transition-all font-mono uppercase tracking-widest"
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #2d333b;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #444c56;
        }
        .no-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .no-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
        
        /* Xterm custom styling */
        .xterm-viewport::-webkit-scrollbar {
          width: 4px;
        }
        .xterm-viewport::-webkit-scrollbar-thumb {
          background: rgba(255,255,255,0.1);
          border-radius: 4px;
        }
        .xterm-screen {
          padding: 8px;
        }
        
        .prose-xs {
          font-size: 0.8125rem;
          line-height: 1.6;
        }
        .prose-xs pre {
          font-size: 0.75rem !important;
          padding: 0.75rem !important;
          margin: 0.75rem 0 !important;
          background-color: #0d1117 !important;
          border: 1px solid #2d333b !important;
          border-radius: 8px !important;
        }
        .prose-xs code {
          background-color: #0d1117;
          border: 1px solid #2d333b;
          padding: 0.1rem 0.3rem;
          border-radius: 4px;
          color: #ff7b72;
        }
      `}</style>
    </div>
  );
}

