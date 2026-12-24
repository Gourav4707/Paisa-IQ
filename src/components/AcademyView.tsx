import { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { ACADEMY_LESSONS, type AcademyLesson } from '../data/academyData.ts';
import type { AcademyProgressRecord } from '../types/finance.ts';
import { authFetch } from '../lib/firebase.ts';

interface AcademyViewProps {
  progress: AcademyProgressRecord[];
  onRefresh: () => Promise<void>;
}

const ACADEMY_BANNER = '/src/assets/images/academy_editorial_1798113992222.jpg';

export function AcademyView({ progress, onRefresh }: AcademyViewProps) {
  const [selectedLesson, setSelectedLesson] = useState<AcademyLesson | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const progressMap = useMemo(() => {
    const map = new Map<string, AcademyProgressRecord>();
    for (const p of progress) map.set(p.lessonId, p);
    return map;
  }, [progress]);

  const completedCount = progress.filter((p) => p.completed).length;
  const pctComplete = Math.round((completedCount / ACADEMY_LESSONS.length) * 100);

  const handleOpenLesson = (lesson: AcademyLesson) => {
    setSelectedLesson(lesson);
    setAnswers({});
    setSubmitted(false);
    setError(null);
  };

  const handleSubmitQuiz = async () => {
    if (!selectedLesson) return;
    const total = selectedLesson.quiz.length;
    const correct = selectedLesson.quiz.reduce(
      (acc, q, idx) => acc + (answers[idx] === q.correctIndex ? 1 : 0),
      0,
    );
    const score = total > 0 ? Math.round((correct / total) * 100) : 100;
    setSubmitted(true);
    setSaving(true);
    setError(null);
    try {
      const res = await authFetch(`/api/academy/${selectedLesson.id}/complete`, {
        method: 'POST',
        body: JSON.stringify({ quizScore: score }),
      });
      if (!res.ok) throw new Error('Could not save lesson progress.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Progress save failed.');
    } finally {
      setSaving(false);
    }
  };

  if (selectedLesson) {
    const allAnswered = selectedLesson.quiz.every((_, idx) => answers[idx] !== undefined);
    const correctCount = selectedLesson.quiz.reduce(
      (acc, q, idx) => acc + (answers[idx] === q.correctIndex ? 1 : 0),
      0,
    );
    const score = Math.round((correctCount / selectedLesson.quiz.length) * 100);

    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <button
          type="button"
          onClick={() => setSelectedLesson(null)}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4D615C] hover:text-[#064E46]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to all 14 modules
        </button>

        <article className="bg-white border border-[#E2E8E5] rounded-xl p-6 sm:p-8 space-y-6">
          <div>
            <p className="text-xs text-[#64748B]">
              Module {selectedLesson.number} · {selectedLesson.topic} · {selectedLesson.readingTime} read
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[#0E221E]">
              {selectedLesson.title}
            </h2>
            <p className="mt-2 text-sm text-[#4D615C] leading-relaxed">{selectedLesson.summary}</p>
          </div>

          <div className="space-y-4 text-[15px] text-[#223632] leading-relaxed">
            {selectedLesson.content.map((para, i) => (
              <p key={i}>{para}</p>
            ))}
          </div>

          <div className="bg-[#F4F7F6] border border-[#E2E8E5] rounded-lg p-5">
            <h3 className="font-display text-sm font-semibold text-[#064E46]">Real Campus Example</h3>
            <p className="mt-1.5 text-sm text-[#334642] leading-relaxed">{selectedLesson.example}</p>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-[#0E221E] mb-2">Key Takeaways</h3>
            <ul className="space-y-2 text-sm text-[#4D615C] list-disc pl-5">
              {selectedLesson.takeaways.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
          </div>

          <div className="pt-6 border-t border-[#EEF2F0] space-y-5">
            <div>
              <h3 className="font-display text-lg font-semibold text-[#0E221E]">Quick Knowledge Check</h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Answer and submit to record completion in your profile.
              </p>
            </div>

            {selectedLesson.quiz.map((q, qIdx) => (
              <div key={qIdx} className="space-y-2.5">
                <p className="text-sm font-medium text-[#0E221E]">
                  {qIdx + 1}. {q.question}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {q.options.map((opt, oIdx) => {
                    const chosen = answers[qIdx] === oIdx;
                    const isRight = submitted && oIdx === q.correctIndex;
                    const isWrong = submitted && chosen && oIdx !== q.correctIndex;
                    return (
                      <button
                        key={oIdx}
                        type="button"
                        disabled={submitted}
                        onClick={() => setAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                        className={`text-left px-4 py-2.5 text-sm rounded-lg border transition-colors ${
                          isRight
                            ? 'bg-[#F0FDF4] border-[#86EFAC] text-[#14532D]'
                            : isWrong
                              ? 'bg-[#FEF2F2] border-[#FCA5A5] text-[#991B1B]'
                              : chosen
                                ? 'bg-[#EDF5F3] border-[#064E46] text-[#064E46] font-medium'
                                : 'bg-white border-[#D4DDD9] text-[#334642] hover:bg-[#F6F8F7]'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {submitted && (
                  <p className="text-xs text-[#4D615C] pt-1">{q.explanation}</p>
                )}
              </div>
            ))}

            {error && (
              <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            {!submitted ? (
              <button
                type="button"
                disabled={!allAnswered || saving}
                onClick={handleSubmitQuiz}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-[#064E46] rounded-lg hover:bg-[#053C36] disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Check answers & mark complete'}
              </button>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <p className="text-sm font-semibold text-[#064E46]">
                  Module completed · Quiz score {score}% ({correctCount}/{selectedLesson.quiz.length})
                </p>
                <button
                  type="button"
                  onClick={() => setSelectedLesson(null)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#064E46] rounded-lg hover:bg-[#053C36]"
                >
                  Continue learning
                </button>
              </div>
            )}
          </div>
        </article>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Editorial Banner */}
      <div className="relative h-48 sm:h-56 rounded-2xl overflow-hidden bg-gradient-to-br from-[#064E46] to-[#13695F] border border-[#E2E8E5]">
        <img
          src={ACADEMY_BANNER}
          alt="Serene university reading desk with linen hardcover books and emerald ribbon"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#062925]/85 via-[#062925]/55 to-transparent" />
        <div className="absolute inset-0 p-6 sm:p-8 flex flex-col justify-end text-white max-w-xl">
          <p className="text-xs font-medium text-white/80">
            {completedCount} of {ACADEMY_LESSONS.length} modules completed · {pctComplete}%
          </p>
          <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold">
            Financial Academy
          </h2>
          <p className="mt-1.5 text-sm text-white/85">
            Practical Indian personal finance lessons designed for college, hostels, and your first paycheck.
          </p>
        </div>
      </div>

      {/* Progress strip */}
      <div className="bg-white border border-[#E2E8E5] rounded-xl p-4 flex items-center gap-4">
        <div className="flex-1 h-2 bg-[#EDF2EF] rounded-full overflow-hidden">
          <div className="h-full bg-[#064E46] rounded-full transition-all" style={{ width: `${pctComplete}%` }} />
        </div>
        <span className="font-mono text-xs font-semibold text-[#064E46] tabular-nums shrink-0">
          {pctComplete}% done
        </span>
      </div>

      {/* Module Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {ACADEMY_LESSONS.map((lesson) => {
          const rec = progressMap.get(lesson.id);
          return (
            <button
              key={lesson.id}
              type="button"
              onClick={() => handleOpenLesson(lesson)}
              className="text-left bg-white border border-[#E2E8E5] rounded-xl p-5 hover:border-[#064E46]/50 transition-colors flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-[#64748B]">
                  <span>
                    {lesson.number} · {lesson.topic} · {lesson.readingTime}
                  </span>
                  {rec?.completed && <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />}
                </div>
                <h3 className="mt-2 font-display text-base font-semibold text-[#0E221E] leading-snug">
                  {lesson.title}
                </h3>
                <p className="mt-1.5 text-xs text-[#4D615C] leading-relaxed">{lesson.summary}</p>
              </div>
              <p className="text-xs font-medium text-[#064E46]">
                {rec?.completed ? `Completed · Quiz ${rec.quizScore}%` : 'Start module →'}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
