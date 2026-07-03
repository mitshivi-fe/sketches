"use client";

import { useState, useRef, useEffect } from "react";
import { parseDiagramMarkdown, buildExcalidrawElements, serializeExcalidrawToSimplified } from "@/app/lib/diagramBuilder";

interface Message {
  id: string;
  sender: "user" | "ai";
  text: string;
  timestamp: Date;
}

interface Props {
  onClose: () => void;
  excalidrawAPI?: any;
}

export default function AIChatbox({ onClose, excalidrawAPI }: Props) {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "init",
      sender: "ai",
      text: "Hello! I am your AI Diagram Assistant. Tell me what system architecture or diagram you'd like to sketch, and I can draft it for you!",
      timestamp: new Date(),
    },
  ]);
  const [input, setInput] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom of chat when a new message arrives
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isThinking]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isThinking) return;

    const userMsg: Message = {
      id: Math.random().toString(),
      sender: "user",
      text: trimmed,
      timestamp: new Date(),
    };

    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    setInput("");
    setIsThinking(true);

    try {
      const currentElements = excalidrawAPI ? excalidrawAPI.getSceneElements() || [] : [];
      const currentAiSimplified = serializeExcalidrawToSimplified(currentElements);

      const apiMessages = newMessages
        .filter((m) => m.id !== "init")
        .map((m) => ({
          role: m.sender === "user" ? "user" : "assistant",
          content: m.sender === "ai" ? cleanAiResponseText(m.text) : m.text,
        }));

      const res = await fetch("/sketches/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ 
          messages: apiMessages,
          currentElements: currentAiSimplified
        }),
      });

      if (!res.ok) {
        throw new Error(`Server returned error: ${res.statusText}`);
      }

      const data = await res.json();
      const aiText = data.text || "I was unable to generate a response.";

      const aiMsg: Message = {
        id: Math.random().toString(),
        sender: "ai",
        text: aiText,
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, aiMsg]);

      // If excalidrawAPI is available, try to parse diagram data and draw elements
      if (excalidrawAPI) {
        const simplified = parseDiagramMarkdown(aiText);
        if (simplified && simplified.length > 0) {
          // Keep only non-AI elements
          const nonAiElements = currentElements.filter(
            (el: any) => el.customData?.aiGenerated !== true
          );

          const hasAiElements = currentAiSimplified.length > 0;
          let offsetX = 0;
          let offsetY = 0;

          if (!hasAiElements) {
            // Find the right edge of user elements to place the new diagram next to them
            let maxX = 0;
            for (const el of currentElements) {
              if (!el.isDeleted) {
                const right = el.x + (el.width || 0);
                if (right > maxX) maxX = right;
              }
            }
            offsetX = maxX > 0 ? maxX + 200 : 100;
            offsetY = 100;
          }

          const newElements = buildExcalidrawElements(simplified, offsetX, offsetY);
          const mergedElements = [...nonAiElements, ...newElements];

          excalidrawAPI.updateScene({
            elements: mergedElements,
          });

          // Wait a tiny bit for Excalidraw to sync render before scrolling
          setTimeout(() => {
            excalidrawAPI.scrollToContent(newElements, {
              fitToViewport: true,
              animate: true,
              duration: 800,
            });
          }, 100);
        }
      }
    } catch (err: any) {
      console.error("AI Assistant Error:", err);
      const errorMsg: Message = {
        id: Math.random().toString(),
        sender: "ai",
        text: `Error generating diagram: ${err.message || err}`,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsThinking(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-zinc-50 dark:bg-zinc-950">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 shrink-0">
        <div className="flex items-center gap-1.5">
          <span className="text-base leading-none">✨</span>
          <span className="text-sm font-semibold text-zinc-800 dark:text-zinc-200 tracking-tight">
            AI Assistant
          </span>
        </div>
        <button
          onClick={onClose}
          aria-label="Close AI panel"
          className="w-6 h-6 flex items-center justify-center rounded text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors"
        >
          ✕
        </button>
      </div>

      {/* Message History */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col max-w-[85%] ${
              msg.sender === "user" ? "ml-auto items-end" : "mr-auto items-start"
            }`}
          >
            <div
              className={`rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                msg.sender === "user"
                  ? "bg-indigo-600 text-white rounded-br-none"
                  : "bg-zinc-200 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 rounded-bl-none"
              }`}
            >
              {msg.sender === "ai" ? cleanAiResponseText(msg.text) : msg.text}
            </div>
            <span className="text-[10px] text-zinc-400 mt-1 px-1">
              {msg.timestamp.toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          </div>
        ))}

        {isThinking && (
          <div className="flex flex-col max-w-[85%] mr-auto items-start">
            <div className="rounded-2xl px-3.5 py-2.5 text-sm bg-zinc-200 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 rounded-bl-none flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 dark:bg-zinc-500 animate-bounce [animation-delay:-0.3s]"></span>
              <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 dark:bg-zinc-500 animate-bounce [animation-delay:-0.15s]"></span>
              <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 dark:bg-zinc-500 animate-bounce"></span>
              <span className="text-xs ml-1">AI is thinking…</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Form */}
      <form
        onSubmit={handleSend}
        className="p-3 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shrink-0"
      >
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Describe your diagram..."
            disabled={isThinking}
            className="flex-1 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:focus:border-indigo-500 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 disabled:opacity-60 transition-colors"
          />
          <button
            type="submit"
            disabled={!input.trim() || isThinking}
            className="shrink-0 h-9 px-3 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-medium hover:bg-zinc-700 dark:hover:bg-zinc-300 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center text-sm"
          >
            Send
          </button>
        </div>
      </form>
    </div>
  );
}

function cleanAiResponseText(text: string): string {
  return text.replace(/```json[\s\S]*?```/g, "").trim();
}
