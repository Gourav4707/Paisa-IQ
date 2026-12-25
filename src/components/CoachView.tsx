import { useState } from 'react';
import { Send } from 'lucide-react';
import type { PreferredLanguage } from '../types/finance.ts';
import { authFetch } from '../lib/firebase.ts';

interface CoachViewProps {
  defaultLanguage: PreferredLanguage;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

const SUGGESTED_PROMPTS: Record<PreferredLanguage, string[]> = {
  Hinglish: [
    'Mera is mahine ka spending analysis do aur kahan save kar sakta hoon?',
    'Agar main roz ₹50 bachata hoon toh college ke end tak kitna jama hoga?',
    'Meri active subscriptions dekh kar batao kaunsi optimize karun?',
    'Emergency fund banane ka simple plan do.',
  ],
  Hindi: [
    'इस महीने मेरे खर्च का विश्लेषण करें और बचत के तरीके बताएं।',
    'छात्र जीवन में इमरजेंसी फंड कैसे शुरू करूं?',
    'मेरी मौजूदा बचत और लक्ष्य के हिसाब से सही बजट सुझाएं।',
  ],
  English: [
    'Analyze my spending this month and pinpoint top saving leaks.',
    'Am I on track for my monthly savings target?',
    'Suggest a realistic 50/30/20 split using my actual budget.',
    'Review my active subscriptions and recommend optimizations.',
  ],
};

export function CoachView({ defaultLanguage }: CoachViewProps) {
  const [language, setLanguage] = useState<PreferredLanguage>(defaultLanguage);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text:
        defaultLanguage === 'Hindi'
          ? 'नमस्ते! मैं आपका PaisaIQ AI कोच हूँ। आपके असली खर्च, बजट और लक्ष्यों के आधार पर मैं बचत, बजटिंग या लोन प्लानिंग में मदद कर सकता हूँ। क्या पूछना चाहते हैं?'
          : defaultLanguage === 'English'
            ? 'Welcome to PaisaIQ Coach. I have read your current month transactions, budgets, goals, and subscriptions—ask me anything about cutting leaks, hitting targets, or planning ahead.'
            : 'Hi! Main hoon aapka PaisaIQ Coach. Aapke real transactions, budgets, goals aur subscriptions ko dekh kar main crisp advice de sakta hoon. Batao, aaj kya plan karein?',
    },
  ]);

  const askCoach = async (question: string) => {
    const trimmed = question.trim();
    if (!trimmed || loading) return;
    setError(null);
    setInput('');
    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text: trimmed };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);
    try {
      const res = await authFetch('/api/ai/coach', {
        method: 'POST',
        body: JSON.stringify({ question: trimmed, language }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not reach AI Coach.');
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: 'assistant', text: json.reply },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI Coach failed to respond.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto flex flex-col h-[calc(100dvh-160px)] min-h-[500px] bento-card overflow-hidden">
      {/* Coach header */}
      <div className="px-5 sm:px-6 py-4 border-b border-[#F1F3F5] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 rounded-2xl bg-[#845CF6] text-white inline-flex items-center justify-center font-display font-bold text-sm shrink-0">
            P
          </span>
          <div>
            <h2 className="font-display text-lg font-semibold text-[#0B0B0D] leading-tight">
              PaisaIQ Money Coach
            </h2>
            <p className="text-xs text-[#6B7280]">
              Grounded in your real spending, budgets, and goals
            </p>
          </div>
        </div>
        <div className="inline-flex p-1 bg-[#F1F3F5] rounded-full w-fit">
          {(['Hinglish', 'Hindi', 'English'] as const).map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => setLanguage(lang)}
              className={`px-3.5 py-1 text-xs font-medium rounded-full transition-colors whitespace-nowrap ${
                language === lang
                  ? 'bg-white text-[#0B0B0D] shadow-xs'
                  : 'text-[#52525B] hover:text-[#0B0B0D]'
              }`}
            >
              {lang}
            </button>
          ))}
        </div>
      </div>

      {/* Message stream */}
      <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-4">
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[84%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                m.role === 'user'
                  ? 'bg-[#0B0B0D] text-white rounded-br-md'
                  : 'bg-[#F5F3FF] text-[#0B0B0D] border border-[#E6E0FF] rounded-bl-md'
              }`}
            >
              {m.text}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="bg-[#F5F3FF] border border-[#E6E0FF] rounded-2xl rounded-bl-md px-4 py-3 text-xs text-[#52525B]">
              Analyzing your financial snapshot…
            </div>
          </div>
        )}
        {error && (
          <div className="px-4 py-3 text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-2xl">
            {error}
          </div>
        )}
      </div>

      {/* Quick prompts */}
      <div className="px-5 sm:px-6 pb-3 flex gap-2 overflow-x-auto">
        {SUGGESTED_PROMPTS[language].map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={loading}
            onClick={() => askCoach(prompt)}
            className="px-3.5 py-1.5 text-xs text-[#0B0B0D] bg-[#F4F1FF] rounded-full hover:bg-[#E6E0FF] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          askCoach(input);
        }}
        className="px-5 sm:px-6 py-4 border-t border-[#F1F3F5] flex items-center gap-2.5"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            language === 'Hindi'
              ? 'अपने बजट या बचत के बारे में पूछें…'
              : 'Ask about your spending, goals, loans, or savings…'
          }
          className="paisa-input rounded-full px-5"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="paisa-btn-primary min-h-[42px] px-5"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>
    </div>
  );
}
