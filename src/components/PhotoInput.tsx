import { useRef, useState } from 'react';
import { compressSquare } from '../image';

interface Props {
  preview: string | null;
  onUploaded: (photoId: string, previewUrl: string) => void;
}

export function PhotoInput({ preview, onUploaded }: Props) {
  const picker = useRef<HTMLInputElement>(null);
  const capturePicker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const dataUrl = await compressSquare(file);
      const res = await fetch('/api/photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Upload failed.');
      onUploaded(data.id, dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="photo-input">
      <div className="photo-preview">
        {preview ? <img src={preview} alt="Your choice" /> : <span className="photo-placeholder">📷</span>}
      </div>
      <div className="photo-actions">
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => picker.current?.click()}>
          {busy ? 'Uploading…' : preview ? 'Change photo' : 'Choose photo'}
        </button>
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => capturePicker.current?.click()}>
          Take photo
        </button>
        <input
          ref={picker}
          className="visually-hidden"
          type="file"
          accept="image/*"
          onChange={(event) => void handleFile(event.target.files?.[0])}
        />
        <input
          ref={capturePicker}
          className="visually-hidden"
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(event) => void handleFile(event.target.files?.[0])}
        />
        {error && <p className="form-error">{error}</p>}
      </div>
    </div>
  );
}
