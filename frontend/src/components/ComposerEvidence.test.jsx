import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ComposerEvidence, {
  MAX_STAGED_FILES,
  uploadStagedFiles,
} from './ComposerEvidence.jsx';
import { I18nProvider } from '../i18n/index.jsx';
import { api } from '../lib/api.js';

vi.mock('../lib/api.js', () => ({
  api: vi.fn(),
  session: () => null,
}));

function makeFile(name = 'photo.jpg', size = 1024) {
  return new File(['x'], name, { type: 'image/jpeg', size });
}

function renderComposer(files = [], onFilesChange = vi.fn()) {
  render(
    <I18nProvider>
      <ComposerEvidence files={files} onFilesChange={onFilesChange} />
    </I18nProvider>,
  );
  return onFilesChange;
}

describe('ComposerEvidence', () => {
  beforeEach(() => {
    api.mockReset();
  });

  it('shows the ready count for staged photos', () => {
    renderComposer([makeFile('a.jpg'), makeFile('b.png')]);
    expect(
      screen.getByText('2 photo(s) ready to attach after publishing.'),
    ).toBeInTheDocument();
  });

  it('removes a staged photo', async () => {
    const user = userEvent.setup();
    const onFilesChange = renderComposer([makeFile('a.jpg')]);
    await user.click(screen.getByRole('button', { name: /Remove photo/ }));
    expect(onFilesChange).toHaveBeenCalledWith([]);
  });

  it('uploadStagedFiles posts each file and reports failures', async () => {
    api
      .mockResolvedValueOnce({ scanState: 'clean' })
      .mockRejectedValueOnce(new Error('boom'));
    const files = [makeFile('a.jpg'), makeFile('b.jpg')];
    const result = await uploadStagedFiles('report-1', files);
    expect(result).toEqual({ uploaded: 1, failed: 1 });
    expect(api).toHaveBeenCalledTimes(2);
    expect(api.mock.calls[0][0]).toBe('/reports/report-1/evidence/upload');
    expect(api.mock.calls[0][1].body).toBeInstanceOf(FormData);
  });

  it('enforces the staged file cap', () => {
    expect(MAX_STAGED_FILES).toBe(4);
  });
});
