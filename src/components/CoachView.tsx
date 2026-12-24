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
    <div className="max-w-4xl mx-auto flex flex-col h-[calc(100vh-148px)] min-h-[540px] bg-white border border-[#E2E8E5] rounded-xl overflow-hidden">
      {/* Coach header */}
      <div className="px-6 py-4 border-b border-[#EEF2F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#0E221E]">PaisaIQ Money Coach</h2>
          <p className="text-xs text-[#64748B]">Grounded in your real PostgreSQL spending, budgets, and goals</p>
        </div>
        <div className="inline-flex p-0.5 bg-[#EDF2EF] rounded-md w-fit">
          {(['Hinglish', 'Hindi', 'English'] as const).map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => setLanguage(lang)}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                language === lang ? 'bg-white text-[#0E221E] shadow-xs' : 'text-[#4D615C]'
              }`}
            >
              {lang}
            </button>
          ))}
        </div>
      </div>

      {/* Message stream */}
      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[82%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                m.role === 'user'
                  ? 'bg-[#064E46] text-white'
                  : 'bg-[#F4F7F6] text-[#112420] border border-[#E5ECE9]'
              }`}
            >
              {m.text}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="bg-[#F4F7F6] border border-[#E5ECE9] rounded-xl px-4 py-3 text-xs text-[#64748B]">
              Analyzing your financial snapshot...
            </div>
          </div>
        )}
        {error && (
          <div className="px-4 py-3 text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg">
            {error}
          </div>
        )}
      </div>

      {/* Quick prompts */}
      <div className="px-6 pb-3 flex gap-2 overflow-x-auto">
        {SUGGESTED_PROMPTS[language].map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={loading}
            onClick={() => askCoach(prompt)}
            className="px-3 py-1.5 text-xs text-[#064E46] bg-[#EDF5F3] rounded-lg hover:bg-[#DFECE8] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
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
        className="px-6 py-4 border-t border-[#EEF2F0] flex items-center gap-3"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            language === 'Hindi'
              ? 'अपने बजट या बचत के बारे में पूछें...'
              : 'Ask about your spending, goals, loans, or savings...'
          }
          className="flex-1 px-4 py-2.5 text-sm border border-[#D4DDD9] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#064E46]/25 focus:border-[#064E46]"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#064E46] rounded-lg hover:bg-[#053C36] disabled:opacity-50 whitespace-nowrap"
        >
          <Send className="w-4 h-4" />
          Send
        </button>
      </form>
    </div>
  );
}
