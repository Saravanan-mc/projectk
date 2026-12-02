import { useRef } from 'react';
import { Camera, Image as ImageIcon, X } from 'lucide-react';

export function PhotoPicker({ previewUrl, onFileSelect, onClear }) {
  const cameraRef = useRef(null);
  const galleryRef = useRef(null);

  const handleChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      onFileSelect(file);
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-2">
      <label className="field-label">Student Photo (Optional)</label>
      {previewUrl ? (
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-2.5 dark:border-slate-700">
          <img
            src={previewUrl}
            alt="Student preview"
            className="h-16 w-16 rounded-xl object-cover"
          />
          <div className="flex-1 text-sm text-slate-600 dark:text-slate-300">
            Photo selected
          </div>
          <button
            type="button"
            onClick={onClear}
            className="btn-touch px-3 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
          >
            <X className="h-4 w-4" />
            Remove
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => cameraRef.current?.click()}
            className="btn-touch border border-slate-300 bg-white text-sm text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Camera className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            Camera
          </button>
          <button
            type="button"
            onClick={() => galleryRef.current?.click()}
            className="btn-touch border border-slate-300 bg-white text-sm text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <ImageIcon className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            Gallery
          </button>
        </div>
      )}

      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleChange}
        className="hidden"
      />
      <input
        ref={galleryRef}
        type="file"
        accept="image/*"
        onChange={handleChange}
        className="hidden"
      />
    </div>
  );
}
