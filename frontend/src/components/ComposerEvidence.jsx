import { useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { useT } from '../i18n/index.jsx';
import { ALLOWED_MIME_TYPES, validateFile } from './EvidencePanel.jsx';

export const MAX_STAGED_FILES = 4;

export async function uploadStagedFiles(reportId, files) {
  let uploaded = 0;
  let failed = 0;
  for (const file of files) {
    try {
      const data = new FormData();
      data.append('file', file);
      await api(`/reports/${reportId}/evidence/upload`, {
        method: 'POST',
        body: data,
      });
      uploaded += 1;
    } catch {
      failed += 1;
    }
  }
  return { uploaded, failed };
}

export default function ComposerEvidence({ files, onFilesChange }) {
  const t = useT();
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  function addFiles(event) {
    const picked = Array.from(event.target.files || []);
    setError('');
    const next = [...files];
    for (const file of picked) {
      if (next.length >= MAX_STAGED_FILES) break;
      const problem = validateFile(file);
      if (problem) {
        setError(problem);
        continue;
      }
      if (next.some((item) => item.name === file.name && item.size === file.size))
        continue;
      next.push(file);
    }
    onFilesChange(next);
    if (inputRef.current) inputRef.current.value = '';
  }

  function removeFile(index) {
    onFilesChange(files.filter((_, position) => position !== index));
  }

  return (
    <div className="rounded-xl border border-ink/10 bg-white p-4">
      <p className="text-sm font-bold">{t('composer.evidenceTitle')}</p>
      <p className="mt-1 text-xs text-ink-soft">{t('composer.evidenceHint')}</p>
      <div className="mt-3 flex flex-wrap gap-3">
        {files.map((file, index) => (
          <div
            key={`${file.name}-${file.size}-${index}`}
            className="relative size-20 overflow-hidden rounded-lg border border-ink/10"
          >
            <img
              src={URL.createObjectURL(file)}
              alt={file.name}
              className="size-full object-cover"
            />
            <button
              type="button"
              aria-label={`${t('composer.evidenceRemove')}: ${file.name}`}
              className="absolute right-0.5 top-0.5 grid size-5 place-items-center rounded-full bg-ink/80 text-[10px] font-bold text-white"
              onClick={() => removeFile(index)}
            >
              ×
            </button>
          </div>
        ))}
        {files.length < MAX_STAGED_FILES && (
          <label className="grid size-20 cursor-pointer place-items-center rounded-lg border border-dashed border-ink/25 text-center text-[10px] font-bold text-ink-soft hover:border-primary hover:text-primary-dark">
            +
            <input
              ref={inputRef}
              type="file"
              accept={ALLOWED_MIME_TYPES.join(',')}
              multiple
              className="sr-only"
              onChange={addFiles}
            />
          </label>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-xs font-semibold text-red-700">
          {error}
        </p>
      )}
      {files.length > 0 && (
        <p role="status" className="mt-2 text-xs font-semibold text-primary-dark">
          {t('composer.evidenceReady', { count: files.length })}
        </p>
      )}
    </div>
  );
}
