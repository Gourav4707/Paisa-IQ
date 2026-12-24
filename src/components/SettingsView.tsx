import { useState } from 'react';
import { LogOut } from 'lucide-react';
import type { PreferredLanguage, UserProfile, UserType } from '../types/finance.ts';
import { authFetch, logOut } from '../lib/firebase.ts';

interface SettingsViewProps {
  user: UserProfile;
  onRefresh: () => Promise<void>;
}

export function SettingsView({ user, onRefresh }: SettingsViewProps) {
  const [displayName, setDisplayName] = useState(user.displayName);
  const [userType, setUserType] = useState<UserType>(user.userType);
  const [institution, setInstitution] = useState(user.institution);
  const [isHosteller, setIsHosteller] = useState(user.isHosteller);
  const [monthlyBudget, setMonthlyBudget] = useState(String(user.monthlyBudget));
  const [targetSavings, setTargetSavings] = useState(String(user.targetSavings));
  const [preferredLanguage, setPreferredLanguage] = useState<PreferredLanguage>(user.preferredLanguage);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      const res = await authFetch('/api/me', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName: displayName.trim(),
          userType,
          institution: institution.trim(),
          isHosteller,
          monthlyBudget: Math.max(0, parseFloat(monthlyBudget) || 0),
          targetSavings: Math.max(0, parseFloat(targetSavings) || 0),
          preferredLanguage,
          onboarded: true,
        }),
      });
      if (!res.ok) throw new Error('Could not save settings.');
      setSavedMsg('Profile preferences updated.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <form onSubmit={handleSave} className="bg-white border border-[#E2E8E5] rounded-xl p-6 space-y-5">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0E221E]">Profile &amp; Preferences</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Signed in as {user.email}. Preferences sync across devices and guide your AI Coach.
          </p>
        </div>

        {error && (
          <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">{error}</p>
        )}
        {savedMsg && (
          <p className="text-xs text-[#14532D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg px-3 py-2">{savedMsg}</p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="text-xs font-medium text-[#4D615C]">Full Name</span>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-sm border border-[#D4DDD9] rounded-lg"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#4D615C]">Profile Stage</span>
            <select
              value={userType}
              onChange={(e) => setUserType(e.target.value as UserType)}
              className="mt-1 w-full px-3 py-2 text-sm bg-white border border-[#D4DDD9] rounded-lg"
            >
              <option value="Student">Student</option>
              <option value="Professional">Young Professional</option>
            </select>
          </label>
          <label className="block sm:col-span-2">
            <span className="text-xs font-medium text-[#4D615C]">College / Company</span>
            <input
              type="text"
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              placeholder="e.g., NIT Trichy / TCS"
              className="mt-1 w-full px-3 py-2 text-sm border border-[#D4DDD9] rounded-lg"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#4D615C]">Monthly Budget Limit (₹)</span>
            <input
              type="number"
              min="0"
              value={monthlyBudget}
              onChange={(e) => setMonthlyBudget(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-sm font-mono border border-[#D4DDD9] rounded-lg"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#4D615C]">Target Monthly Savings (₹)</span>
            <input
              type="number"
              min="0"
              value={targetSavings}
              onChange={(e) => setTargetSavings(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-sm font-mono border border-[#D4DDD9] rounded-lg"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#4D615C]">Preferred AI Coach Language</span>
            <select
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value as PreferredLanguage)}
              className="mt-1 w-full px-3 py-2 text-sm bg-white border border-[#D4DDD9] rounded-lg"
            >
              <option value="Hinglish">Hinglish</option>
              <option value="Hindi">Hindi</option>
              <option value="English">English</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-[#334642] pt-5">
            <input
              type="checkbox"
              checked={isHosteller}
              onChange={(e) => setIsHosteller(e.target.checked)}
              className="accent-[#064E46]"
            />
            Living in hostel / PG / shared flat
          </label>
        </div>

        <div className="pt-2 flex items-center justify-between gap-4">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#064E46] rounded-lg hover:bg-[#053C36] disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save preferences'}
          </button>
        </div>
      </form>

      <div className="bg-white border border-[#E2E8E5] rounded-xl p-6 flex items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-base font-semibold text-[#0E221E]">Account Session</h3>
          <p className="text-xs text-[#64748B] mt-0.5">Sign out safely from this browser.</p>
        </div>
        <button
          type="button"
          onClick={() => logOut()}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg hover:bg-[#FEE2E2]"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out
        </button>
      </div>
    </div>
  );
}
