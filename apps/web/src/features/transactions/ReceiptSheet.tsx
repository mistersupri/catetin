import { useMutation, useQuery } from '@tanstack/react-query';
import { Camera, ImageUp } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { QuickEntry } from '@catetin/core';
import { Button, Sheet, Spinner } from '../../components/kit';
import { api } from '../../lib/api';
import { useSession } from '../../lib/session';

/** Downscale to keep the upload small and fast: receipts stay readable at 1600px. */
async function prepare(file: File): Promise<{ mimeType: string; image: string }> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
  return { mimeType: 'image/jpeg', image: dataUrl.slice(dataUrl.indexOf(',') + 1) };
}

/** Photo of a receipt -> prefilled expense. The user still reviews and saves it. */
export function ReceiptSheet({ open, onClose, onRead }: { open: boolean; onClose(): void; onRead(e: QuickEntry): void }) {
  const { space } = useSession();
  const status = useQuery({ queryKey: ['receipts-status'], queryFn: api.receiptsAvailable, enabled: open });
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const scan = useMutation({
    mutationFn: async (file: File) => api.scanReceipt(space.id, await prepare(file)),
    onSuccess: (r) => onRead(r.receipt),
  });
  useEffect(() => { if (open) { scan.reset(); setPreview(null); } /* eslint-disable-next-line */ }, [open]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const pick = (file?: File) => {
    if (!file) return;
    setPreview(URL.createObjectURL(file));
    scan.mutate(file);
  };

  return (
    <Sheet open={open} onClose={onClose} title="Foto struk">
      <div className="space-y-4">
        {status.data && !status.data.available ? (
          <p role="alert" data-testid="receipt-unavailable" className="rounded-xl bg-warning/10 px-3.5 py-2.5 text-sm font-medium text-warning">
            Baca struk belum diaktifkan di server ini (butuh kunci Gemini). Kamu tetap bisa catat manual.
          </p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">Foto struk akan dikirim ke Gemini untuk dibaca. Hasilnya muncul di form dan kamu periksa dulu sebelum disimpan.</p>
            <input ref={input} type="file" accept="image/*" capture="environment" hidden data-testid="receipt-input" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
            {preview && <img src={preview} alt="Foto struk" className="max-h-64 w-full rounded-2xl border object-contain" />}
            {scan.isPending ? (
              <Spinner label="Membaca struk…" />
            ) : (
              <Button size="lg" shape="pill" className="w-full" onClick={() => input.current?.click()} disabled={!status.data}>
                {preview ? <ImageUp size={18} aria-hidden /> : <Camera size={18} aria-hidden />} {preview ? 'Pilih foto lain' : 'Ambil atau pilih foto'}
              </Button>
            )}
            {scan.error && <p role="alert" className="text-sm font-medium text-destructive">{scan.error.message}</p>}
          </>
        )}
      </div>
    </Sheet>
  );
}
