import { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { ACADEMY_LESSONS, type AcademyLesson } from '../data/academyData.ts';
import type { AcademyProgressRecord } from '../types/finance.ts';
import { authFetch } from '../lib/firebase.ts';

interface AcademyViewProps {
  progress: AcademyProgressRecord[];
  onRefresh: () => Promise<void>;
}

export function AcademyView({ progress, onRefresh }: AcademyViewProps) {
  const [selectedLesson, setSelectedLesson] = useState<AcademyLesson | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [topicFilter, setTopicFilter] = useState<string>('All');

  const topics = useMemo(() => {
    const set = new Set(ACADEMY_LESSONS.map((l) => l.topic));
    return ['All', ...Array.from(set)];
  }, []);

  const filteredLessons = useMemo(
    () => (topicFilter === 'All' ? ACADEMY_LESSONS : ACADEMY_LESSONS.filter((l) => l.topic === topicFilter)),
    [topicFilter],
  );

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
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#52525B] hover:text-[#0B0B0D]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to all 14 modules
        </button>

        <article className="bento-card p-6 sm:p-8 space-y-6">
          <div>
            <p className="text-xs text-[#6B7280]">
              Module {selectedLesson.number} · {selectedLesson.topic} · {selectedLesson.readingTime} read
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[#0B0B0D]">
              {selectedLesson.title}
            </h2>
            <p className="mt-2 text-sm text-[#52525B] leading-relaxed">{selectedLesson.summary}</p>
          </div>

          <div className="space-y-4 text-[15px] text-[#223632] leading-relaxed">
            {selectedLesson.content.map((para, i) => (
              <p key={i}>{para}</p>
            ))}
          </div>

          <div className="bg-[#F4F7F6] border border-[#ECEEF0] rounded-2xl p-5">
            <h3 className="font-display text-sm font-semibold text-[#0B0B0D]">Real Campus Example</h3>
            <p className="mt-1.5 text-sm text-[#334642] leading-relaxed">{selectedLesson.example}</p>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-[#0B0B0D] mb-2">Key Takeaways</h3>
            <ul className="space-y-2 text-sm text-[#52525B] list-disc pl-5">
              {selectedLesson.takeaways.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
          </div>

          <div className="pt-6 border-t border-[#F1F3F5] space-y-5">
            <div>
              <h3 className="font-display text-lg font-semibold text-[#0B0B0D]">Quick Knowledge Check</h3>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Answer and submit to record completion in your profile.
              </p>
            </div>

            {selectedLesson.quiz.map((q, qIdx) => (
              <div key={qIdx} className="space-y-2.5">
                <p className="text-sm font-medium text-[#0B0B0D]">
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
                        className={`text-left px-4 py-2.5 text-sm rounded-2xl border transition-colors ${
                          isRight
                            ? 'bg-[#F0FDF4] border-[#86EFAC] text-[#14532D]'
                            : isWrong
                              ? 'bg-[#FEF2F2] border-[#FCA5A5] text-[#991B1B]'
                              : chosen
                                ? 'bg-[#F4F1FF] border-[#845CF6] text-[#0B0B0D] font-medium'
                                : 'bg-white border-[#E5E7EB] text-[#334642] hover:bg-[#F6F8F7]'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {submitted && (
                  <p className="text-xs text-[#52525B] pt-1">{q.explanation}</p>
                )}
              </div>
            ))}

            {error && (
              <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-2xl px-3 py-2">
                {error}
              </p>
            )}

            {!submitted ? (
              <button
                type="button"
                disabled={!allAnswered || saving}
                onClick={handleSubmitQuiz}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0B0B0D] rounded-2xl hover:bg-[#232329] disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Check answers & mark complete'}
              </button>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <p className="text-sm font-semibold text-[#0B0B0D]">
                  Module completed · Quiz score {score}% ({correctCount}/{selectedLesson.quiz.length})
                </p>
                <button
                  type="button"
                  onClick={() => setSelectedLesson(null)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0B0B0D] rounded-2xl hover:bg-[#232329]"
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
      {/* Cohesive Lavender Bento Banner */}
      <div className="relative rounded-[28px] overflow-hidden bg-gradient-to-br from-[#EFEAFF] via-[#F6F4FF] to-[#E2D9FF] p-7 sm:p-9">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-end">
          <div className="md:col-span-8 max-w-xl">
            <span className="inline-flex items-center px-3.5 py-1 rounded-full bg-[#845CF6] text-white text-xs font-medium">
              {completedCount} of {ACADEMY_LESSONS.length} modules completed · {pctComplete}%
            </span>
            <h2 className="mt-3 font-display text-3xl sm:text-4xl font-bold text-[#0B0B0D]">
              Financial Academy
            </h2>
            <p className="mt-2 text-sm text-[#52525B]">
              Practical Indian personal finance lessons designed for college, hostels, and your first paycheck.
            </p>
          </div>
          <div className="md:col-span-4 hidden md:flex items-end justify-end gap-2.5 h-24">
            <div className="w-10 h-12 rounded-xl bg-[#F9C823]" />
            <div className="w-10 h-20 rounded-xl bg-[#00D084]" />
            <div className="w-10 h-24 rounded-xl bg-hatch-violet" />
            <div className="w-10 h-16 rounded-xl bg-[#0B0B0D]" />
          </div>
        </div>
      </div>

      {/* Progress & Topic Filter Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-4">
        <div className="bento-card px-5 py-3.5 flex items-center gap-4 flex-1">
          <div className="flex-1 h-2.5 bg-[#F1F3F5] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#845CF6] rounded-full transition-all duration-300"
              style={{ width: `${pctComplete}%` }}
            />
          </div>
          <span className="font-mono text-xs font-semibold text-[#0B0B0D] tabular-nums whitespace-nowrap shrink-0">
            {pctComplete}% done
          </span>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
          {topics.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTopicFilter(t)}
              className={`px-3.5 py-2 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 border ${
                topicFilter === t
                  ? 'bg-[#0B0B0D] text-white border-[#0B0B0D]'
                  : 'bg-white text-[#52525B] border-black/[0.045] hover:text-[#0B0B0D]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Module Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredLessons.map((lesson) => {
          const rec = progressMap.get(lesson.id);
          return (
            <button
              key={lesson.id}
              type="button"
              onClick={() => handleOpenLesson(lesson)}
              className="text-left bento-card bento-card-interactive p-5 sm:p-6 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-[#6B7280]">
                  <span>
                    {lesson.number} · {lesson.topic} · {lesson.readingTime}
                  </span>
                  {rec?.completed && <CheckCircle2 className="w-4 h-4 text-[#00A86B] shrink-0" />}
                </div>
                <h3 className="mt-2 font-display text-base font-semibold text-[#0B0B0D] leading-snug">
                  {lesson.title}
                </h3>
                <p className="mt-1.5 text-xs text-[#52525B] leading-relaxed">{lesson.summary}</p>
              </div>
              <p className={`text-xs font-semibold ${rec?.completed ? 'text-[#00A86B]' : 'text-[#845CF6]'}`}>
                {rec?.completed ? `Completed · Quiz ${rec.quizScore}%` : 'Start module →'}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
