import { AlertCircle, Loader2, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { ApiError, projectsApi } from '../api/client'
import type { Project } from '../types/projects'

interface CreateProjectModalProps {
  onClose: () => void
  onCreated: (project: Project) => void
}

const PROJECT_KEY_REGEX = /^[A-Z][A-Z0-9]{1,9}$/

export function CreateProjectModal({
  onClose,
  onCreated,
}: CreateProjectModalProps) {
  const [name, setName] = useState('')
  const [key, setKey] = useState('')
  const [description, setDescription] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const cleanName = name.trim()
    const cleanKey = key.trim().toUpperCase()

    if (!cleanName) {
      setError('Project name is required.')
      return
    }
    if (!PROJECT_KEY_REGEX.test(cleanKey)) {
      setError(
        'Project key must be 2-10 uppercase letters or numbers starting with a letter (e.g. PAY).',
      )
      return
    }

    setSubmitting(true)
    try {
      const created = await projectsApi.create({
        name: cleanName,
        key: cleanKey,
        description: description.trim(),
      })
      onCreated(created)
    } catch (err) {
      setError(
        err instanceof ApiError ? err.detail : 'Could not create project.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-project-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E1714]/60 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#E7E0D6] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#E7E0D6] px-6 py-4">
          <div>
            <h2
              id="create-project-title"
              className="text-lg font-semibold text-[#231A16]"
            >
              Create Project
            </h2>
            <p className="text-xs text-[#6E6259]">
              You will be added automatically as project admin.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-[#6E6259] transition hover:bg-[#F3EDE4] hover:text-[#231A16]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4 p-6">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="project-name"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6E6259]"
              >
                Project Name
              </label>
              <input
                id="project-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Payments Core"
                className="block w-full rounded-xl border border-[#E7E0D6] px-3.5 py-2 text-sm text-[#231A16] placeholder-[#9C8E83] outline-none transition focus:border-[#C2593F] focus:ring-4 focus:ring-[#C2593F]/15"
              />
            </div>

            <div>
              <label
                htmlFor="project-key"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6E6259]"
              >
                Key
              </label>
              <input
                id="project-key"
                type="text"
                maxLength={10}
                value={key}
                onChange={(e) => setKey(e.target.value.toUpperCase())}
                placeholder="PAY"
                className="block w-full rounded-xl border border-[#E7E0D6] px-3.5 py-2 font-mono text-sm uppercase text-[#231A16] placeholder-[#9C8E83] outline-none transition focus:border-[#C2593F] focus:ring-4 focus:ring-[#C2593F]/15"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="project-description"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6E6259]"
            >
              Description
            </label>
            <textarea
              id="project-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional summary of this project's scope..."
              className="block w-full rounded-xl border border-[#E7E0D6] px-3.5 py-2 text-sm text-[#231A16] placeholder-[#9C8E83] outline-none transition focus:border-[#C2593F] focus:ring-4 focus:ring-[#C2593F]/15"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-[#E7E0D6] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#E7E0D6] bg-white px-4 py-2 text-xs font-semibold text-[#231A16] transition hover:bg-[#F3EDE4]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C2593F] px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-[#C2593F]/20 transition hover:bg-[#A84830] disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{submitting ? 'Creating...' : 'Create Project'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
