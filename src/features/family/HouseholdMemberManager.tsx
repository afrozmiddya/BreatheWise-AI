import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Briefcase,
  Check,
  Edit3,
  HeartHandshake,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import type {
  ActivityPattern,
  ExposurePreference,
  FamilyHouseholdProfile,
  FamilyMember,
  FamilyMemberRole,
} from '@/types';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui';

export const ROLE_LABELS: Record<FamilyMemberRole, string> = {
  adult: 'Adult',
  child: 'Child',
  elderly: 'Elderly Resident',
  outdoor_worker: 'Outdoor Worker',
  commuter: 'Commuter',
};

export const PREFERENCE_LABELS: Record<ExposurePreference, string> = {
  standard: 'Standard Awareness',
  cautious: 'Cautious',
  high_caution: 'High Caution',
};

export const ACTIVITY_LABELS: Record<ActivityPattern, string> = {
  mostly_indoor: 'Mostly Indoor',
  mixed_outdoor: 'Mixed Outdoor',
  commute_peak: 'Peak-Hour Commute',
  extended_outdoor: 'Extended Outdoor',
};

function RoleIcon({ role }: { role: FamilyMemberRole }) {
  switch (role) {
    case 'child':
      return <Users className="h-4 w-4 text-teal-500" aria-hidden="true" />;
    case 'elderly':
      return <HeartHandshake className="h-4 w-4 text-amber-500" aria-hidden="true" />;
    case 'outdoor_worker':
      return <Briefcase className="h-4 w-4 text-indigo-400" aria-hidden="true" />;
    case 'commuter':
      return <ShieldCheck className="h-4 w-4 text-emerald-500" aria-hidden="true" />;
    case 'adult':
    default:
      return <User className="h-4 w-4 text-slate-400" aria-hidden="true" />;
  }
}

export interface HouseholdMemberManagerProps {
  profile: FamilyHouseholdProfile;
  selectedMemberId: string | null;
  persistenceEnabled: boolean;
  onSelectMember: (memberId: string | null) => void;
  onUpdateHouseholdName: (name: string) => void;
  onAddMember: (member: Omit<FamilyMember, 'id'>) => void;
  onUpdateMember: (member: FamilyMember) => void;
  onRemoveMember: (memberId: string) => void;
  onDeleteStoredProfile: () => void;
}

export function HouseholdMemberManager({
  profile,
  selectedMemberId,
  persistenceEnabled,
  onSelectMember,
  onUpdateHouseholdName,
  onAddMember,
  onUpdateMember,
  onRemoveMember,
  onDeleteStoredProfile,
}: HouseholdMemberManagerProps) {
  const [nameInput, setNameInput] = useState(profile.householdName);
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<FamilyMemberRole>('adult');
  const [exposurePreference, setExposurePreference] = useState<ExposurePreference>('standard');
  const [activityPattern, setActivityPattern] = useState<ActivityPattern>('mixed_outdoor');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setNameInput(profile.householdName);
  }, [profile.householdName]);

  const resetForm = () => {
    setEditingMemberId(null);
    setDisplayName('');
    setRole('adult');
    setExposurePreference('standard');
    setActivityPattern('mixed_outdoor');
    setFormError(null);
  };

  const handleStartEdit = (member: FamilyMember) => {
    setEditingMemberId(member.id);
    setDisplayName(member.displayName);
    setRole(member.role);
    setExposurePreference(member.exposurePreference);
    setActivityPattern(member.activityPattern);
    setFormError(null);
  };

  const handleSubmitMember = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = displayName.trim();
    if (trimmed.length < 1 || trimmed.length > 50) {
      setFormError('Enter a member display name or nickname (1–50 characters).');
      return;
    }

    if (editingMemberId) {
      onUpdateMember({
        id: editingMemberId,
        displayName: trimmed,
        role,
        exposurePreference,
        activityPattern,
      });
    } else {
      onAddMember({
        displayName: trimmed,
        role,
        exposurePreference,
        activityPattern,
      });
    }
    resetForm();
  };

  const handleSaveHouseholdName = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (trimmed.length >= 1) {
      onUpdateHouseholdName(trimmed);
    }
  };

  return (
    <Card accentTop>
      <CardHeader>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-lg">Household Members &amp; Roles</CardTitle>
            <CardDescription>
              Configure non-medical exposure profiles for tailored daily environmental precautions.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={persistenceEnabled ? 'emerald' : 'slate'}>
              <Lock className="h-3 w-3" aria-hidden="true" />
              {persistenceEnabled ? 'Consent-Gated Local Save On' : 'Session-Only (Not Saved)'}
            </Badge>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                resetForm();
                onDeleteStoredProfile();
              }}
              leftIcon={<Trash2 className="h-3.5 w-3.5 text-rose-500" />}
            >
              Delete Household Data
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Household Name */}
        <form onSubmit={handleSaveHouseholdName} className="flex flex-col sm:flex-row gap-2.5 sm:items-end">
          <div className="flex-1 min-w-0">
            <label
              htmlFor="family-household-name"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Household Name
            </label>
            <input
              id="family-household-name"
              type="text"
              maxLength={60}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="e.g. Lake Gardens Household"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-white dark:bg-slate-900/70 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <Button type="submit" variant="secondary" size="sm" leftIcon={<Check className="h-3.5 w-3.5" />}>
            Save Name
          </Button>
        </form>

        {/* Member Filter / Cards */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Configured Members ({profile.members.length})
            </span>
            {profile.members.length > 0 && (
              <Button
                type="button"
                variant={selectedMemberId === null ? 'primary' : 'ghost'}
                size="sm"
                onClick={() => onSelectMember(null)}
              >
                All Household Members
              </Button>
            )}
          </div>

          {profile.members.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-4 text-sm text-slate-600 dark:text-slate-400">
              No household members added yet. Add a member below (Adult, Child, Elderly Resident,
              Outdoor Worker, or Commuter) to generate role-specific guidance.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {profile.members.map((member) => {
                const isSelected = selectedMemberId === member.id;
                return (
                  <div
                    key={member.id}
                    className={`rounded-xl border p-3.5 transition-colors ${
                      isSelected
                        ? 'border-indigo-500/60 bg-indigo-500/10'
                        : 'border-[var(--border-subtle)] bg-slate-50/70 dark:bg-slate-900/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectMember(isSelected ? null : member.id)}
                        aria-pressed={isSelected}
                        className="text-left min-w-0 flex-1 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-lg"
                      >
                        <div className="flex items-center gap-2">
                          <RoleIcon role={member.role} />
                          <span className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                            {member.displayName}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          <Badge tone="teal">{ROLE_LABELS[member.role]}</Badge>
                          <Badge tone="slate">{PREFERENCE_LABELS[member.exposurePreference]}</Badge>
                        </div>
                        <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                          Pattern: {ACTIVITY_LABELS[member.activityPattern]}
                        </p>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(member)}
                          aria-label={`Edit ${member.displayName}`}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveMember(member.id)}
                          aria-label={`Remove ${member.displayName}`}
                          className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Add / Edit Member Form */}
        <form
          onSubmit={handleSubmitMember}
          className="rounded-xl border border-[var(--border-subtle)] bg-slate-50/60 dark:bg-slate-900/30 p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {editingMemberId ? 'Edit Household Member' : 'Add Household Member'}
            </h3>
            {editingMemberId && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={resetForm}
                leftIcon={<X className="h-3.5 w-3.5" />}
              >
                Cancel Edit
              </Button>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="member-display-name"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Display Name / Nickname
              </label>
              <input
                id="member-display-name"
                type="text"
                maxLength={50}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Aarav, Grandma"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-white dark:bg-slate-900/80 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label
                htmlFor="member-role"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Role
              </label>
              <select
                id="member-role"
                value={role}
                onChange={(e) => setRole(e.target.value as FamilyMemberRole)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-white dark:bg-slate-900/80 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {Object.entries(ROLE_LABELS).map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="member-preference"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Exposure Preference
              </label>
              <select
                id="member-preference"
                value={exposurePreference}
                onChange={(e) => setExposurePreference(e.target.value as ExposurePreference)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-white dark:bg-slate-900/80 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {Object.entries(PREFERENCE_LABELS).map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="member-activity"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                Activity Pattern
              </label>
              <select
                id="member-activity"
                value={activityPattern}
                onChange={(e) => setActivityPattern(e.target.value as ActivityPattern)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-white dark:bg-slate-900/80 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {Object.entries(ACTIVITY_LABELS).map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {formError && (
            <p role="alert" className="text-xs text-rose-500 font-medium">
              {formError}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              No medical history or precise coordinates are stored in household profiles.{' '}
              {!persistenceEnabled && (
                <Link to="/settings" className="text-indigo-500 hover:underline font-medium">
                  Enable persistence in Settings
                </Link>
              )}
            </p>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              leftIcon={editingMemberId ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            >
              {editingMemberId ? 'Update Member' : 'Add Member'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
