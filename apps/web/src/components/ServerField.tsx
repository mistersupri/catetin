import { useState } from 'react';
import { Button, Field, Input } from './kit';
import { isNative, serverUrl } from '../lib/platform';

/** Android only: where the Catetin server lives. Browsers talk to the site they were opened from. */
export function ServerField({ onSaved }: { onSaved?: () => void }) {
  const [value, setValue] = useState(serverUrl.saved());
  const [saved, setSaved] = useState(false);
  if (!isNative) return null;
  const valid = value.trim() === '' || serverUrl.isValid(value);
  return (
    <form
      className="space-y-3" data-testid="server-field"
      onSubmit={(e) => { e.preventDefault(); if (!valid) return; serverUrl.set(value); setSaved(true); onSaved?.(); }}
    >
      <Field label="Alamat server" hint="Alamat server Catetin kamu, mis. https://catetin.contoh.id">
        {(id) => <Input id={id} inputMode="url" autoCapitalize="none" autoCorrect="off" value={value} onChange={(e) => { setValue(e.target.value); setSaved(false); }} placeholder="https://" aria-invalid={!valid} />}
      </Field>
      {!valid && <p role="alert" className="text-sm font-medium text-destructive">Alamat harus diawali https://</p>}
      <Button type="submit" variant="secondary" className="w-full" disabled={!valid}>{saved ? 'Tersimpan' : 'Simpan alamat'}</Button>
    </form>
  );
}
