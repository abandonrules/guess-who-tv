import { useRef, useState } from 'react';

interface Props {
  preview: string | null;
  onUploaded: (photoId: string, previewUrl: string) => void;
}

async function compress(file: File): Promise<string> {
  const original = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read that image.'));
    reader.readAsDataURL(file);
  });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read that image.'));
    img.src = original;
  });
  const size = 360;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Your browser cannot process images.');
  const side = Math.min(image.width, image.height);
  ctx.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, size, size);
  return canvas.toDataURL('image/jpeg', 0.8);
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
      const dataUrl = await compress(file);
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
