import { useEffect, useRef, useState } from 'react';
import { compressSquare } from '../image';
import { cartoonify } from '../cartoon';
import { photoUrl, type CharacterCard } from '../types';

interface Library {
  characters: CharacterCard[];
  backgroundPhotoId: string | null;
}

export function AdminView() {
  const [password, setPassword] = useState(() => sessionStorage.getItem('gw:admin') ?? '');
  const [entered, setEntered] = useState('');
  const [library, setLibrary] = useState<Library | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<'person' | 'animal' | 'object'>('person');
  const [traits, setTraits] = useState({ glasses: false, hat: false, beard: false });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [backgroundPreview, setBackgroundPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const characterFile = useRef<HTMLInputElement>(null);
  const backgroundFile = useRef<HTMLInputElement>(null);

  const api = async (method: 'GET' | 'POST', body?: object): Promise<Library> => {
    const res = await fetch('/api/admin', {
      method,
      headers: {
        'Content-Type': 'application/json',
        'x-admin-password': password,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    if (res.status === 401 || res.status === 501) {
      sessionStorage.removeItem('gw:admin');
      setPassword('');
      throw new Error(data.error ?? 'Admin access denied.');
    }
    if (!res.ok) throw new Error(data.error ?? 'Request failed.');
    return data as Library;
  };

  useEffect(() => {
    if (!password) return;
    api('GET')
      .then(setLibrary)
      .catch((err: Error) => setError(err.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [password]);

  const unlock = () => {
    sessionStorage.setItem('gw:admin', entered);
    setPassword(entered);
    setError(null);
  };

  const uploadAsset = async (dataUrl: string): Promise<string> => {
    const res = await fetch('/api/photo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-password': password },
      body: JSON.stringify({ dataUrl, kind: 'asset' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? 'Upload failed.');
    return data.id;
  };

  const pickCharacterImage = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const stylised = await cartoonify(file);
      setPendingImage(stylised);
      setPreview(stylised);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process that image.');
    } finally {
      setBusy(false);
    }
  };

  const saveCharacter = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const existing = library?.characters.find((card) => card.id === editingId);
      const photoId = pendingImage ? await uploadAsset(pendingImage) : existing?.photoId ?? null;
      if (!photoId) throw new Error('Choose an image for this character.');
      setLibrary(
        await api('POST', {
          action: 'save-character',
          id: editingId ?? undefined,
          name,
          description,
          photoId,
          category,
          traits,
        }),
      );
      setEditingId(null);
      setName('');
      setDescription('');
      setCategory('person');
      setTraits({ glasses: false, hat: false, beard: false });
      setPendingImage(null);
      setPreview(null);
      setNotice('Character saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the character.');
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (card: CharacterCard) => {
    setEditingId(card.id);
    setName(card.name);
    setDescription(card.description);
    setCategory(card.category ?? 'person');
    setTraits(card.traits ?? { glasses: false, hat: false, beard: false });
    setPendingImage(null);
    setPreview(photoUrl(card.photoId));
    setError(null);
  };

  const change = async (action: string, id: string) => {
    try {
      setLibrary(await api('POST', { action, id }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed.');
    }
  };

  const pickBackground = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const dataUrl = await compressSquare(file, 720, 0.85);
      const id = await uploadAsset(dataUrl);
      setLibrary(await api('POST', { action: 'set-background', photoId: id }));
      setBackgroundPreview(dataUrl);
      setNotice('Background updated. New games will use it.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the background.');
    } finally {
      setBusy(false);
    }
  };

  const clearBackground = async () => {
    try {
      setLibrary(await api('POST', { action: 'set-background', photoId: null }));
      setBackgroundPreview(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed.');
    }
  };

  if (!password) {
    return (
      <main className="admin-screen">
        <section className="admin-panel admin-gate">
          <p className="eyebrow">Admin</p>
          <h1>Character studio</h1>
          <p className="hint-text">Enter the admin password set in the server's ADMIN_PASSWORD variable.</p>
          <input
            className="text-input"
            type="password"
            placeholder="Admin password"
            value={entered}
            onChange={(event) => setEntered(event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && unlock()}
          />
          <button className="btn btn-primary btn-xl" disabled={!entered} onClick={unlock}>Unlock</button>
          {error && <p className="form-error">{error}</p>}
          <a className="admin-back" href="/">← Back to game</a>
        </section>
      </main>
    );
  }

  const backgroundUrl = backgroundPreview ?? photoUrl(library?.backgroundPhotoId ?? null);

  return (
    <main className="admin-screen">
      {error && <div className="banner banner-error">{error}</div>}
      {notice && <div className="banner banner-success"><strong>{notice}</strong></div>}
      <header className="admin-header">
        <div><p className="eyebrow">Admin</p><h1>Character studio</h1></div>
        <a className="btn btn-ghost" href="/">Back to game</a>
      </header>

      <section className="admin-panel">
        <h2>Default background</h2>
        <p className="hint-text">Shown behind the TV board in games created from now on.</p>
        <div className="background-row">
          <div className="background-preview">
            {backgroundUrl ? <img src={backgroundUrl} alt="Current background" /> : <span>No background set</span>}
          </div>
          <div className="photo-actions">
            <button className="btn btn-secondary" disabled={busy} onClick={() => backgroundFile.current?.click()}>Upload image</button>
            <button className="btn btn-ghost" disabled={busy || !backgroundUrl} onClick={() => void clearBackground()}>Remove</button>
            <input ref={backgroundFile} className="visually-hidden" type="file" accept="image/*" onChange={(event) => void pickBackground(event.target.files?.[0])} />
          </div>
        </div>
      </section>

      <section className="admin-panel">
        <h2>{editingId ? 'Edit character' : 'New character'}</h2>
        <p className="hint-text">Characters appear as extra decoy cards on the TV board. Every image gets the same cartoon filter.</p>
        <div className="admin-form">
          <div className="admin-fields">
            <label className="field-label" htmlFor="char-name">Short label (optional)</label>
            <input id="char-name" className="text-input" maxLength={40} placeholder="e.g. Wizard" value={name} onChange={(event) => setName(event.target.value)} />
            <label className="field-label" htmlFor="char-description">Description</label>
            <textarea id="char-description" className="text-input admin-textarea" maxLength={240} rows={3} placeholder="e.g. A tall wizard with a pointy hat and a silver staff" value={description} onChange={(event) => setDescription(event.target.value)} />
            <div className="trait-row">
              <select className="text-input" value={category} onChange={(event) => setCategory(event.target.value as 'person' | 'animal' | 'object')}>
                <option value="person">Person</option>
                <option value="animal">Animal</option>
                <option value="object">Object</option>
              </select>
              {(['glasses', 'hat', 'beard'] as const).map((trait) => (
                <label key={trait}>
                  <input
                    type="checkbox"
                    checked={traits[trait]}
                    onChange={(event) => setTraits((current) => ({ ...current, [trait]: event.target.checked }))}
                  />
                  {trait}
                </label>
              ))}
            </div>
            <div className="photo-actions">
              <button className="btn btn-secondary" disabled={busy} onClick={() => characterFile.current?.click()}>
                {busy ? 'Stylising…' : preview ? 'Change image' : 'Choose image'}
              </button>
              {editingId && <button className="btn btn-ghost" onClick={() => { setEditingId(null); setName(''); setDescription(''); setCategory('person'); setTraits({ glasses: false, hat: false, beard: false }); setPreview(null); setPendingImage(null); }}>Cancel edit</button>}
              <input ref={characterFile} className="visually-hidden" type="file" accept="image/*" onChange={(event) => void pickCharacterImage(event.target.files?.[0])} />
            </div>
            <button className="btn btn-primary" disabled={busy || !description.trim() || !preview} onClick={() => void saveCharacter()}>
              Save character
            </button>
          </div>
          <div className="admin-preview">
            {preview ? <img src={preview} alt="Cartoon preview" /> : <span>Cartoon preview</span>}
            <small>The filter is applied in your browser before upload.</small>
          </div>
        </div>
      </section>

      <section className="admin-panel">
        <h2>Library <span className="muted">({library?.characters.length ?? 0})</span></h2>
        {!library ? (
          <p className="muted">Loading…</p>
        ) : library.characters.length === 0 ? (
          <p className="muted">No characters yet. Add one above.</p>
        ) : (
          <div className="admin-library">
            {library.characters.map((card) => (
              <div className={`admin-character ${card.active ? '' : 'disabled'}`} key={card.id}>
                {photoUrl(card.photoId) && <img src={photoUrl(card.photoId)!} alt="" />}
                <div className="admin-character-body">
                  <strong>{card.name}</strong>
                  <p>{card.description}</p>
                  <div className="admin-character-actions">
                    <button className="btn btn-ghost btn-small" onClick={() => void change('toggle-character', card.id)}>
                      {card.active ? 'Disable' : 'Enable'}
                    </button>
                    <button className="btn btn-ghost btn-small" onClick={() => startEdit(card)}>Edit</button>
                    <button className="btn btn-ghost btn-small danger" onClick={() => void change('delete-character', card.id)}>Delete</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
