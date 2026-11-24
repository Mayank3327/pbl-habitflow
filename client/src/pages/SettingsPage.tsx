import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'
import { Settings, ExamPeriod } from '../types/api'
import { formatDate } from '../lib/utils'
import { ExamPeriodModal } from '../components/settings/ExamPeriodModal'
import { BreakModeModal } from '../components/settings/BreakModeModal'
import { ResetConfirmModal } from '../components/settings/ResetConfirmModal'
import { ConfirmModal } from '../components/ui/Modal'
import { SkeletonCard } from '../components/ui/Skeleton'
import { useToast } from '../components/ui/Toast'
import {
  Settings as SettingsIcon,
  User,
  Sliders,
  Calendar,
  Clock,
  GraduationCap,
  Coffee,
  Download,
  Upload,
  RotateCcw,
  Plus,
  Trash2,
  Edit2,
  Check,
  ShieldAlert,
} from 'lucide-react'

export default function SettingsPage() {
  const queryClient = useQueryClient()
  const { toast } = useToast()

  // Modals
  const [examModalOpen, setExamModalOpen] = useState(false)
  const [editingExam, setEditingExam] = useState<ExamPeriod | null>(null)
  const [archiveExamId, setArchiveExamId] = useState<number | null>(null)

  const [breakModalOpen, setBreakModalOpen] = useState(false)
  const [resetModalOpen, setResetModalOpen] = useState(false)

  // 1. Fetch Settings
  const { data: settings, isLoading: loadingSettings } = useQuery<Settings>({
    queryKey: ['settings'],
    queryFn: () => api.get<Settings>('/settings'),
  })

  // 2. Fetch Exam Periods
  const { data: examPeriods = [], isLoading: loadingExams } = useQuery<ExamPeriod[]>({
    queryKey: ['exam-periods'],
    queryFn: () => api.get<ExamPeriod[]>('/exam-periods'),
  })

  // Local form state
  const [displayName, setDisplayName] = useState('')
  const [streakThreshold, setStreakThreshold] = useState(60)
  const [weekStart, setWeekStart] = useState(1)
  const [weeklyGoal, setWeeklyGoal] = useState(15)
  const [semesterStart, setSemesterStart] = useState('')
  const [semesterEnd, setSemesterEnd] = useState('')

  useEffect(() => {
    if (settings) {
      setDisplayName(settings.display_name ?? 'Student')
      setStreakThreshold(settings.streak_threshold ?? 60)
      setWeekStart(settings.week_start ?? 1)
      setWeeklyGoal(settings.weekly_goal_hours ?? 15)
      setSemesterStart(settings.semester_start ?? '')
      setSemesterEnd(settings.semester_end ?? '')
    }
  }, [settings])

  // Save Settings Mutation
  const saveSettingsMut = useMutation({
    mutationFn: (data: Partial<Settings>) => api.put('/settings', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['streaks'] })
      queryClient.invalidateQueries({ queryKey: ['heatmap'] })
      queryClient.invalidateQueries({ queryKey: ['analytics'] })
      toast('Preferences saved successfully', 'success')
    },
    onError: (err: Error) => toast(err.message, 'error'),
  })

  // Exam Mutations
  const createExamMut = useMutation({
    mutationFn: (data: { name: string; start_date: string; end_date: string }) =>
      api.post('/exam-periods', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['exam-periods'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['heatmap'] })
      toast('Exam period added', 'success')
    },
    onError: (err: Error) => toast(err.message, 'error'),
  })

  const updateExamMut = useMutation({
    mutationFn: ({ id, data }: { id: number; data: { name: string; start_date: string; end_date: string } }) =>
      api.put(`/exam-periods/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['exam-periods'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['heatmap'] })
      toast('Exam period updated', 'success')
    },
    onError: (err: Error) => toast(err.message, 'error'),
  })

  const archiveExamMut = useMutation({
    mutationFn: (id: number) => api.delete(`/exam-periods/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['exam-periods'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['heatmap'] })
      toast('Exam period removed', 'info')
    },
  })

  // Break Mode Mutation
  const applyBreakMut = useMutation({
    mutationFn: (data: { start_date: string; end_date: string; note: string }) =>
      api.post('/rest-days', data),
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ['day-log'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['heatmap'] })
      queryClient.invalidateQueries({ queryKey: ['streaks'] })
      toast(`Break mode active: ${res.count || 'dates'} marked as rest days`, 'success')
    },
    onError: (err: Error) => toast(err.message, 'error'),
  })

  // Demo Reset Mutation
  const resetDemoMut = useMutation({
    mutationFn: () => api.post('/demo/reset', {}),
    onSuccess: () => {
      queryClient.invalidateQueries()
      toast('Database reset to 90-day demo dataset', 'success')
    },
    onError: (err: Error) => toast(err.message, 'error'),
  })

  // Backup Export
  const handleExport = () => {
    window.location.href = '/api/export'
    toast('Downloading database JSON backup...', 'info')
  }

  // Backup Import
  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const json = JSON.parse(text)
      await api.post('/export/import', json)
      queryClient.invalidateQueries()
      toast('Database restored from JSON backup!', 'success')
    } catch (err: unknown) {
      toast((err as Error).message || 'Failed to import backup file', 'error')
    }
  }

  const handleSavePreferences = (e: React.FormEvent) => {
    e.preventDefault()
    saveSettingsMut.mutate({
      display_name: displayName.trim() || 'Student',
      streak_threshold: Number(streakThreshold),
      week_start: Number(weekStart),
      weekly_goal_hours: Number(weeklyGoal),
      semester_start: semesterStart || null,
      semester_end: semesterEnd || null,
    })
  }

  return (
    <div className="p-4 md:p-8 max-w-5xl mx-auto space-y-8">
      {/* ── Page Header ── */}
      <div className="pb-2 border-b border-surface-border">
        <h1 className="text-2xl font-bold text-ink tracking-tight">Settings & Preferences</h1>
        <p className="text-sm text-ink-muted">
          Customize your study targets, streak rules, exam schedule, and data backups.
        </p>
      </div>

      {loadingSettings ? (
        <SkeletonCard lines={6} />
      ) : (
        <form onSubmit={handleSavePreferences} className="space-y-6">
          {/* ── General Profile & Streak Threshold Card ── */}
          <div className="card-lg p-5 sm:p-6 space-y-5 shadow-card">
            <h2 className="text-base font-bold text-ink flex items-center gap-2 pb-2 border-b border-surface-border">
              <User className="w-4 h-4 text-violet-600" />
              Student Profile & Streak Configuration
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {/* Display Name */}
              <div>
                <label className="label">Display Name</label>
                <input
                  type="text"
                  className="input"
                  placeholder="e.g. Alex Chen"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                />
                <p className="text-xs text-ink-muted mt-1">Used in greetings and progress headers.</p>
              </div>

              {/* Weekly Study Goal */}
              <div>
                <label className="label">Weekly Study Goal (Hours)</label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="1"
                    max="100"
                    className="input w-28 text-center font-bold"
                    value={weeklyGoal}
                    onChange={(e) => setWeeklyGoal(Math.max(1, Number(e.target.value)))}
                  />
                  <span className="text-sm text-ink-muted">hours / week</span>
                </div>
                <p className="text-xs text-ink-muted mt-1">
                  Default: 15h. Visualized against weekly study duration.
                </p>
              </div>
            </div>

            {/* Streak Threshold Slider */}
            <div className="pt-2 border-t border-surface-border">
              <div className="flex items-center justify-between mb-1.5">
                <label className="label mb-0">Daily Streak Threshold</label>
                <span className="text-sm font-bold text-violet-700 bg-violet-50 px-2.5 py-0.5 rounded-full border border-violet-200">
                  {streakThreshold}%
                </span>
              </div>
              <input
                type="range"
                min="40"
                max="100"
                step="5"
                className="w-full accent-violet-600 cursor-pointer"
                value={streakThreshold}
                onChange={(e) => setStreakThreshold(Number(e.target.value))}
              />
              <div className="flex justify-between text-[11px] text-ink-muted mt-1">
                <span>40% (Forgiving)</span>
                <span>60% (Recommended)</span>
                <span>80%</span>
                <span>100% (Strict)</span>
              </div>
              <p className="text-xs text-ink-muted mt-2">
                A day is marked as <strong>Good</strong> and extends your streak if completion is ≥ {streakThreshold}%.
                Rest days skip without penalty.
              </p>
            </div>

            {/* Week Start Day */}
            <div className="pt-2 border-t border-surface-border">
              <label className="label mb-1.5">Week Starts On</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setWeekStart(1)}
                  className={`btn py-1.5 px-4 text-xs font-semibold ${
                    weekStart === 1
                      ? 'bg-violet-600 text-white shadow-sm'
                      : 'bg-white border border-surface-border text-ink-muted hover:bg-surface-bg'
                  }`}
                >
                  Monday (College Standard)
                </button>
                <button
                  type="button"
                  onClick={() => setWeekStart(0)}
                  className={`btn py-1.5 px-4 text-xs font-semibold ${
                    weekStart === 0
                      ? 'bg-violet-600 text-white shadow-sm'
                      : 'bg-white border border-surface-border text-ink-muted hover:bg-surface-bg'
                  }`}
                >
                  Sunday
                </button>
              </div>
            </div>

            {/* Semester Dates */}
            <div className="pt-2 border-t border-surface-border">
              <label className="label mb-1.5">Current Semester Dates (Optional)</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="text-xs text-ink-muted block mb-1">Semester Start</span>
                  <input
                    type="date"
                    className="input text-xs"
                    value={semesterStart}
                    onChange={(e) => setSemesterStart(e.target.value)}
                  />
                </div>
                <div>
                  <span className="text-xs text-ink-muted block mb-1">Semester End</span>
                  <input
                    type="date"
                    className="input text-xs"
                    value={semesterEnd}
                    onChange={(e) => setSemesterEnd(e.target.value)}
                  />
                </div>
              </div>
              <p className="text-xs text-ink-muted mt-1.5">
                Powers the "This Semester" filter in heatmap and analytics.
              </p>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saveSettingsMut.isPending}
                className="btn-primary"
              >
                <Check className="w-4 h-4 mr-1.5" />
                {saveSettingsMut.isPending ? 'Saving...' : 'Save Preferences'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* ── Exam Periods Card ── */}
      <div className="card-lg p-5 sm:p-6 space-y-4 shadow-card">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-surface-border">
          <div>
            <h2 className="text-base font-bold text-ink flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-violet-600" />
              Exam Periods Schedule
            </h2>
            <p className="text-xs text-ink-muted">
              Schedule midterms, finals, or practicals to highlight on your heatmap and compare academic trends.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingExam(null)
              setExamModalOpen(true)
            }}
            className="btn-primary text-xs sm:text-sm self-start sm:self-auto"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            Add Exam Period
          </button>
        </div>

        {loadingExams ? (
          <SkeletonCard lines={3} />
        ) : examPeriods.length === 0 ? (
          <p className="text-xs text-ink-muted py-6 text-center">No exam periods added yet.</p>
        ) : (
          <div className="space-y-2">
            {examPeriods.map((exam) => (
              <div
                key={exam.id}
                className="flex items-center justify-between p-3 rounded-xl border border-surface-border bg-white text-xs"
              >
                <div className="min-w-0 pr-2">
                  <span className="font-semibold text-ink text-sm block truncate">{exam.name}</span>
                  <span className="text-ink-muted text-xs">
                    {formatDate(exam.start_date, 'MMM d, yyyy')} to {formatDate(exam.end_date, 'MMM d, yyyy')}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => {
                      setEditingExam(exam)
                      setExamModalOpen(true)
                    }}
                    className="p-1.5 rounded-lg text-ink-muted hover:text-violet-600 hover:bg-violet-50"
                    title="Edit exam period"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setArchiveExamId(exam.id)}
                    className="p-1.5 rounded-lg text-ink-muted hover:text-rose-600 hover:bg-rose-50"
                    title="Remove exam period"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Break Mode Quick Action Card ── */}
      <div className="card-lg p-5 sm:p-6 space-y-3 shadow-card bg-amber-50/30 border-amber-200/60">
        <div className="flex items-center justify-between pb-2 border-b border-amber-200/50">
          <div>
            <h2 className="text-base font-bold text-amber-950 flex items-center gap-2">
              <Coffee className="w-4 h-4 text-amber-600" />
              Break Mode (Vacation & Recovery)
            </h2>
            <p className="text-xs text-amber-900/80">
              Protect your streak during vacations, campus festivals, or illnesses in one action.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setBreakModalOpen(true)}
            className="btn bg-amber-500 text-white hover:bg-amber-600 text-xs sm:text-sm"
          >
            <Coffee className="w-4 h-4 mr-1.5" />
            Activate Break Mode
          </button>
        </div>
      </div>

      {/* ── Data Backup & Portability ── */}
      <div className="card-lg p-5 sm:p-6 space-y-4 shadow-card">
        <div className="pb-2 border-b border-surface-border">
          <h2 className="text-base font-bold text-ink flex items-center gap-2">
            <Download className="w-4 h-4 text-violet-600" />
            Data Backup & Portability
          </h2>
          <p className="text-xs text-ink-muted">
            Export your entire habit database as a portable JSON file, or restore from a previous backup.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExport}
            className="btn-secondary text-xs sm:text-sm"
          >
            <Download className="w-4 h-4 mr-1.5" />
            Export JSON Backup
          </button>

          <label className="btn-secondary text-xs sm:text-sm cursor-pointer">
            <Upload className="w-4 h-4 mr-1.5" />
            Import JSON Backup
            <input
              type="file"
              accept=".json"
              className="hidden"
              onChange={handleImport}
            />
          </label>
        </div>
      </div>

      {/* ── Reset Demo Data Card ── */}
      <div className="card-lg p-5 sm:p-6 space-y-3 shadow-card border-rose-200 bg-rose-50/20">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-rose-900 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-600" />
              Reset Demo Data
            </h2>
            <p className="text-xs text-rose-800">
              Restore the full 90-day student demo dataset with 5 subjects, 6 routines, and realistic streaks.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setResetModalOpen(true)}
            className="btn-danger text-xs sm:text-sm self-start sm:self-auto"
          >
            <RotateCcw className="w-4 h-4 mr-1.5" />
            Reset Demo Data
          </button>
        </div>
      </div>

      {/* Exam Modal */}
      <ExamPeriodModal
        open={examModalOpen}
        onClose={() => setExamModalOpen(false)}
        initialData={editingExam}
        onSave={async (data) => {
          if (editingExam) {
            await updateExamMut.mutateAsync({ id: editingExam.id, data })
          } else {
            await createExamMut.mutateAsync(data)
          }
        }}
      />

      {/* Break Mode Modal */}
      <BreakModeModal
        open={breakModalOpen}
        onClose={() => setBreakModalOpen(false)}
        onApply={async (data) => {
          await applyBreakMut.mutateAsync(data)
        }}
      />

      {/* Reset Confirm Modal */}
      <ResetConfirmModal
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        onConfirm={async () => {
          await resetDemoMut.mutateAsync()
        }}
      />

      {/* Archive Exam Confirm Modal */}
      <ConfirmModal
        open={archiveExamId !== null}
        onClose={() => setArchiveExamId(null)}
        onConfirm={() => {
          if (archiveExamId !== null) {
            archiveExamMut.mutate(archiveExamId)
          }
        }}
        title="Remove Exam Period"
        description="Are you sure you want to remove this exam period? It will be archived and will no longer show as an active exam period on your dashboard."
        confirmLabel="Remove"
        variant="danger"
      />
    </div>
  )
}
