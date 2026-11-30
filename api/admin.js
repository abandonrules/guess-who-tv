import { sendJson, readBody } from './_http.js';
import { readCharacters, writeCharacters, readSettings, writeSettings, readPhoto } from './_store.js';
import { newId } from './_lib.js';
import { adminConfigured, isAdmin } from './_auth.js';

const MAX_CHARACTERS = 60;

function guard(req, res) {
  if (!adminConfigured()) {
    sendJson(res, 501, { error: 'Admin is not configured. Set ADMIN_PASSWORD on the server.' });
    return false;
  }
  if (!isAdmin(req)) {
    sendJson(res, 401, { error: 'Wrong admin password.' });
    return false;
  }
  return true;
}

async function payload() {
  return { characters: await readCharacters(), ...(await readSettings()) };
}

export default async function handler(req, res) {
  try {
    if (!guard(req, res)) return;

    if (req.method === 'GET') return sendJson(res, 200, await payload());
    if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method not allowed.' });

    const body = await readBody(req);
    const characters = await readCharacters();
    const settings = await readSettings();

    if (body.action === 'save-character') {
      const description = String(body.description ?? '').trim().slice(0, 240);
      if (!description) return sendJson(res, 400, { error: 'A description is required.' });
      const photoId = String(body.photoId ?? '');
      const validPhoto = photoId.startsWith('stock:') || (photoId && (await readPhoto(photoId)));
      if (!validPhoto) {
        return sendJson(res, 400, { error: 'Upload an image for the character first.' });
      }
      const name = String(body.name ?? '').trim().slice(0, 40) || `${description.slice(0, 22)}…`;
      const category = ['person', 'animal', 'object'].includes(body.category) ? body.category : 'person';
      const traits = {
        glasses: Boolean(body.traits?.glasses),
        hat: Boolean(body.traits?.hat),
        beard: Boolean(body.traits?.beard),
      };
      const existing = characters.find((c) => c.id === body.id);
      if (existing) {
        Object.assign(existing, { name, description, photoId, category, traits, active: body.active !== false });
      } else {
        if (characters.length >= MAX_CHARACTERS) {
          return sendJson(res, 400, { error: `Maximum ${MAX_CHARACTERS} characters reached.` });
        }
        characters.push({ id: newId(), name, description, photoId, category, traits, active: body.active !== false });
      }
      await writeCharacters(characters);
    } else if (body.action === 'delete-character') {
      const index = characters.findIndex((c) => c.id === body.id);
      if (index === -1) return sendJson(res, 404, { error: 'Character not found.' });
      characters.splice(index, 1);
      await writeCharacters(characters);
    } else if (body.action === 'toggle-character') {
      const character = characters.find((c) => c.id === body.id);
      if (!character) return sendJson(res, 404, { error: 'Character not found.' });
      character.active = !character.active;
      await writeCharacters(characters);
    } else if (body.action === 'set-background') {
      const id = body.photoId === null || body.photoId === '' ? null : String(body.photoId);
      if (id && !id.startsWith('stock:') && !(await readPhoto(id))) {
        return sendJson(res, 400, { error: 'Background image not found.' });
      }
      settings.backgroundPhotoId = id;
      await writeSettings(settings);
    } else {
      return sendJson(res, 400, { error: 'Unknown action.' });
    }

    return sendJson(res, 200, await payload());
  } catch (error) {
    console.error(error);
    return sendJson(res, 500, { error: 'Admin request failed.' });
  }
}
